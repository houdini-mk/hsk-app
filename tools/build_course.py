"""
Baut Kurs und Grammatik aus den Textdateien in tools/course/ zu app/src/main/assets/course.json.

Aufruf:  python -I tools/build_course.py <datenordner> <projektordner>
Benötigt: die von build_hsk.py erzeugten assets/words.json und chars.json
          sowie makemeahanzi/dictionary.txt (Lesungen für Namen und seltene Zeichen).

Prüft und berichtet (tools/report/course_report.txt):
- Lektionswörter, die nicht in der HSK-Liste stehen, und doppelt eingeführte Wörter
- HSK-1/2-Wörter, die in keiner Lektion eingeführt werden
- unbekannte Grammatik-IDs, nicht verwendete Grammatik-Einheiten
- Wörter in Dialogen/Beispielen, die über HSK 2 hinausgehen (zur Kontrolle)
"""
import json
import os
import re
import sys
from collections import defaultdict

DATA, PROJ = sys.argv[1], sys.argv[2]
ASSETS = os.path.join(PROJ, "app", "src", "main", "assets")
COURSE_DIR = os.path.join(PROJ, "tools", "course")
REPORT = os.path.join(PROJ, "tools", "report")

words = json.load(open(os.path.join(ASSETS, "words.json"), encoding="utf-8"))
chars = json.load(open(os.path.join(ASSETS, "chars.json"), encoding="utf-8"))

word_by_hz = defaultdict(list)
for w in words:
    word_by_hz[w["hz"]].append(w)
for lst in word_by_hz.values():
    lst.sort(key=lambda w: (w["hsk"], w["id"]))

char_py = {c["c"]: (c["py"][0] if c["py"] else "") for c in chars}
mmah = {}
with open(os.path.join(DATA, "makemeahanzi", "dictionary.txt"), encoding="utf-8") as f:
    for line in f:
        o = json.loads(line)
        if o.get("pinyin"):
            mmah[o["character"]] = o["pinyin"][0]

PUNCT = set("。，、？！：；“”‘’（）—…《》,.?!:;\"'()-")
warnings = []
foreign = defaultdict(set)   # Lektion → Wörter über HSK 2


def is_cjk(ch):
    return "㐀" <= ch <= "鿿"


def token_pinyin(tok, where):
    """Pinyin eines Tokens: Override {…}, sonst HSK-Wort, sonst Zeichen für Zeichen."""
    m = re.fullmatch(r"(.+?)\{(.+)\}", tok)
    if m:
        return m.group(1), m.group(2)
    if all(c in PUNCT for c in tok) or not any(is_cjk(c) for c in tok):
        return tok, ""
    if tok in word_by_hz:
        w = word_by_hz[tok][0]
        if w["hsk"] > 2:
            foreign[where].add(tok)
        return tok, "".join(w["syl"]) if w["syl"] else w["py"].replace(" ", "")
    parts = []
    for c in tok:
        if not is_cjk(c):
            parts.append(c)
            continue
        p = char_py.get(c) or mmah.get(c)
        if not p:
            warnings.append(f"{where}: keine Lesung für {c} in {tok}")
            p = "?"
        parts.append(p)
    return tok, "".join(parts)


TOKEN_RE = re.compile(r"\[?[^\s{]+\{[^}]*\}\]?|\S+")


def parse_sentence(text, where):
    """'我 [是] 学生 。' → Tokens [[hz, py], …] und Index des Fokuswortes."""
    toks, focus = [], -1
    # Wörter durch Leerzeichen getrennt; Pinyin-Ausnahmen in {…} dürfen selbst Leerzeichen enthalten
    for raw in TOKEN_RE.findall(text):
        if raw.startswith("[") and "]" in raw:
            inner = raw[1:raw.index("]")] + raw[raw.index("]") + 1:]
            focus = len(toks)
            raw = inner
        hz, py = token_pinyin(raw, where)
        toks.append([hz, py])
    return toks, focus


# ---------------------------------------------------------------- Grammatik

grammar = []
gram_ids = set()
for fn in ("grammar_hsk1.txt", "grammar_hsk2.txt"):
    cur = None
    for line in open(os.path.join(COURSE_DIR, fn), encoding="utf-8"):
        line = line.rstrip("\n")
        if not line.strip() or line.startswith("#"):
            continue
        if line.startswith("@"):
            gid, hsk, title = [x.strip() for x in line[1:].split("|")]
            cur = {"id": gid, "hsk": int(hsk), "title": title, "pattern": "", "text": [], "ex": [], "dist": []}
            grammar.append(cur)
            gram_ids.add(gid)
            continue
        key, _, val = line.partition(":")
        val = val.strip()
        if key == "pattern":
            cur["pattern"] = val
        elif key == "text":
            cur["text"].append(val)
        elif key == "ex":
            zh, de = [x.strip() for x in val.split("|", 1)]
            toks, focus = parse_sentence(zh, cur["id"])
            if focus < 0:
                warnings.append(f"{cur['id']}: Beispiel ohne [Fokus]: {zh}")
            cur["ex"].append({"t": toks, "f": focus, "de": de})
        elif key == "dist":
            cur["dist"] = val.split()

for g in grammar:
    for e in g["ex"]:
        f = e["t"][e["f"]][0] if e["f"] >= 0 else None
        if len([d for d in g["dist"] if d != f]) < 3:
            warnings.append(f"{g['id']}: weniger als 3 Ablenker für {f}")

# ---------------------------------------------------------------- Kurs

chapters = []
introduced = {}
used_grammar = set()
for fn in ("course_hsk1.txt", "course_hsk2.txt"):
    chap = lesson = None
    for line in open(os.path.join(COURSE_DIR, fn), encoding="utf-8"):
        line = line.rstrip("\n")
        if not line.strip() or line.startswith("#"):
            continue
        if line.startswith("= "):
            cid, hsk, title, desc = [x.strip() for x in line[2:].split("|")]
            chap = {"id": cid, "hsk": int(hsk), "title": title, "desc": desc, "lessons": []}
            chapters.append(chap)
            continue
        if line.startswith("- "):
            n = len(chap["lessons"]) + 1
            lesson = {"id": f"{chap['id']}-{n}", "title": line[2:].strip(), "words": [], "grammar": [],
                      "names": {}, "tip": "", "dialog": [], "qs": []}
            chap["lessons"].append(lesson)
            continue
        m = re.match(r"^([A-Z]): (.*)$", line)
        if m and lesson is not None:
            zh, de = [x.strip() for x in m.group(2).split("|", 1)]
            toks, _ = parse_sentence(zh, lesson["id"])
            lesson["dialog"].append({"s": m.group(1), "t": toks, "de": de})
            continue
        key, _, val = line.partition(":")
        val = val.strip()
        if key == "words":
            for hz in val.split():
                if hz not in word_by_hz:
                    warnings.append(f"{lesson['id']}: Wort nicht in HSK-Liste: {hz}")
                    continue
                # Bei gleicher Schreibung (过 guò/guo, 花 Blume/ausgeben) alle Bedeutungen bis HSK 2 einführen
                group = [w for w in word_by_hz[hz] if w["hsk"] <= 2] or word_by_hz[hz][:1]
                if group[0]["hsk"] > 2:
                    warnings.append(f"{lesson['id']}: Wort {hz} ist HSK {group[0]['hsk']}")
                new = [w for w in group if w["id"] not in introduced]
                if not new:
                    warnings.append(f"{lesson['id']}: {hz} schon eingeführt in {introduced[group[0]['id']]}")
                for w in new:
                    introduced[w["id"]] = lesson["id"]
                    lesson["words"].append(w["id"])
        elif key == "grammar":
            for gid in val.split():
                if gid not in gram_ids:
                    warnings.append(f"{lesson['id']}: unbekannte Grammatik {gid}")
                else:
                    lesson["grammar"].append(gid)
                    used_grammar.add(gid)
        elif key == "names":
            for part in re.findall(r"[A-Z]=(?:[^\s{]+\{[^}]*\}|\S+)", val):
                k, _, v = part.partition("=")
                hz, py = token_pinyin(v, lesson["id"])
                lesson["names"][k] = [hz, py]
        elif key == "tip":
            lesson["tip"] = val
        elif key == "q":
            parts = [x.strip() for x in val.split("|")]
            lesson["qs"].append({"q": parts[0], "a": parts[1:]})

# ---------------------------------------------------------------- Prüfungen

hsk12 = [w for w in words if w["hsk"] <= 2]
missing = [w for w in hsk12 if w["id"] not in introduced]
unused_g = [g["id"] for g in grammar if g["id"] not in used_grammar]

os.makedirs(REPORT, exist_ok=True)
with open(os.path.join(REPORT, "course_report.txt"), "w", encoding="utf-8") as f:
    f.write(f"Kapitel: {len(chapters)} | Lektionen: {sum(len(c['lessons']) for c in chapters)} | Grammatik: {len(grammar)}\n")
    f.write(f"Eingeführte Wörter: {len(introduced)} von {len(hsk12)} (HSK 1–2)\n\n")
    f.write("## Warnungen\n" + "\n".join(warnings) + "\n\n")
    f.write("## HSK-1/2-Wörter ohne Lektion\n" + " ".join(f"{w['hz']}({w['hsk']})" for w in missing) + "\n\n")
    f.write("## Grammatik ohne Lektion\n" + " ".join(unused_g) + "\n\n")
    f.write("## Wörter über HSK 2 in Texten\n")
    for k in sorted(foreign):
        f.write(f"{k}: {' '.join(sorted(foreign[k]))}\n")

with open(os.path.join(ASSETS, "course.json"), "w", encoding="utf-8") as f:
    json.dump({"grammar": grammar, "chapters": chapters}, f, ensure_ascii=False, separators=(",", ":"))

print(f"Kapitel {len(chapters)}, Lektionen {sum(len(c['lessons']) for c in chapters)}, Grammatik {len(grammar)}")
print(f"Wörter eingeführt {len(introduced)}/{len(hsk12)}, fehlend {len(missing)}, Warnungen {len(warnings)}, Grammatik unbenutzt {len(unused_g)}")
