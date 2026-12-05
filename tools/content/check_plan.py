"""Prüft eine Kapitelplanung: python tools/content/check_plan.py <Stufe>

Format tools/content/plan/hsk<n>.json:
{"level": n, "chapters": [
   {"task": "T06", "title": "Grüßen und danken", "cando": "Du kannst ...",
    "words": ["我", "你", "点#33", ...],
    "grammar": [{"title": "Fragen mit 吗", "refs": ["S1-12"], "focus": "吗 am Satzende"}]}
 ],
 "coveredByWords": ["S1-04"]}
"""
import json
import sys
from collections import Counter

from common import CHAPTERS, CONTENT, load_syllabus, load_words, word_keys

GRAMMAR_TARGET = {1: (24, 40), 2: (26, 45), 3: (30, 50), 4: (30, 55), 5: (24, 45), 6: (20, 36)}


def main(level):
    errors, warnings = [], []
    p = CONTENT / "plan" / f"hsk{level}.json"
    plan = json.loads(p.read_text(encoding="utf-8"))
    words = load_words()
    keys = word_keys(words)
    want = {keys[w["id"]] for w in words if w["hsk"] == level}
    syl = load_syllabus()
    rows = {g["id"] for g in syl["grammar"][str(level)]}
    tasks = {f"T{i + 1:02d}" for i in range(CHAPTERS[level])}

    chapters = plan.get("chapters", [])
    if len(chapters) != CHAPTERS[level]:
        errors.append(f"{len(chapters)} chapters, expected {CHAPTERS[level]}")
    seen_tasks = Counter(c.get("task") for c in chapters)
    if set(seen_tasks) != tasks or any(v != 1 for v in seen_tasks.values()):
        errors.append(f"each task T01..T{CHAPTERS[level]:02d} exactly once; missing {sorted(tasks - set(seen_tasks))}")

    used = Counter()
    refs = set(plan.get("coveredByWords", []))
    total_grammar = 0
    for i, c in enumerate(chapters, 1):
        for k in ("title", "cando", "words"):
            if not c.get(k):
                errors.append(f"chapter {i}: missing {k}")
        used.update(c.get("words", []))
        avg = len(want) / CHAPTERS[level]
        if len(c.get("words", [])) > avg * 1.8 + 4:
            warnings.append(f"chapter {i}: {len(c['words'])} words (average {avg:.0f})")
        if len(c.get("words", [])) < 6:
            errors.append(f"chapter {i}: fewer than 6 words")
        for g in c.get("grammar", []):
            total_grammar += 1
            if not g.get("title") or not g.get("refs"):
                errors.append(f"chapter {i}: grammar lesson needs title and refs")
            refs.update(g.get("refs", []))
        if len(c.get("grammar", [])) > 5:
            errors.append(f"chapter {i}: more than 5 grammar lessons")

    missing = want - set(used)
    extra = set(used) - want
    dup = [k for k, v in used.items() if v > 1]
    if missing:
        errors.append(f"{len(missing)} words not assigned, e.g. {sorted(missing)[:40]}")
    if extra:
        errors.append(f"unknown word keys: {sorted(extra)[:40]}")
    if dup:
        errors.append(f"words assigned twice: {dup[:40]}")
    if rows - refs:
        errors.append(f"grammar rows not covered: {sorted(rows - refs)}")
    if refs - rows:
        errors.append(f"unknown grammar refs: {sorted(refs - rows)[:30]}")
    lo, hi = GRAMMAR_TARGET[level]
    if not lo <= total_grammar <= hi:
        errors.append(f"{total_grammar} grammar lessons, expected between {lo} and {hi}")

    for w in warnings:
        print("WARN", w)
    for e in errors:
        print("ERROR", e)
    print(f"HSK{level}: {len(chapters)} chapters, {sum(used.values())} words, {total_grammar} grammar lessons,"
          f" {len(errors)} errors")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(int(sys.argv[1])))
