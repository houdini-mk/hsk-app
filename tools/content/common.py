"""Gemeinsame Grundlagen der Inhaltspipeline (Wortschlüssel, Lehrplan, Pfade)."""
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
ASSETS = ROOT / "app" / "src" / "main" / "assets"
CONTENT = ROOT / "tools" / "content"
SYLLABUS = CONTENT / "syllabus.json"

LEVELS = [1, 2, 3, 4, 5, 6]
# Zahl der offiziellen Aufgabentypen je Stufe = Kapitelzahl
CHAPTERS = {1: 15, 2: 17, 3: 22, 4: 30, 5: 28, 6: 24}


def load_words():
    return json.loads((ASSETS / "words.json").read_text(encoding="utf-8"))


def word_keys(words):
    """Eindeutiger Schlüssel je Wort: Schreibung, bei Homographen 'Schreibung#id'."""
    count = Counter(w["hz"] for w in words)
    return {w["id"]: (w["hz"] if count[w["hz"]] == 1 else f"{w['hz']}#{w['id']}") for w in words}


def load_syllabus():
    return json.loads(SYLLABUS.read_text(encoding="utf-8"))


NUMERAL = re.compile(r"^[零〇一二两三四五六七八九十百千万亿]+$")
PUNCT = set("。，、？！：；“”‘’（）—…《》·,.?!:;\"'()-~～")


def is_punct(tok):
    return all(c in PUNCT for c in tok)
