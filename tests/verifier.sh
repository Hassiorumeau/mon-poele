#!/bin/bash
# Contrôle complet à passer avant chaque publication. Tout doit être bon, sinon on ne pousse pas.
# ACCORD="phrase exacte" : seule phrase tolérée malgré PRIVE (le crédit affiché dans Réglages, accord donné par l'auteur).
# PRIVE="mot1|mot2" ajoute des mots à chercher (prénom, numéro…) : ne pas les écrire dans le dépôt.
set -eo pipefail
cd "$(dirname "$0")/.."
unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS
T=$(mktemp -d); PID=; trap 'rm -rf "$T"; [ -z "$PID" ] || kill $PID' EXIT
echo "1. Code et empreintes"
for f in app faq stove params sw; do node --check $f.js; done
python3 - <<'P'
import hashlib, json, os, sys
v = json.load(open('mise-a-jour/version.json')); d = f"mise-a-jour/{v['dir']}/"
assert v['dir'] == f"v{v['build']}" and v == json.load(open('version.json')), 'version.json différents'
for f, h in v['files'].items():
    for p in (d + f, f):
        assert hashlib.sha256(open(p, 'rb').read()).hexdigest() == h, 'empreinte fausse : ' + p
found = {os.path.relpath(os.path.join(r, x), d) for r, _, fs in os.walk(d) for x in fs}
assert found == set(v['files']), 'fichiers en trop ou manquants'
print(f"   version {v['name']} (n° {v['build']}), {len(found)} fichiers")
P
node - <<'P'
const fs = require('fs'), v = require(process.cwd() + '/mise-a-jour/version.json'), src = fs.readFileSync('app.js', 'utf8');
const old = fs.readdirSync('mise-a-jour').filter((d) => /^v\d+$/.test(d) && d !== v.dir).some((d) => fs.readFileSync(`mise-a-jour/${d}/app.js`, 'utf8') === src);
const m = src.match(/const NEWS = (\{[\s\S]*?\n\});/), l = m && eval('(' + m[1] + ')')[v.build];
if (old) console.log('   retour à une ancienne version : pas de nouveautés à annoncer');
else if (!Array.isArray(l) || !l.length || l.length > 3 || l.some((x) => !x.trim() || x.length > 100)) { console.log(`NOUVEAUTÉS manquantes ou trop longues pour la version n° ${v.build} (NEWS dans app.js : 1 à 3 phrases de 100 signes au plus)`); process.exit(1); }
else console.log('   nouveautés : ' + l.join(' | '));
P
echo "2. Données personnelles et secrets"
git ls-files -co --exclude-standard | grep -iE 'keystore|\.jks$|\.pass$' && { echo "SECRET dans le dépôt"; exit 1; }
R='[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}|(\+33|\b0)[ .-]?[1-9]([ .-]?[0-9]{2}){4}\b|\b(192\.168|10\.[0-9]+|172\.(1[6-9]|2[0-9]|3[01]))\.[0-9]+\.[0-9]+\b|duckdns\.org|\bLT[0-9]{6}[0-9]*[1-9]|\b[A-Za-z0-9]{64}\b'"${PRIVE:+|$PRIVE}"
# On regarde le texte trouvé, pas le code de retour : un fichier supprimé ferait croire que tout va bien
H=$(R="$R" A="${ACCORD:-}" python3 - <<'P'
import os, re, subprocess
R, A = re.compile(os.environ['R'], re.I), os.environ['A']
for f in sorted(set(subprocess.check_output(['git', 'ls-files', '-coz', '--exclude-standard'], text=True).split('\0'))):
    if not os.path.isfile(f) or re.search(r'mqtt\.min\.js|version\.json|^tests/verifier\.sh|\.(png|apk)$', f): continue
    for n, l in enumerate(open(f, encoding='utf-8', errors='replace'), 1):
        if R.search(l.replace(A, '') if A else l): print(f'{f}:{n}:{l.strip()[:200]}')
P
)
[ -z "$H" ] || { echo "$H"; echo "DONNÉE PERSONNELLE possible"; exit 1; }
echo "3. Écrans"
python3 -m http.server 8137 --bind 127.0.0.1 >/dev/null 2>&1 & PID=$!; sleep 1
U=http://127.0.0.1:8137/mise-a-jour/
D=$(python3 -c "import json; print(json.load(open('mise-a-jour/version.json'))['dir'])")
node tests/ecrans.js $U$D/
echo "4. Mise à jour depuis la version précédente"
javac -nowarn -d "$T" android/src/fr/monpoele/app/UpdateCore.java tests/MajTest.java 2>/dev/null
B=${D#v}
java -cp "$T" MajTest $((B-1)) "$T/a" $U $U | tee "$T/o"
[ "$(cut -d' ' -f1,2 "$T/o" | tr '\n' ' ')" = "new $B ok $B " ]
echo "TOUT EST BON"
