#!/usr/bin/env python3
"""Écrit ../version.json (numéro de version + empreinte sha256 de chaque fichier de l'appli).
Usage : python3 version.py            -> recalcule les empreintes, garde le numéro
        python3 version.py 3 "1.2"    -> nouvelle version n° 3, nom 1.2
"""
import hashlib, json, os, sys
WEB = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FILES = ['index.html', 'app.js', 'faq.js', 'stove.js', 'params.js', 'style.css', 'mqtt.min.js', 'manifest.webmanifest']
FILES += sorted('icons/' + f for f in os.listdir(os.path.join(WEB, 'icons')) if f.endswith('.png'))
p = os.path.join(WEB, 'version.json')
old = json.load(open(p)) if os.path.exists(p) else {'build': 1, 'name': '1.0'}
build = int(sys.argv[1]) if len(sys.argv) > 1 else old['build']
name = sys.argv[2] if len(sys.argv) > 2 else (old['name'] if build == old['build'] else str(build))
files = {f: hashlib.sha256(open(os.path.join(WEB, f), 'rb').read()).hexdigest() for f in FILES}
sizes = {f: os.path.getsize(os.path.join(WEB, f)) for f in FILES}
json.dump({'build': build, 'name': name, 'dir': f'v{build}', 'files': files, 'sizes': sizes}, open(p, 'w'), indent=1)
print(f'version.json : n° {build} ({name}), {len(files)} fichiers')
