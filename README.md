# Dermbridge

**Non-commercial product.** You may use, share, and study Dermbridge for research, teaching, and other non-commercial purposes. You may not sell it, include it in a paid product, or use it for commercial advantage. This limit follows the HAM10000 dataset license, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).

Dermbridge is a research prototype for a skin-lesion screen that people can use with a phone. It is trained on two public image sets: smartphone photos from PAD-UFES-20 and dermoscopic photos from HAM10000. Photos from a cellphone are able to be input to the model. A dermoscopic photo is optional and gets its own score.

It is not a medical device and not a diagnosis. A score under the screening line does not mean a lesion is benign. Anything new, changing, bleeding, or worrying needs to be evaluated by a clinician.

## Attribution

The model was trained on the datasets below. This repository does not include the original photographs. The weight files are an adaptation: a MobileNetV3-Small trunk fine-tuned to score lesions, not a copy of the source images.

### HAM10000

Philipp Tschandl, Cliff Rosendahl, and Harald Kittler. “The HAM10000 dataset, a large collection of multi-source dermatoscopic images of common pigmented skin lesions.” *Scientific Data* 5, 180161 (2018). https://doi.org/10.1038/sdata.2018.161

License: [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/)

### PAD-UFES-20

Andre G. C. Pacheco, Gustavo R. Lima, Amanda S. Salomão, Breno Krohling, Igor P. Biral, Gabriel G. de Angelo, Fábio C. R. Alves Jr., José G. M. Esgario, Alana C. Simora, Pedro B. C. Castro, Felipe B. Rodrigues, Patricia H. L. Frasson, Renato A. Krohling, Helder Knidel, Maria C. S. Santos, Rachel B. do Espírito Santo, Telma L. S. G. Macedo, Tania R. P. Canuto, and Luíz F. S. de Barros. “PAD-UFES-20: A skin lesion dataset composed of patient data and clinical images collected from smartphones.” *Data in Brief* 32, 106221 (2020). https://doi.org/10.1016/j.dib.2020.106221

Dataset record: https://doi.org/10.17632/zr7vgbcyr2.1

License: [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)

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
