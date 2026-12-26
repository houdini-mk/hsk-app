"""
Baut die Datenbasis der App aus offenen Quellen.

Quellen (Pfad per Argument, siehe unten):
  syllabus/  uranbekanarbaev/hsk-3.0-vocabulary-dataset  (HSK-Prüfungslehrplan 11/2025, IDs, Pinyin, Wortart)
  cedict/    bezlant/hsk-3-vocabulary                      (Langzeichen, englische Bedeutungen, CC BY-SA 4.0)
  mmah/      skishore/makemeahanzi                         (Zeichen: Zerlegung, Radikal, Lesungen; LGPL/Arphic)
  hwd/       chanind/hanzi-writer-data                     (Strichdaten; Arphic Public License)

Deutsche Übersetzungen kommen aus tools/de/*.tsv (id<TAB>deutsch), Radikale aus tools/radicals.tsv.

Aufruf:  python -I tools/build_hsk.py <datenordner> <projektordner>
Ergebnis: app/src/main/assets/{words.json, chars.json, radicals.json, strokes/<hex>.json}
"""
import csv
import json
import os
import re
import sys
import unicodedata
from collections import Counter, defaultdict

DATA = sys.argv[1]
PROJ = sys.argv[2]
ASSETS = os.path.join(PROJ, "app", "src", "main", "assets")
TOOLS = os.path.join(PROJ, "tools")
MAX_LEVEL = 6
LEVEL_SIZE = 20

# ---------------------------------------------------------------- Pinyin

TONE_MARKS = {
    "ā": ("a", 1), "á": ("a", 2), "ǎ": ("a", 3), "à": ("a", 4),
    "ē": ("e", 1), "é": ("e", 2), "ě": ("e", 3), "è": ("e", 4),
    "ī": ("i", 1), "í": ("i", 2), "ǐ": ("i", 3), "ì": ("i", 4),
    "ō": ("o", 1), "ó": ("o", 2), "ǒ": ("o", 3), "ò": ("o", 4),
    "ū": ("u", 1), "ú": ("u", 2), "ǔ": ("u", 3), "ù": ("u", 4),
    "ǖ": ("ü", 1), "ǘ": ("ü", 2), "ǚ": ("ü", 3), "ǜ": ("ü", 4),
    "ń": ("n", 2), "ň": ("n", 3), "ǹ": ("n", 4), "ḿ": ("m", 2),
}

INITIALS = ["", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x",
            "zh", "ch", "sh", "r", "z", "c", "s", "y", "w"]
FINALS = ["a", "o", "e", "ai", "ei", "ao", "ou", "an", "en", "ang", "eng", "ong", "er",
          "i", "ia", "ie", "iao", "iu", "ian", "in", "iang", "ing", "iong",
          "u", "ua", "uo", "uai", "ui", "uan", "un", "uang", "ueng",
          "ü", "üe", "üan", "ün", "ue", "van", "r", "ng", "n", "m", "io"]
SYLLABLES = {i + f for i in INITIALS for f in FINALS} | {"ê", "hm", "hng", "ng", "n", "m"}


def strip_tones(s: str):
    """'nǐ' -> ('ni', 3). Neutraler Ton = 5."""
    base, tone = [], 5
    for ch in unicodedata.normalize("NFC", s):
        if ch in TONE_MARKS:
            b, t = TONE_MARKS[ch]
            base.append(b)
            tone = t
        else:
            base.append(ch)
    return "".join(base), tone


def fix_syl(hz: str, py: str, sy: list):
    """CEDICT nennt bei Mehrfachlesungen (只 zhī/zhǐ) oft die andere Lesung: der Ton der Wortliste gilt.
    Ausnahmen: 一/不 (Tonänderung wird eigens erklärt) und tonlose Silben (neutraler Ton)."""
    seg = segment(py, len(sy)) if sy else None
    if not seg or len(seg) != len(sy):
        return sy
    out = []
    for ch, a, b in zip([c for c in hz if is_cjk(c)], sy, seg):
        ta, tb = strip_tones(a.lower())[1], strip_tones(b.lower())[1]
        same_base = strip_tones(a.lower())[0] == strip_tones(b.lower())[0]
        if same_base and ch not in "一不" and ta != 5 and tb != 5 and (ta != tb or a.lower() != b.lower()):
            out.append(b)
        else:
            out.append(a)
    return out


def segment(py: str, n: int):
    """Zerlegt Pinyin ohne Leerzeichen (z. B. 'bàba') in n Silben."""
    py = py.replace("'", " ").replace("’", " ").replace("-", " ").replace("·", " ")
    parts = [p for p in py.split() if p]
    if len(parts) == n:
        return parts
    word = "".join(parts)
    low = word.lower()
    plain = "".join(strip_tones(c)[0] for c in low)
    best = {}

    def rec(i, k):
        if (i, k) in best:
            return best[(i, k)]
        if i == len(plain):
            return [] if k == 0 else None
        if k == 0:
            return None
        for L in range(min(6, len(plain) - i), 0, -1):
            if plain[i:i + L] in SYLLABLES:
                rest = rec(i + L, k - 1)
                if rest is not None:
                    best[(i, k)] = [word[i:i + L]] + rest
                    return best[(i, k)]
        best[(i, k)] = None
        return None

    res = rec(0, n)
    return res


def is_cjk(ch: str) -> bool:
    return "㐀" <= ch <= "鿿" or "豈" <= ch <= "﫿"


# ---------------------------------------------------------------- Laden

def load_syllabus():
    path = os.path.join(DATA, "hsk-3.0-vocabulary-dataset", "data", "hsk-3.0-all.csv")
    with open(path, encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    out = []
    for r in rows:
        lv = r["level"]
        if not lv.isdigit() or int(lv) > MAX_LEVEL:
            continue
        out.append(r)
    return out


def load_cedict():
    path = os.path.join(DATA, "hsk-3-vocabulary", "hsk-3.0-vocabulary.json")
    with open(path, encoding="utf-8") as f:
        rows = json.load(f)
    by = defaultdict(list)
    for r in rows:
        by[r["simplified"]].append(r)
    return by


def load_mmah():
    d = {}
    with open(os.path.join(DATA, "makemeahanzi", "dictionary.txt"), encoding="utf-8") as f:
        for line in f:
            o = json.loads(line)
            d[o["character"]] = o
    return d


def load_tsv(path):
    m = {}
    if not os.path.exists(path):
        return m
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\n")
            if not line or line.startswith("#") or "\t" not in line:
                continue
            k, v = line.split("\t", 1)
            m[k.strip()] = v.strip()
    return m


def load_de(folder):
    m = {}
    if os.path.isdir(folder):
        for fn in sorted(os.listdir(folder)):
            if fn.endswith(".tsv"):
                m.update(load_tsv(os.path.join(folder, fn)))
    return m


# Chinesische Wortarten des Lehrplans -> Gruppe (für Ablenker) und Kurzname de/en
POS = {
    "名": ("n", "Subst.", "n."), "动": ("v", "Verb", "v."), "形": ("adj", "Adj.", "adj."),
    "副": ("adv", "Adv.", "adv."), "代": ("pron", "Pron.", "pron."), "数": ("num", "Zahlw.", "num."),
    "量": ("mw", "Zählw.", "MW"), "介": ("prep", "Präp.", "prep."), "连": ("conj", "Konj.", "conj."),
    "助": ("part", "Partikel", "part."), "叹": ("int", "Interj.", "interj."), "拟声": ("ono", "Lautm.", "onom."),
    "前缀": ("aff", "Präfix", "prefix"), "后缀": ("aff", "Suffix", "suffix"),
}


def pos_info(cn: str):
    parts = [p for p in re.split(r"[、,，/ ]+", cn or "") if p]
    if not parts:
        return "other", "", ""
    g = POS.get(parts[0], ("other", "", ""))[0]
    de = ", ".join(dict.fromkeys(POS[p][1] for p in parts if p in POS))
    en = ", ".join(dict.fromkeys(POS[p][2] for p in parts if p in POS))
    return g, de, en


def short_en(defs, limit=60):
    """Erste 1–3 Bedeutungen, ohne Klammer-Erklärungen am Anfang, gekürzt."""
    out = []
    for d in defs:
        d = d.strip()
        if not d or d.startswith("variant of") or d.startswith("surname"):
            continue
        out.append(d)
        if len("; ".join(out)) > limit or len(out) >= 3:
            break
    s = "; ".join(out) if out else (defs[0] if defs else "")
    return s[: limit + 20]


# ---------------------------------------------------------------- Wörter

# Einträge, die in der englischen Quelle fehlen
EN_FIX = {"差点儿": "almost; nearly", "要不": "otherwise; how about"}

def build_words(syl, ced, de_words):
    words = []
    missing_en, bad_seg = [], []
    used = set()
    for r in syl:
        hz = r["hanzi"].strip()
        lv = int(r["level"])
        n_cjk = sum(1 for c in hz if is_cjk(c))
        cands = ced.get(hz, [])
        c = min(cands, key=lambda x: abs(int(x["level"]) - lv) if str(x["level"]).isdigit() else 9) if cands else None
        py = r["pinyin"].strip()
        # Silben: zuerst aus der gespaltenen Quelle, sonst selbst zerlegen
        sy = None
        if c and len(c["pinyin"].split()) == n_cjk and strip_tones(c["pinyin"].replace(" ", "").lower())[0] == strip_tones(py.replace(" ", "").lower())[0]:
            sy = c["pinyin"].split()
        if sy is None:
            sy = segment(py, n_cjk)
        if sy:
            sy = fix_syl(hz, py, sy)
        if sy is None:
            # Erhua (…r) oder Sonderfälle: als eine Einheit behandeln
            bad_seg.append(f"{r['id']}\t{hz}\t{py}")
            sy = []
        en = short_en(c["definitions"]) if c else EN_FIX.get(hz, "")
        if not en:
            missing_en.append(f"{r['id']}\t{hz}\t{py}")
        g, pos_de, pos_en = pos_info(r["part_of_speech"])
        trad = c["traditional"] if c and c["traditional"] != hz else ""
        wid = int(r["id"])
        words.append({
            "id": wid, "hz": hz, "tr": trad, "py": py, "syl": sy,
            "pos": pos_de, "posEn": pos_en, "pg": g, "hsk": lv,
            "en": en, "de": de_words.get(str(wid), ""),
            "full": "; ".join(c["definitions"]) if c else "",
        })
        used.add(hz)
    return words, missing_en, bad_seg


def assign_levels(items, stage_prefix, key="hsk"):
    by = defaultdict(list)
    for it in items:
        by[it[key]].append(it)
    for lv, lst in by.items():
        for i, it in enumerate(lst):
            it["stage"] = f"{stage_prefix}{lv}"
            it["level"] = i // LEVEL_SIZE + 1


# ---------------------------------------------------------------- Zeichen

def build_chars(words, mmah, de_chars, hwd_dir):
    first_level = {}
    count = Counter()
    examples = defaultdict(list)
    for w in words:
        for ch in w["hz"]:
            if not is_cjk(ch):
                continue
            count[ch] += 1
            first_level[ch] = min(first_level.get(ch, 99), w["hsk"])
            if len(examples[ch]) < 4:
                examples[ch].append(w["id"])
    chars = []
    no_strokes = []
    for ch in first_level:
        m = mmah.get(ch, {})
        hp = os.path.join(hwd_dir, ch + ".json")
        nstrokes = 0
        if os.path.exists(hp):
            with open(hp, encoding="utf-8") as f:
                nstrokes = len(json.load(f)["strokes"])
        else:
            no_strokes.append(ch)
        chars.append({
            "c": ch,
            "py": m.get("pinyin", []),
            "en": (m.get("definition") or "").split(";")[0].strip()[:60],
            "de": de_chars.get(ch, ""),
            "rad": m.get("radical", ""),
            "dec": m.get("decomposition", ""),
            "ety": (m.get("etymology") or {}).get("hint", ""),
            "n": nstrokes,
            "hsk": first_level[ch],
            "freq": count[ch],
            "ex": examples[ch],
        })
    # Reihenfolge: HSK-Stufe, dann Häufigkeit in den HSK-Wörtern, dann Strichzahl
    chars.sort(key=lambda c: (c["hsk"], -c["freq"], c["n"]))
    # Bausteine vor zusammengesetzten Zeichen derselben Stufe (stabile Verschiebung)
    order = {c["c"]: i for i, c in enumerate(chars)}
    for c in chars:
        comps = [x for x in c["dec"] if is_cjk(x) and x in order]
        for x in comps:
            if order[x] > order[c["c"]] and next(cc for cc in chars if cc["c"] == x)["hsk"] == c["hsk"]:
                order[x], order[c["c"]] = order[c["c"]] - 0.5, order[x]
    chars.sort(key=lambda c: order[c["c"]])
    for i, c in enumerate(chars):
        c["id"] = 200001 + i
    return chars, no_strokes


def components(dec: str):
    return {x for x in dec if is_cjk(x)}


def add_similar(chars):
    """Ähnlich aussehende Zeichen als Ablenker: gemeinsame Bausteine/Radikal, ähnliche Strichzahl."""
    by_comp = defaultdict(set)
    for c in chars:
        for x in components(c["dec"]) | ({c["rad"]} if c["rad"] else set()):
            by_comp[x].add(c["c"])
    idx = {c["c"]: c for c in chars}
    for c in chars:
        mine = components(c["dec"]) | ({c["rad"]} if c["rad"] else set())
        score = Counter()
        for x in mine:
            for o in by_comp[x]:
                if o != c["c"]:
                    score[o] += 1
        ranked = sorted(score, key=lambda o: (-score[o], abs(idx[o]["n"] - c["n"]), idx[o]["id"]))
        c["sim"] = [idx[o]["id"] for o in ranked[:8]]


def build_radicals(chars, rad_tsv):
    """Radikale/Bausteine, die in mindestens 3 HSK-Zeichen vorkommen und eine Bedeutung haben."""
    cnt = Counter()
    for c in chars:
        seen = components(c["dec"]) | ({c["rad"]} if c["rad"] else set())
        for x in seen:
            cnt[x] += 1
    out = []
    for r, n in cnt.most_common():
        if n < 3 or r not in rad_tsv:
            continue
        de, en, name = (rad_tsv[r].split("\t") + ["", ""])[:3]
        members = [c["id"] for c in chars if r in components(c["dec"]) or c["rad"] == r]
        out.append({"r": r, "de": de, "en": en, "name": name, "count": n, "chars": members[:40]})
    return out, [r for r, n in cnt.most_common() if n >= 3 and r not in rad_tsv]


def write_strokes(chars, hwd_dir):
    out_dir = os.path.join(ASSETS, "strokes")
    os.makedirs(out_dir, exist_ok=True)
    for c in chars:
        src = os.path.join(hwd_dir, c["c"] + ".json")
        if not os.path.exists(src):
            continue
        with open(src, encoding="utf-8") as f:
            d = json.load(f)
        # Mediane auf ganze Zahlen; Pfade bleiben unverändert
        o = {"s": d["strokes"], "m": [[[int(p[0]), int(p[1])] for p in m] for m in d["medians"]]}
        with open(os.path.join(out_dir, f"{ord(c['c']):x}.json"), "w", encoding="utf-8") as f:
            json.dump(o, f, ensure_ascii=False, separators=(",", ":"))


# ---------------------------------------------------------------- Hauptteil

def main():
    syl = load_syllabus()
    ced = load_cedict()
    mmah = load_mmah()
    de_words = load_de(os.path.join(TOOLS, "de"))
    de_chars = load_de(os.path.join(TOOLS, "de_chars"))
    rad_tsv = load_tsv(os.path.join(TOOLS, "radicals.tsv"))
    hwd_dir = os.path.join(DATA, "hanzi-writer-data", "data")

    words, missing_en, bad_seg = build_words(syl, ced, de_words)
    assign_levels(words, "HSK")
    chars, no_strokes = build_chars(words, mmah, de_chars, hwd_dir)
    assign_levels(chars, "Z")
    add_similar(chars)
    radicals, rad_missing = build_radicals(chars, rad_tsv)

    os.makedirs(ASSETS, exist_ok=True)
    full = {w["id"]: w.pop("full") for w in words}
    with open(os.path.join(ASSETS, "words.json"), "w", encoding="utf-8") as f:
        json.dump(words, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(ASSETS, "chars.json"), "w", encoding="utf-8") as f:
        json.dump(chars, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(ASSETS, "radicals.json"), "w", encoding="utf-8") as f:
        json.dump(radicals, f, ensure_ascii=False, separators=(",", ":"))
    write_strokes(chars, hwd_dir)

    # Arbeitsdateien für Übersetzung und Kontrolle
    rep = os.path.join(TOOLS, "report")
    os.makedirs(rep, exist_ok=True)
    with open(os.path.join(rep, "words_todo.tsv"), "w", encoding="utf-8") as f:
        for w in words:
            if not w["de"]:
                f.write(f"{w['id']}\t{w['hz']}\t{w['py']}\t{w['pos']}\t{full[w['id']] or w['en']}\n")
    with open(os.path.join(rep, "chars_todo.tsv"), "w", encoding="utf-8") as f:
        for c in chars:
            if not c["de"]:
                f.write(f"{c['c']}\t{'/'.join(c['py'])}\t{c['en']}\n")
    with open(os.path.join(rep, "radicals_todo.tsv"), "w", encoding="utf-8") as f:
        for r in rad_missing:
            m = mmah.get(r, {})
            f.write(f"{r}\t{'/'.join(m.get('pinyin', []))}\t{m.get('definition', '')}\n")
    with open(os.path.join(rep, "problems.txt"), "w", encoding="utf-8") as f:
        f.write("## Ohne englische Bedeutung\n" + "\n".join(missing_en) + "\n\n")
        f.write("## Silbenzerlegung fehlgeschlagen\n" + "\n".join(bad_seg) + "\n\n")
        f.write("## Ohne Strichdaten\n" + " ".join(no_strokes) + "\n")

    lv = Counter(w["hsk"] for w in words)
    print("Wörter:", len(words), dict(sorted(lv.items())))
    print("Zeichen:", len(chars), dict(sorted(Counter(c["hsk"] for c in chars).items())))
    print("Radikale:", len(radicals), "| ohne Bedeutung:", len(rad_missing))
    print("ohne EN:", len(missing_en), "| Silben-Problem:", len(bad_seg), "| ohne Striche:", len(no_strokes))
    print("DE Wörter:", sum(1 for w in words if w["de"]), "| DE Zeichen:", sum(1 for c in chars if c["de"]))


if __name__ == "__main__":
    main()
