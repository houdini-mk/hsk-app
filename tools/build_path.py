"""Baut den Lernweg aus Plan, Kapiteldateien und Stufe 0.

Aufruf: python tools/build_path.py
Ausgabe (app/src/main/assets/path/):
  index.json      Stufen, Kapitel, Lektionen (ohne Texte)
  stage0.json     Grundlagen-Lektionen
  hsk<n>.json     Beispielsätze, Dialoge, Grammatik je Stufe
Satz = {"t": [[Zeichen, Pinyin, Fokus]], "de": "..."}; Satzzeichen haben Pinyin "".
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "content"))

from common import ASSETS, CONTENT, LEVELS, NUMERAL, is_punct, load_syllabus  # noqa: E402
from pathlib_hsk import ChapterFile, Curriculum, tokenize  # noqa: E402

OUT = ASSETS / "path"
DIGITS = {"零": "líng", "一": "yī", "二": "èr", "两": "liǎng", "三": "sān", "四": "sì", "五": "wǔ", "六": "liù",
          "七": "qī", "八": "bā", "九": "jiǔ", "十": "shí", "百": "bǎi", "千": "qiān", "万": "wàn", "亿": "yì", "〇": "líng"}
# Wörter mit Zeichen außerhalb der Prüfungszeichen
EXTRA = {"口罩": "kǒuzhào", "废气": "fèiqì", "柱子": "zhùzi", "蚊子": "wénzi", "蜘蛛": "zhīzhū", "驻": "zhù"}


class Pinyin:
    def __init__(self, cur):
        self.cur = cur
        chars = json.loads((ASSETS / "chars.json").read_text(encoding="utf-8"))
        self.chars = {c["c"]: c["py"][0] for c in chars if c.get("py")}
        self.unresolved = set()

    def of(self, hz, override, names):
        if is_punct(hz):
            return ""
        if override:
            return override
        if hz in names:
            return names[hz]
        if hz in EXTRA:
            return EXTRA[hz]
        if hz in self.cur.by_hz:
            return self.cur.by_hz[hz][0]["py"]
        if NUMERAL.match(hz):
            return "".join(DIGITS[c] for c in hz)
        if hz.isdigit():
            return ""
        parts = [self.chars.get(c) for c in hz]
        if all(parts):
            return "".join(parts)
        self.unresolved.add(hz)
        return ""


def main():
    cur = Curriculum()
    py = Pinyin(cur)
    syllabus = load_syllabus()
    OUT.mkdir(parents=True, exist_ok=True)
    keys_to_id = {k: w["id"] for k, w in cur.by_key.items()}

    def sent(zh, de, names):
        toks = []
        for hz, override, focus in tokenize(zh, names):
            toks.append([hz, py.of(hz, override, names)] + ([1] if focus else []))
        return {"t": toks, "de": de}

    levels, content, missing = [], {lv: {"sentences": {}, "dialogs": {}, "grammar": {}} for lv in LEVELS}, []
    for level, index, plan in cur.chapters:
        cid = f"{level}-{index:02d}"
        groups, order, _ = cur.layout(level, index)
        path = cur.path(level, index)
        f = ChapterFile(path.read_text(encoding="utf-8")) if path.exists() else ChapterFile("")
        if not path.exists():
            missing.append(cid)
        data = content[level]
        for key, (zh, de) in f.sentences.items():
            if key in keys_to_id:
                data["sentences"][str(keys_to_id[key])] = sent(zh, de, f.names)
        lessons = []
        for kind, nr in order:
            if kind == "w":
                lessons.append({"id": f"{cid}-w{nr}", "type": "words", "words": [keys_to_id[k] for k in groups[nr - 1]]})
            elif kind == "g" and nr in f.grammar:
                g, planned = f.grammar[nr], plan["grammar"][nr - 1]
                gid = f"{cid}-g{nr}"
                lessons.append({"id": gid, "type": "grammar", "title": g["title"]})
                data["grammar"][gid] = {
                    "title": g["title"], "rule": g["rule"], "pattern": g["pattern"], "trap": g["trap"], "more": g["more"],
                    "refs": planned.get("refs", []),
                    "examples": [sent(zh, de, f.names) for zh, de in g["examples"]],
                    "focus": g["focus"], "dist": g["dist"],
                }
            elif kind == "d" and nr <= len(f.dialogs):
                d = f.dialogs[nr - 1]
                did = f"{cid}-d{nr}"
                lessons.append({"id": did, "type": "dialog", "title": d["title"]})
                names = {}
                speakers = sorted({s for s, _, _ in d["lines"]})
                for s, person in zip(speakers, f.names):
                    names[s] = [person, f.names[person]]
                data["dialogs"][did] = {
                    "title": d["title"], "names": names,
                    "lines": [{"s": s, **sent(zh, de, f.names)} for s, zh, de in d["lines"]],
                    "questions": [{"q": q, "a": a} for q, a in d["questions"]],
                }
            elif kind == "t":
                lessons.append({"id": f"{cid}-t", "type": "test"})
        if not levels or levels[-1]["level"] != level:
            levels.append({"level": level, "chapters": []})
        levels[-1]["chapters"].append({"id": cid, "task": plan["task"], "title": plan["title"], "cando": plan["cando"],
                                       "words": [keys_to_id[k] for k in plan["words"]], "lessons": lessons})

    stage0 = json.loads((CONTENT / "stage0.json").read_text(encoding="utf-8"))
    handwriting = {str(lv): syllabus["handwriting"][str(lv)] for lv in LEVELS}
    index = {"version": 1,
             "stage0": {"title": stage0["title"], "cando": stage0["cando"],
                        "lessons": [{"id": l["id"], "title": l["title"]} for l in stage0["lessons"]]},
             "handwriting": handwriting,
             "grammarRows": {str(lv): len(syllabus["grammar"][str(lv)]) for lv in LEVELS},
             "levels": levels}
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    (OUT / "index.json").write_text(dump(index), encoding="utf-8")
    (OUT / "stage0.json").write_text(dump(stage0), encoding="utf-8")
    for lv in LEVELS:
        (OUT / f"hsk{lv}.json").write_text(dump(content[lv]), encoding="utf-8")
    n = sum(len(c["lessons"]) for l in levels for c in l["chapters"])
    print(f"{sum(len(l['chapters']) for l in levels)} Kapitel, {n} Lektionen,"
          f" {sum(len(c['sentences']) for c in content.values())} Beispielsätze,"
          f" {sum(len(c['dialogs']) for c in content.values())} Dialoge,"
          f" {sum(len(c['grammar']) for c in content.values())} Grammatiklektionen")
    if missing:
        print(f"Ohne Inhaltsdatei: {len(missing)} Kapitel, z. B. {missing[:10]}")
    if py.unresolved:
        print("Pinyin ungeklärt:", " ".join(sorted(py.unresolved)))
    print("Größe:", round(sum(p.stat().st_size for p in OUT.glob('*.json')) / 1e6, 2), "MB")


if __name__ == "__main__":
    main()
