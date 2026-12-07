"""Train Dermbridge and export the two camera-specific score networks.

The photographs are unpaired. PAD-UFES-20 is smartphone clinical photos.
HAM10000 is dermoscopic. They are not pictures of the same lesions, so the
model does not learn a joint fusion of two views of one spot.

What it does learn: a shared MobileNetV3-Small trunk, updated by both
cameras, and a separate score for each camera. Early trunk layers stay at
their ImageNet initialization (and their batch-norm stats stay frozen).
The last stages and the two scores are trained. At use time a phone photo
goes through the phone score alone. A dermoscopic photo, if someone has
one, goes through the other score. The two numbers are never averaged.

Positive labels are the malignant and precancerous diagnoses in each set
(melanoma, basal cell carcinoma, squamous cell carcinoma, actinic keratosis /
Bowen's). Everything else in the label lists is benign. Splits are by
lesion (HAM10000) or patient (PAD-UFES-20), so two photos of one person
do not land on both sides of the evaluation.
"""

from __future__ import annotations

import argparse
import copy
import hashlib
import json
import random
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from PIL import Image
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.model_selection import StratifiedGroupKFold
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision.models import MobileNet_V3_Small_Weights, mobilenet_v3_small
from torchvision.transforms import v2 as T
from tqdm import tqdm

from metrics import choose_threshold, rates_at

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
CACHE = DATA / "cache"
WEIGHTS = ROOT / "public" / "model"
CARD_PATH = ROOT / "model" / "card.json"

HAM_POS = {"mel", "bcc", "akiec"}
HAM_NEG = {"nv", "bkl", "df", "vasc"}
PAD_POS = {"MEL", "BCC", "SCC", "ACK"}
PAD_NEG = {"NEV", "SEK"}

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)
IMAGE_SIZE = 224
MIN_SENSITIVITY = 0.85
SEED = 42


def set_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


class DermBridge(nn.Module):
    def __init__(self, pretrained: bool) -> None:
        super().__init__()
        weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1 if pretrained else None
        base = mobilenet_v3_small(weights=weights)
        self.features = base.features
        self.pool = base.avgpool
        for parameter in self.features.parameters():
            parameter.requires_grad = False
        for parameter in self.features[9:].parameters():
            parameter.requires_grad = True
        self.clinical_head = nn.Sequential(nn.Dropout(0.3), nn.Linear(576, 1))
        self.derm_head = nn.Sequential(nn.Dropout(0.3), nn.Linear(576, 1))

    def train(self, mode: bool = True):
        super().train(mode)
        if mode:
            # Frozen stages keep their ImageNet batch-norm statistics.
            self.features[:9].eval()
        return self

    def embed(self, images: torch.Tensor) -> torch.Tensor:
        hidden = self.features(images)
        hidden = self.pool(hidden)
        return torch.flatten(hidden, 1)

    def forward(self, images: torch.Tensor, modality: torch.Tensor) -> torch.Tensor:
        feat = self.embed(images)
        clinical = self.clinical_head(feat).reshape(-1)
        derm = self.derm_head(feat).reshape(-1)
        mask = modality.reshape(-1).float()
        return clinical * (1.0 - mask) + derm * mask


class LesionSet(Dataset):
    def __init__(self, rows: list[dict], train: bool) -> None:
        self.rows = rows
        if train:
            self.transform = T.Compose(
                [
                    T.RandomResizedCrop(IMAGE_SIZE, scale=(0.75, 1.0), ratio=(0.9, 1.12)),
                    T.RandomHorizontalFlip(),
                    T.RandomVerticalFlip(),
                    T.RandomRotation(15),
                    T.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.1, hue=0.02),
                    T.ToImage(),
                    T.ToDtype(torch.float32, scale=True),
                    T.Normalize(IMAGENET_MEAN, IMAGENET_STD),
                ]
            )
        else:
            self.transform = T.Compose(
                [
                    T.Resize((IMAGE_SIZE, IMAGE_SIZE)),
                    T.ToImage(),
                    T.ToDtype(torch.float32, scale=True),
                    T.Normalize(IMAGENET_MEAN, IMAGENET_STD),
                ]
            )

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, index: int):
        row = self.rows[index]
        with Image.open(row["cache"]) as image:
            rgb = image.convert("RGB")
            tensor = self.transform(rgb)
        label = torch.tensor(row["y"], dtype=torch.float32)
        modality = torch.tensor(row["mod"], dtype=torch.float32)
        return tensor, label, modality


def fitzpatrick_label(value) -> str:
    if value is None:
        return "unknown"
    try:
        if np.isnan(value):
            return "unknown"
    except TypeError:
        return "unknown"
    return str(int(value))


def index_images(folder: Path) -> dict[str, Path]:
    found: dict[str, Path] = {}
    if not folder.exists():
        return found
    for path in folder.rglob("*"):
        if path.suffix.lower() in {".jpg", ".jpeg", ".png"}:
            found[path.name] = path
    return found


def build_records() -> tuple[list[dict], dict]:
    ham_images = index_images(DATA / "ham" / "ISIC2018_Task3_Training_Input")
    pad_images: dict[str, Path] = {}
    for part in sorted((DATA / "pad").glob("imgs_part_*")):
        if part.is_dir():
            pad_images.update(index_images(part))

    ham = pd.read_csv(DATA / "ham" / "HAM10000_metadata.csv")
    pad = pd.read_csv(DATA / "pad" / "metadata.csv")
    records: list[dict] = []
    skipped = Counter()

    for row in ham.itertuples(index=False):
        dx = str(row.dx)
        if dx in HAM_POS:
            label = 1
        elif dx in HAM_NEG:
            label = 0
        else:
            skipped["ham_unknown_dx"] += 1
            continue
        path = ham_images.get(f"{row.image_id}.jpg")
        if path is None:
            skipped["ham_missing_file"] += 1
            continue
        records.append(
            {
                "src": path,
                "y": label,
                "mod": 1,
                "group": f"ham:{row.lesion_id}",
                "dx": dx,
                "camera": "dermoscopy",
            }
        )

    fitzpatrick = Counter()
    for row in pad.itertuples(index=False):
        dx = str(row.diagnostic)
        if dx in PAD_POS:
            label = 1
        elif dx in PAD_NEG:
            label = 0
        else:
            skipped["pad_unknown_dx"] += 1
            continue
        path = pad_images.get(str(row.img_id))
        if path is None:
            skipped["pad_missing_file"] += 1
            continue
        raw_fitz = getattr(row, "fitspatrick", None)
        fitz_label = fitzpatrick_label(raw_fitz)
        fitzpatrick[fitz_label] += 1
        records.append(
            {
                "src": path,
                "y": label,
                "mod": 0,
                "group": f"pad:{row.patient_id}",
                "dx": dx,
                "camera": "clinical",
                "fitz": None if fitz_label == "unknown" else fitz_label,
            }
        )

    ham_source = ham["dx_type"].value_counts().to_dict()
    meta = {
        "skipped": dict(skipped),
        "fitzpatrick": dict(fitzpatrick),
        "hamLabelSource": {str(k): int(v) for k, v in ham_source.items()},
        "hamImages": int(sum(1 for r in records if r["mod"] == 1)),
        "padImages": int(sum(1 for r in records if r["mod"] == 0)),
        "hamLesions": int(ham["lesion_id"].nunique()),
        "padPatients": int(pad["patient_id"].nunique()),
    }
    return records, meta


def split_records(records: list[dict]) -> dict[str, list[dict]]:
    group_label: dict[str, int] = {}
    for row in records:
        group_label[row["group"]] = max(group_label.get(row["group"], 0), row["y"])
    y_strat = np.array([group_label[row["group"]] for row in records])
    groups = np.array([row["group"] for row in records])

    outer = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=SEED)
    train_val, test = next(outer.split(np.zeros(len(records)), y_strat, groups))
    inner = StratifiedGroupKFold(n_splits=4, shuffle=True, random_state=SEED)
    relative_train, relative_val = next(
        inner.split(np.zeros(len(train_val)), y_strat[train_val], groups[train_val])
    )
    folds = {
        "train": [records[i] for i in train_val[relative_train]],
        "val": [records[i] for i in train_val[relative_val]],
        "test": [records[i] for i in test],
    }
    for left, right in (("train", "val"), ("train", "test"), ("val", "test")):
        overlap = {row["group"] for row in folds[left]} & {row["group"] for row in folds[right]}
        if overlap:
            raise SystemExit(f"Split leaked {len(overlap)} groups between {left} and {right}")
    return folds


def cache_one(src: Path, dest: Path) -> None:
    if dest.exists() and dest.stat().st_size > 0:
        return
    with Image.open(src) as image:
        rgb = image.convert("RGB")
        rgb.thumbnail((336, 336), Image.Resampling.BILINEAR)
        dest.parent.mkdir(parents=True, exist_ok=True)
        rgb.save(dest, "JPEG", quality=90)


def attach_cache(rows: list[dict]) -> None:
    jobs = []
    for row in rows:
        digest = hashlib.sha1(str(row["src"]).encode()).hexdigest()[:20]
        dest = CACHE / f"{digest}.jpg"
        row["cache"] = dest
        jobs.append((row["src"], dest))
    CACHE.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(tqdm(pool.map(lambda pair: cache_one(*pair), jobs), total=len(jobs), desc="cache"))


def make_loader(rows: list[dict], train: bool, batch_size: int, workers: int) -> DataLoader:
    dataset = LesionSet(rows, train=train)
    generator = torch.Generator()
    generator.manual_seed(SEED)
    if train:
        counts = Counter((row["mod"], row["y"]) for row in rows)
        weights = [1.0 / counts[(row["mod"], row["y"])] for row in rows]
        sampler = WeightedRandomSampler(weights, num_samples=len(rows), replacement=True, generator=generator)
        return DataLoader(
            dataset,
            batch_size=batch_size,
            sampler=sampler,
            num_workers=workers,
            persistent_workers=workers > 0,
        )
    return DataLoader(
        dataset,
        batch_size=batch_size,
        shuffle=False,
        num_workers=workers,
        persistent_workers=workers > 0,
    )


@torch.no_grad()
def collect_predictions(model: DermBridge, loader: DataLoader, device: torch.device) -> dict[int, tuple[np.ndarray, np.ndarray]]:
    model.eval()
    buckets: dict[int, list[tuple[np.ndarray, np.ndarray]]] = {0: [], 1: []}
    for images, labels, modality in loader:
        images = images.to(device)
        modality = modality.to(device)
        probs = torch.sigmoid(model(images, modality)).cpu().numpy()
        mods = modality.cpu().numpy().astype(int)
        ys = labels.numpy().astype(int)
        for camera in (0, 1):
            mask = mods == camera
            if np.any(mask):
                buckets[camera].append((ys[mask], probs[mask]))
    packed = {}
    for camera, parts in buckets.items():
        if not parts:
            packed[camera] = (np.array([], dtype=int), np.array([], dtype=float))
        else:
            packed[camera] = (np.concatenate([p[0] for p in parts]), np.concatenate([p[1] for p in parts]))
    return packed


def safe_auc(y: np.ndarray, scores: np.ndarray) -> float | None:
    if y.size == 0 or len(np.unique(y)) < 2:
        return None
    return float(roc_auc_score(y, scores))


def safe_ap(y: np.ndarray, scores: np.ndarray) -> float | None:
    if y.size == 0 or len(np.unique(y)) < 2:
        return None
    return float(average_precision_score(y, scores))


def rf(value: float | None, places: int = 4):
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return None
    return round(float(value), places)


def count_split(rows: list[dict], camera: str) -> dict:
    subset = [row for row in rows if row["camera"] == camera]
    pos = sum(row["y"] for row in subset)
    return {"n": len(subset), "positives": pos, "negatives": len(subset) - pos}


def metric_block(y: np.ndarray, scores: np.ndarray, threshold: float | None) -> dict:
    block = {
        "n": int(y.size),
        "positives": int(y.sum()) if y.size else 0,
        "auc": rf(safe_auc(y, scores)),
        "averagePrecision": rf(safe_ap(y, scores)),
        "sensitivity": None,
        "specificity": None,
        "tp": None,
        "fp": None,
        "tn": None,
        "fn": None,
    }
    if threshold is not None and y.size:
        rates = rates_at(y, scores, threshold)
        block.update(
            {
                "sensitivity": rf(rates["sensitivity"]),
                "specificity": rf(rates["specificity"]),
                "tp": rates["tp"],
                "fp": rates["fp"],
                "tn": rates["tn"],
                "fn": rates["fn"],
            }
        )
    return block


class ExportPathway(nn.Module):
    """One camera, with the 0–255 preprocessing baked in so the server matches."""

    def __init__(self, features: nn.Module, pool: nn.Module, head: nn.Module) -> None:
        super().__init__()
        self.features = features
        self.pool = pool
        self.head = head
        self.register_buffer("mean", torch.tensor(IMAGENET_MEAN).view(1, 3, 1, 1))
        self.register_buffer("std", torch.tensor(IMAGENET_STD).view(1, 3, 1, 1))

    def forward(self, image: torch.Tensor) -> torch.Tensor:
        x = image / 255.0
        x = (x - self.mean) / self.std
        hidden = self.pool(self.features(x))
        hidden = torch.flatten(hidden, 1)
        return self.head(hidden).reshape(-1)


def export_onnx(model: DermBridge, which: str, path: Path) -> None:
    head = model.clinical_head if which == "clinical" else model.derm_head
    linear = next(module for module in head.modules() if isinstance(module, nn.Linear))
    pathway = ExportPathway(
        copy.deepcopy(model.features).eval(),
        copy.deepcopy(model.pool).eval(),
        copy.deepcopy(linear).eval(),
    ).eval()
    dummy = torch.randint(0, 256, (2, 3, IMAGE_SIZE, IMAGE_SIZE), dtype=torch.float32)
    with torch.no_grad():
        reference = pathway(dummy)
    path.parent.mkdir(parents=True, exist_ok=True)
    export_kwargs = dict(
        input_names=["image"],
        output_names=["logit"],
        opset_version=17,
        dynamic_axes={"image": {0: "batch"}, "logit": {0: "batch"}},
        dynamo=False,
    )
    torch.onnx.export(pathway, (dummy,), str(path), **export_kwargs)

    import onnxruntime as ort

    session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    got = session.run(None, {"image": dummy.numpy()})[0]
    delta = float(np.max(np.abs(got - reference.numpy())))
    print(f"onnx {which} max abs diff {delta:.6f}", flush=True)
    if delta > 1e-3:
        raise SystemExit(f"ONNX export for {which} drifted from PyTorch ({delta})")


def train(args: argparse.Namespace) -> None:
    set_seed(SEED)
    torch.set_num_threads(max(1, torch.get_num_threads()))
    device = torch.device("cpu")
    print("Loading tables", flush=True)
    records, meta = build_records()
    folds = split_records(records)
    for name, rows in folds.items():
        print(
            f"{name}: {len(rows)} images, "
            f"phone {count_split(rows, 'clinical')}, "
            f"dermoscopy {count_split(rows, 'dermoscopy')}",
            flush=True,
        )
    everything = [row for rows in folds.values() for row in rows]
    attach_cache(everything)

    model = DermBridge(pretrained=True).to(device)
    train_loader = make_loader(folds["train"], True, args.batch_size, args.workers)
    val_loader = make_loader(folds["val"], False, args.batch_size * 2, args.workers)
    test_loader = make_loader(folds["test"], False, args.batch_size * 2, args.workers)

    backbone = [p for p in model.features.parameters() if p.requires_grad]
    heads = list(model.clinical_head.parameters()) + list(model.derm_head.parameters())
    optimizer = torch.optim.AdamW(
        [
            {"params": backbone, "lr": 1e-4},
            {"params": heads, "lr": 1e-3},
        ],
        weight_decay=1e-4,
    )
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)

    best_state = None
    best_key = (-1.0, -1.0)
    stale = 0
    history = []
    started = time.time()

    for epoch in range(1, args.epochs + 1):
        model.train()
        running = 0.0
        seen = 0
        for images, labels, modality in tqdm(train_loader, desc=f"epoch {epoch}", leave=False):
            images = images.to(device)
            labels = labels.to(device)
            modality = modality.to(device)
            optimizer.zero_grad(set_to_none=True)
            logits = model(images, modality)
            loss = nn.functional.binary_cross_entropy_with_logits(logits, labels)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            running += float(loss.item()) * labels.shape[0]
            seen += int(labels.shape[0])
        scheduler.step()
        val_pred = collect_predictions(model, val_loader, device)
        clinical_auc = safe_auc(*val_pred[0]) or 0.0
        derm_auc = safe_auc(*val_pred[1]) or 0.0
        mean_loss = running / max(seen, 1)
        history.append(
            {
                "epoch": epoch,
                "trainLoss": round(mean_loss, 4),
                "valAucClinical": rf(clinical_auc),
                "valAucDermoscopy": rf(derm_auc),
            }
        )
        print(
            f"epoch {epoch} loss {mean_loss:.4f} val AUC phone {clinical_auc:.3f} dermoscopy {derm_auc:.3f}",
            flush=True,
        )
        key = (clinical_auc, derm_auc)
        if key > best_key:
            best_key = key
            best_state = copy.deepcopy(model.state_dict())
            stale = 0
        else:
            stale += 1
            if epoch >= 3 and stale >= 2:
                print("Stopping early: phone validation AUC stopped improving.", flush=True)
                break

    if best_state is None:
        raise SystemExit("Training produced no checkpoint")
    model.load_state_dict(best_state)
    val_pred = collect_predictions(model, val_loader, device)
    test_pred = collect_predictions(model, test_loader, device)

    thresholds = {}
    for camera, name in ((0, "clinical"), (1, "dermoscopy")):
        y_val, p_val = val_pred[camera]
        chosen = choose_threshold(y_val, p_val, min_sensitivity=MIN_SENSITIVITY)
        thresholds[name] = chosen
        print(
            f"{name} threshold {chosen['threshold']:.3f} "
            f"val sens {chosen['sensitivity']:.3f} spec {chosen['specificity']:.3f}",
            flush=True,
        )

    clinical_t = float(thresholds["clinical"]["threshold"])
    derm_t = float(thresholds["dermoscopy"]["threshold"])

    def modality_report(name: str, camera: int, dataset: str, label: str, threshold: float) -> dict:
        chosen = thresholds[name]
        return {
            "label": label,
            "dataset": dataset,
            "threshold": rf(threshold, 4),
            "rule": chosen["rule"],
            "validation": metric_block(*val_pred[camera], threshold),
            "test": metric_block(*test_pred[camera], threshold),
        }

    card = {
        "ready": True,
        "name": "Dermbridge",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "imageSize": IMAGE_SIZE,
        "seed": SEED,
        "epochsRan": history[-1]["epoch"],
        "history": history,
        "seconds": round(time.time() - started, 1),
        "selection": "Checkpoint with the highest validation ROC AUC on smartphone photos. Dermoscopy AUC breaks ties.",
        "architecture": (
            "MobileNetV3-Small trunk started from ImageNet. Stages through the 48-channel "
            "blocks stay frozen, including their batch-norm statistics. The 96-channel stages, "
            "the final convolution, and two linear scores are trained. Phone photos and "
            "dermoscopic photos share the trunk and use different scores. Training samples "
            "are rebalanced so each camera and each class contribute equally."
        ),
        "fusion": (
            "These datasets are not paired views of the same lesion, so there is no learned "
            "fusion. When both photos are present the site shows both scores and does not average them."
        ),
        "positiveClasses": {
            "clinical": ["ACK actinic keratosis", "BCC basal cell carcinoma", "MEL melanoma", "SCC squamous cell carcinoma"],
            "dermoscopy": ["akiec actinic keratosis and Bowen's", "bcc basal cell carcinoma", "mel melanoma"],
        },
        "negativeClasses": {
            "clinical": ["NEV nevus", "SEK seborrheic keratosis"],
            "dermoscopy": ["nv nevus", "bkl benign keratosis", "df dermatofibroma", "vasc vascular lesion"],
        },
        "split": (
            "StratifiedGroupKFold keeps every HAM10000 lesion and every PAD-UFES-20 patient "
            "inside a single split. About 60% train, 20% validation, 20% test. The validation "
            "set chooses the screening line. The test set is scored once, after that choice."
        ),
        "counts": {
            "clinical": {name: count_split(rows, "clinical") for name, rows in folds.items()},
            "dermoscopy": {name: count_split(rows, "dermoscopy") for name, rows in folds.items()},
        },
        "modalities": {
            "clinical": modality_report(
                "clinical",
                0,
                "PAD-UFES-20",
                "Smartphone or regular camera",
                clinical_t,
            ),
            "dermoscopy": modality_report(
                "dermoscopy",
                1,
                "HAM10000",
                "Dermoscopy",
                derm_t,
            ),
        },
        "fitzpatrick": meta["fitzpatrick"],
        "hamLabelSource": meta["hamLabelSource"],
        "skipped": meta["skipped"],
        "population": {
            "padPatients": meta["padPatients"],
            "hamLesions": meta["hamLesions"],
            "padImages": meta["padImages"],
            "hamImages": meta["hamImages"],
        },
        "licenses": [
            {
                "dataset": "PAD-UFES-20",
                "license": "CC BY 4.0",
                "citation": "Pacheco et al., Data in Brief, 2020. DOI: 10.17632/zr7vgbcyr2.1",
            },
            {
                "dataset": "HAM10000",
                "license": "CC BY-NC 4.0",
                "citation": "Tschandl, Rosendahl, and Kittler, Scientific Data, 2018. DOI: 10.1038/sdata.2018.161",
            },
        ],
    }

    CARD_PATH.write_text(json.dumps(card, indent=2) + "\n")
    print(f"Wrote {CARD_PATH}", flush=True)
    model.eval()
    export_onnx(model, "clinical", WEIGHTS / "clinical.onnx")
    export_onnx(model, "dermoscopy", WEIGHTS / "dermoscopy.onnx")
    print(f"Done in {card['seconds']}s", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--epochs", type=int, default=5)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--workers", type=int, default=2)
    train(parser.parse_args())


if __name__ == "__main__":
    main()
