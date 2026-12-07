"""Threshold and rate helpers for the screening scores.

The operating point prefers catching suspicious lesions. Among validation
thresholds that reach the sensitivity target, we keep the one with the
highest specificity. If none qualify, we fall back to the Youden index.
"""

from __future__ import annotations

import numpy as np


def rates_at(y_true: np.ndarray, scores: np.ndarray, threshold: float) -> dict:
    y = np.asarray(y_true).astype(int)
    s = np.asarray(scores, dtype=float)
    pred = s >= threshold
    tp = int(np.sum(pred & (y == 1)))
    fp = int(np.sum(pred & (y == 0)))
    tn = int(np.sum(~pred & (y == 0)))
    fn = int(np.sum(~pred & (y == 1)))
    sensitivity = tp / (tp + fn) if (tp + fn) else 0.0
    specificity = tn / (tn + fp) if (tn + fp) else 0.0
    return {
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "sensitivity": sensitivity,
        "specificity": specificity,
    }


def choose_threshold(
    y_true: np.ndarray,
    scores: np.ndarray,
    min_sensitivity: float = 0.85,
) -> dict:
    y = np.asarray(y_true).astype(int)
    s = np.asarray(scores, dtype=float)
    if y.size == 0:
        raise ValueError("choose_threshold received no scores")

    candidates = np.unique(s)
    qualified: list[tuple[tuple[float, float], dict]] = []
    youden: tuple[tuple[float, float, float], dict] | None = None

    for raw in candidates:
        threshold = float(raw)
        rates = rates_at(y, s, threshold)
        rates["threshold"] = threshold
        if rates["sensitivity"] + 1e-12 >= min_sensitivity:
            qualified.append(((rates["specificity"], threshold), rates))
        j_key = (rates["sensitivity"] + rates["specificity"], rates["specificity"], threshold)
        if youden is None or j_key > youden[0]:
            youden = (j_key, rates)

    if qualified:
        best = max(qualified, key=lambda item: item[0])[1]
        best["rule"] = (
            f"On the validation photos, the threshold is the highest "
            f"specificity among scores that still catch at least "
            f"{min_sensitivity:.0%} of suspicious lesions."
        )
        return best

    assert youden is not None
    fallback = youden[1]
    fallback["rule"] = (
        "No validation threshold reached the sensitivity target, so the "
        "line is the Youden point (sensitivity + specificity)."
    )
    return fallback
