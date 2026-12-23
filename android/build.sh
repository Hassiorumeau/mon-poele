#!/bin/bash
# Fabrique l'APK Mon Poêle à partir des fichiers du dossier parent (outils Android de Debian/Ubuntu)
set -e
cd "$(dirname "$0")"
SDK=/usr/lib/android-sdk
BT=$(ls -d $SDK/build-tools/* | tail -1)
JAR=$SDK/platforms/android-23/android.jar
rm -rf build && mkdir -p build/gen build/classes build/assets/www
WEB="$(cd .. && pwd)"
python3 version.py
# La clé de signature n'est pas dans le dépôt : donner son dossier dans KEYS
KEYS="${KEYS:-.}"
cp -r "$WEB"/{index.html,app.js,faq.js,stove.js,params.js,style.css,mqtt.min.js,manifest.webmanifest,version.json,icons} build/assets/www/
$BT/aapt package -f -m -J build/gen -M AndroidManifest.xml -S res -I $JAR
javac -nowarn -source 8 -target 8 -bootclasspath $JAR -d build/classes build/gen/fr/monpoele/app/R.java src/fr/monpoele/app/*.java 2>&1 | grep -v "^warning\|^Picked up\|^Note:" || true
test -f build/classes/fr/monpoele/app/MainActivity.class
$BT/dx --dex --min-sdk-version=21 --output=build/classes.dex build/classes
$BT/aapt package -f -M AndroidManifest.xml -S res -A build/assets -I $JAR -F build/unsigned.apk
(cd build && $BT/aapt add unsigned.apk classes.dex >/dev/null)
zipalign -f -p 4 build/unsigned.apk build/aligned.apk
apksigner sign --ks "$KEYS/keystore.jks" --ks-pass "file:$KEYS/keystore.pass" --ks-key-alias monpoele --out build/MonPoele.apk build/aligned.apk
apksigner verify --print-certs build/MonPoele.apk | head -2
ls -la build/MonPoele.apk
