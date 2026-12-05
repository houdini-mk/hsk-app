"""Schreibt je Kapitel ein Briefing für die Autoren: python tools/content/brief.py"""
from common import CONTENT
from pathlib_hsk import Curriculum

OUT = CONTENT / "brief"


def main():
    cur = Curriculum()
    OUT.mkdir(exist_ok=True)
    for level, index, plan in cur.chapters:
        groups, order, _ = cur.layout(level, index)
        before = sorted(cur.known_before(level, index), key=lambda hz: (cur.by_hz[hz][0]["hsk"], cur.by_hz[hz][0]["id"]))
        lines = [f"# HSK {level}, chapter {index}: {plan['title']}", f"Can-do: {plan['cando']}",
                 f"Write the file tools/content/chapters/hsk{level}-c{index:02d}.txt", "",
                 "## Lessons in order (a sentence may only use words taught up to its lesson)"]
        for kind, nr in order:
            if kind == "w":
                lines.append(f"words lesson {nr}: " + "  ".join(
                    f"{k} ({cur.by_key[k]['py']}, {cur.by_key[k]['de']})" for k in groups[nr - 1]))
                lines.append("   -> one 'S <key> | sentence | German' line for each of these words")
            elif kind == "g":
                g = plan["grammar"][nr - 1]
                lines.append(f"grammar lesson G {nr}: {g['title']} — {g.get('focus', '')} (syllabus rows {', '.join(g['refs'])})")
            elif kind == "d":
                lines.append(f"dialog {nr}: uses words taught up to here")
        # ab HSK 3 genügt der Hinweis auf die früheren Stufen; gelistet wird nur die eigene und die vorige Stufe
        first_listed = 1 if level <= 2 else level - 1
        listed = [hz for hz in before if cur.by_hz[hz][0]["hsk"] >= first_listed]
        head = f"## Words known from earlier chapters ({len(before)})"
        if first_listed > 1:
            head += f" - all HSK 1-{first_listed - 1} words are known, plus:"
        lines += ["", head, " ".join(listed) or "(none - this is the very first chapter)"]
        (OUT / f"hsk{level}-c{index:02d}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(len(cur.chapters), "briefings")


if __name__ == "__main__":
    main()
