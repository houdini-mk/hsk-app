"""Baut die Web-Version: web/ + Daten aus app/src/main/assets -> site/

Aufruf (im Projektordner):  python tools/build_web.py
Danach lokal ansehen:        python -m http.server 8080 --directory site
"""
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
ASSETS = ROOT / "app" / "src" / "main" / "assets"
SITE = ROOT / "site"

if SITE.exists():
    shutil.rmtree(SITE)
shutil.copytree(WEB, SITE)
DATA = SITE / "data"
DATA.mkdir()
for name in ("words.json", "chars.json", "radicals.json"):
    shutil.copy2(ASSETS / name, DATA / name)
for folder in ("strokes", "path", "audio"):
    shutil.copytree(ASSETS / folder, DATA / folder)
(SITE / ".nojekyll").write_text("")
size = sum(f.stat().st_size for f in SITE.rglob("*") if f.is_file())
print(f"site/ fertig: {sum(1 for _ in SITE.rglob('*') if _.is_file())} Dateien, {size / 1e6:.1f} MB")
