#!/bin/bash
# Retour en arrière : republie une ancienne version sous un numéro plus grand, seul moyen pour que les téléphones déjà mis à jour la prennent.
# Usage : ./retour.sh <numéro de la version à remettre>   puis tests/verifier.sh, commit et push sur main.
set -e
cd "$(dirname "$0")/.."
OLD="${1:-}"
[[ "$OLD" =~ ^[0-9]+$ ]] || { echo "Usage : ./retour.sh <numéro>. Versions gardées : $(ls mise-a-jour | grep '^v[0-9]')  ; les plus anciennes sont dans l'historique Git"; exit 1; }
PUB=$(python3 -c "import json; print(json.load(open('mise-a-jour/version.json'))['build'])")
[ "$OLD" -lt "$PUB" ] || { echo "La version $OLD n'est pas plus ancienne que la version publiée ($PUB)"; exit 1; }
# Commit qui a publié cette version
C=$(git log --format=%H --diff-filter=A -- "mise-a-jour/v$OLD/index.html" | tail -1)
[ -n "$C" ] || { echo "Version $OLD introuvable dans l'historique (clone incomplet ? git fetch --unshallow)"; exit 1; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
if [ -d "mise-a-jour/v$OLD" ]; then cp -r "mise-a-jour/v$OLD/." "$T/"
else git archive "$C" "mise-a-jour/v$OLD" | tar -x -C "$T" --strip-components=2; fi
test -f "$T/index.html"
NAME=$(git show "$C:mise-a-jour/version.json" | python3 -c "import json,sys; print(json.load(sys.stdin)['name'].replace(' (retour)',''))")
# Les fichiers de travail reviennent aussi à l'ancienne version (la version défectueuse reste dans Git)
rm -f icons/*.png; cp -r "$T/." .
android/make-update.sh $((PUB+1)) "$NAME (retour)"
