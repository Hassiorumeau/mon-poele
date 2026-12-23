#!/bin/bash
# Prépare une mise à jour : ../mise-a-jour/version.json et ../mise-a-jour/v<numéro>/
# Usage : ./make-update.sh <numéro> <nom>   puis commit + push sur main : les téléphones l'installent au lancement suivant.
set -e
cd "$(dirname "$0")"
python3 version.py "$@"
cd ..
B=$(python3 -c "import json; print(json.load(open('version.json'))['build'])")
OUT=mise-a-jour/v$B
rm -rf "$OUT" && mkdir -p "$OUT/icons"
cp index.html app.js faq.js stove.js params.js style.css mqtt.min.js manifest.webmanifest "$OUT/"
cp icons/*.png "$OUT/icons/"
cp version.json mise-a-jour/version.json
# On garde les 3 dernières versions
ls -d mise-a-jour/v* | grep -E '/v[0-9]+$' | sort -t v -k 2 -n | head -n -3 | xargs -r rm -rf
echo "Prêt : mise-a-jour/version.json + $OUT"
