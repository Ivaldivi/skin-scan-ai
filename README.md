# Dermbridge

Dermbridge is a research prototype for a skin-lesion screen that people can use with a phone. It is trained on two public image sets: smartphone photos from PAD-UFES-20 and dermoscopic photos from HAM10000. At use time a phone photo is enough. A dermoscopic photo is optional and gets its own score.

It is not a medical device and not a diagnosis. A score under the screening line does not mean a lesion is benign. Anything new, changing, bleeding, or worrying needs a clinician.

HAM10000 is licensed CC BY-NC 4.0. These weights are for non-commercial research demonstration only.

## Use the site

```bash
npm install
npm run dev
```

Open the Screen page, add one lesion photo (JPEG, PNG, or WebP), and crop until the lesion fills the frame. The model sees a 224×224 square. The picture is scored in memory and is not stored.

## Train

The images are not in git. Download them, then train on a machine with PyTorch:

```bash
bash model/download_data.sh
pip install -r model/requirements.txt
python model/train.py
```

`model/train.py` writes `model/card.json` and `public/model/clinical.onnx` plus `public/model/dermoscopy.onnx`. The site reads those files. Splits are by patient (PAD-UFES-20) and by lesion (HAM10000). The screening line is chosen on the validation split for at least 85% sensitivity, then the highest specificity. Test numbers are computed once after that choice.

The trunk is MobileNetV3-Small, initialized from ImageNet. Early stages stay frozen. The last stages and two linear scores are trained, one score per camera. The datasets are not paired views of the same lesion, so the site does not fuse the two scores.

## Sources

- Pacheco et al. PAD-UFES-20. Data in Brief, 2020. https://doi.org/10.17632/zr7vgbcyr2.1 (CC BY 4.0)
- Tschandl, Rosendahl, and Kittler. HAM10000. Scientific Data, 2018. https://doi.org/10.1038/sdata.2018.161 (CC BY-NC 4.0)
