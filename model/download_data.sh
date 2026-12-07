#!/usr/bin/env bash
# Download the public training sets. Images stay in data/ and are not committed.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p data/ham data/pad

echo "HAM10000 metadata"
curl -fL --retry 3 -o data/ham/HAM10000_metadata.csv \
  "https://dataverse.harvard.edu/api/access/datafile/4338392?format=original"

echo "ISIC 2018 Task 3 training images (HAM10000 photographs)"
curl -fL --retry 3 -o data/ham/ISIC2018_Task3_Training_Input.zip \
  "https://isic-archive.s3.amazonaws.com/challenges/2018/ISIC2018_Task3_Training_Input.zip"

echo "PAD-UFES-20 metadata and image archives"
curl -fL --retry 3 -o data/pad/metadata.csv \
  "https://huggingface.co/datasets/shanewei/pad-ufes-20-official-zips/resolve/main/metadata.csv"
curl -fL --retry 3 -o data/pad/imgs_part_1.zip \
  "https://huggingface.co/datasets/shanewei/pad-ufes-20-official-zips/resolve/main/imgs_part_1.zip"
curl -fL --retry 3 -o data/pad/imgs_part_2.zip \
  "https://huggingface.co/datasets/shanewei/pad-ufes-20-official-zips/resolve/main/imgs_part_2.zip"
curl -fL --retry 3 -o data/pad/imgs_part_3.zip \
  "https://huggingface.co/datasets/shanewei/pad-ufes-20-official-zips/resolve/main/imgs_part_3.zip"

echo "Unpacking"
unzip -qo data/ham/ISIC2018_Task3_Training_Input.zip -d data/ham
unzip -qo data/pad/imgs_part_1.zip -d data/pad
unzip -qo data/pad/imgs_part_2.zip -d data/pad
unzip -qo data/pad/imgs_part_3.zip -d data/pad
echo "Done. Next: python model/train.py"
