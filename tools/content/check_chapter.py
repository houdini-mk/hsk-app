"""Prüft Kapitelinhalte: python tools/content/check_chapter.py <Stufe> <Kapitel> [<Kapitel> ...] | all

Fehler (müssen behoben werden) und Hinweise (prüfen).
"""
import sys

from common import is_punct
from pathlib_hsk import ChapterFile, Curriculum, dialog_count, tokenize, unknown_tokens


def check(cur, level, index, verbose=True):
    errors, warnings = [], []
    path = cur.path(level, index)
    if not path.exists():
        return [f"missing file {path.name}"], []
    plan = cur.chapter(level, index)
    f = ChapterFile(path.read_text(encoding="utf-8"))
    errors += f.errors
    keys = plan["words"]
    chapter_hz = [cur.by_key[k]["hz"] for k in keys]
    names = set(f.names)

    def check_pinyin(tokens, where):
        for hz, py, _ in tokens:
            if py is None and not is_punct(hz) and hz not in f.names and hz in cur.by_hz:
                readings = {w["py"].replace(" ", "").lower() for w in cur.by_hz[hz]}
                if len(readings) > 1:
                    warnings.append(f"{where}: {hz} has several readings {sorted(readings)}; "
                                    f"'{cur.by_hz[hz][0]['py']}' is used unless you write {hz}{{pinyin}}")

    # Beispielsätze
    groups, order, at = cur.layout(level, index)
    for gi, g in enumerate(groups, 1):
        known = at[("w", gi)]
        for k in g:
            hz = cur.by_key[k]["hz"]
            if k not in f.sentences:
                errors.append(f"S line missing for {k}")
                continue
            zh, de = f.sentences[k]
            toks = tokenize(zh, f.names)
            words_in = [t for t, _, _ in toks]
            if not any(hz == t or (len(hz) > 1 and hz in t) for t in words_in) and hz not in "".join(words_in):
                errors.append(f"S {k}: sentence does not contain {hz}")
            elif hz not in words_in and hz in "".join(words_in) and not any(hz in t for t in words_in):
                warnings.append(f"S {k}: {hz} should be its own token")
            unk = [u for u in unknown_tokens(toks, known, names) if u != hz]
            if len(unk) > 1:
                errors.append(f"S {k}: not yet taught: {' '.join(unk)} (allowed: earlier words, this lesson, names)")
            elif unk:
                warnings.append(f"S {k}: not yet taught: {unk[0]}")
            if len([t for t in words_in if not is_punct(t)]) > (8 if level <= 2 else 16 if level <= 4 else 24):
                errors.append(f"S {k}: sentence too long for level {level}")
            if not de:
                errors.append(f"S {k}: German translation missing")
            check_pinyin(toks, f"S {k}")
    for k in f.sentences:
        if k not in keys:
            errors.append(f"S {k}: not a word of this chapter")

    # Dialoge
    need = dialog_count(len(keys))
    if len(f.dialogs) != need:
        errors.append(f"{len(f.dialogs)} dialogs, exactly {need} required")
    for d_no, d in enumerate(f.dialogs[:need], 1):
        known = at[("d", d_no)]
        if not 4 <= len(d["lines"]) <= 12:
            errors.append(f"dialog {d_no}: {len(d['lines'])} lines (4-12)")
        if not 1 <= len(d["questions"]) <= 3:
            errors.append(f"dialog {d_no}: 1-3 questions")
        for q, answers in d["questions"]:
            if len(answers) < 3 or len(set(answers)) != len(answers):
                errors.append(f"dialog {d_no}: question needs 3+ different answers: {q}")
        total = []
        for _, zh, de in d["lines"]:
            toks = tokenize(zh, f.names)
            total += unknown_tokens(toks, known, names)
            if not de:
                errors.append(f"dialog {d_no}: translation missing")
            check_pinyin(toks, f"dialog {d_no}")
        if len(set(total)) > 3:
            errors.append(f"dialog {d_no}: too many untaught words: {' '.join(sorted(set(total)))}")
        elif total:
            warnings.append(f"dialog {d_no}: untaught: {' '.join(sorted(set(total)))}")
        used = {t for _, zh, _ in d["lines"] for t, _, _ in tokenize(zh, f.names)}
        if len(used & set(chapter_hz)) < min(3, len(chapter_hz)):
            errors.append(f"dialog {d_no}: use at least 3 words of this chapter")

    # Grammatik
    for nr in range(1, len(plan.get("grammar", [])) + 1):
        g = f.grammar.get(nr)
        if not g:
            errors.append(f"G {nr} missing ({plan['grammar'][nr - 1]['title']})")
            continue
        known = at[("g", nr)]
        for k in ("rule", "pattern", "trap"):
            if not g[k]:
                errors.append(f"G {nr}: {k}: missing")
        if len(g["rule"].split()) > 45:
            errors.append(f"G {nr}: rule longer than 45 words")
        if len(g["more"].split()) > 90:
            errors.append(f"G {nr}: more longer than 90 words")
        if not 4 <= len(g["examples"]) <= 6:
            errors.append(f"G {nr}: 4-6 E lines required")
        focus_count = 0
        for zh, de in g["examples"]:
            toks = tokenize(zh, f.names)
            if any(fc for _, _, fc in toks):
                focus_count += 1
            unk = unknown_tokens(toks, known, names)
            focus_words = {t for t, _, fc in toks if fc}
            unk = [u for u in unk if u not in focus_words]
            if len(unk) > 1:
                errors.append(f"G {nr}: not yet taught in '{zh}': {' '.join(unk)}")
            elif unk:
                warnings.append(f"G {nr}: not yet taught: {unk[0]}")
            if not de:
                errors.append(f"G {nr}: translation missing")
            check_pinyin(toks, f"G {nr}")
        if focus_count < 3:
            errors.append(f"G {nr}: mark the focus word with [ ] in at least 3 examples")
        if len(g["dist"]) < 3:
            errors.append(f"G {nr}: X line with 3+ wrong choices required")
    for nr in f.grammar:
        if nr > len(plan.get("grammar", [])):
            errors.append(f"G {nr}: the plan has only {len(plan.get('grammar', []))} grammar lessons")
    return errors, warnings


def main(argv):
    cur = Curriculum()
    if argv == ["all"]:
        targets = [(lv, i) for lv, i, _ in cur.chapters]
    else:
        level = int(argv[0])
        targets = [(level, int(i)) for i in argv[1:]]
    total_e = total_w = 0
    for lv, i in targets:
        e, w = check(cur, lv, i)
        total_e += len(e)
        total_w += len(w)
        for x in e:
            print(f"ERROR {lv}-{i:02d} {x}")
        if argv != ["all"]:
            for x in w[:60]:
                print(f"warn  {lv}-{i:02d} {x}")
    print(f"{len(targets)} chapters, {total_e} errors, {total_w} warnings")
    return 1 if total_e else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
