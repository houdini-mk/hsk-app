"""Gemeinsame Logik für Prüfung und Bau der Kapitelinhalte.

Inhaltsdatei tools/content/chapters/hsk<n>-c<kk>.txt (UTF-8), Zeilen:

  N 王明{Wáng Míng} 安娜{Ānnà} 德国{Déguó}      Eigennamen mit Pinyin (mehrere N-Zeilen erlaubt)
  S <Wortschlüssel> | 我 叫 安娜 。 | Ich heiße Anna.        genau eine je Kapitelwort
  D Titel des Dialogs
  A: 你 好 ！ | Hallo!                                  Sprecher A/B/C
  B: ... | ...
  Q Frage auf Deutsch? | richtige Antwort | falsch | falsch   (1-3 je Dialog)
  G <Nr> | Titel                                         Grammatiklektion Nr. (1-basiert) laut Plan
  rule: kurze Erklärung ohne Fachwörter (höchstens 45 Wörter)
  pattern: [WER] + 是 + [WAS]
  trap: typische Falle für Deutschsprachige
  more: optional, ausführlicher (höchstens 90 Wörter)
  E 我 [是] 学生 。 | Ich bin Student.                     4-6 Beispiele, Fokuswort(e) in [ ]
  X 是 | 很 在 了                                          falsche Antworten für die Lücke (3-5)
  # Kommentar

Wörter in chinesischen Sätzen durch Leerzeichen trennen, Satzzeichen als eigene Zeichen.
Abweichende Aussprache: 长{zhǎng}.
"""
import json
import math
import re

from common import CONTENT, CHAPTERS, LEVELS, NUMERAL, is_punct, load_words, word_keys

CHAPTER_DIR = CONTENT / "chapters"
PLAN_DIR = CONTENT / "plan"
LESSON_SIZE = 5


def lesson_groups(keys):
    """Kapitelwörter in Wort-Lektionen zu 4-5 Wörtern teilen (gleichmäßig)."""
    n = len(keys)
    if n == 0:
        return []
    count = max(1, math.ceil(n / LESSON_SIZE))
    base, extra = divmod(n, count)
    out, i = [], 0
    for k in range(count):
        size = base + (1 if k < extra else 0)
        out.append(keys[i:i + size])
        i += size
    return out


def dialog_count(n_words):
    return 1 if n_words <= 28 else 2 if n_words <= 55 else 3


def lesson_order(n_word_lessons, n_grammar, n_dialogs):
    """Reihenfolge im Kapitel: [('w', i), ('g', k), ('d', j), ..., ('t', 0)]; i/k/j ab 1.

    Grammatik und Dialoge werden gleichmäßig zwischen die Wort-Lektionen verteilt,
    der letzte Dialog steht nach allen Wörtern.
    """
    after = {i: [] for i in range(1, n_word_lessons + 1)}
    for k in range(1, n_grammar + 1):
        after[min(n_word_lessons, math.ceil(k * n_word_lessons / (n_grammar + 1)))].append((0, ("g", k)))
    for j in range(1, n_dialogs + 1):
        after[math.ceil(j * n_word_lessons / n_dialogs)].append((1, ("d", j)))
    out = []
    for i in range(1, n_word_lessons + 1):
        out.append(("w", i))
        out += [item for _, item in sorted(after[i])]
    out.append(("t", 0))
    return out


class Curriculum:
    def __init__(self):
        self.words = load_words()
        self.keys = word_keys(self.words)
        self.by_key = {self.keys[w["id"]]: w for w in self.words}
        # Schreibung -> Einträge, niedrigste Stufe zuerst
        self.by_hz = {}
        for w in sorted(self.words, key=lambda w: (w["hsk"], w["id"])):
            self.by_hz.setdefault(w["hz"], []).append(w)
        self.chapters = []  # (level, index, plan chapter)
        for lv in LEVELS:
            p = PLAN_DIR / f"hsk{lv}.json"
            if p.exists():
                for i, c in enumerate(json.loads(p.read_text(encoding="utf-8"))["chapters"], 1):
                    self.chapters.append((lv, i, c))

    def position(self, level, index):
        for pos, (lv, i, _) in enumerate(self.chapters):
            if lv == level and i == index:
                return pos
        raise KeyError(f"no chapter {level}-{index}")

    def chapter(self, level, index):
        return self.chapters[self.position(level, index)][2]

    def known_before(self, level, index):
        """Schreibungen aller Wörter früherer Kapitel."""
        pos = self.position(level, index)
        return {self.by_key[k]["hz"] for _, _, c in self.chapters[:pos] for k in c["words"]}

    def layout(self, level, index):
        """Wortgruppen, Lektionsfolge und je Lektion die bis dahin gelernten Schreibungen."""
        plan = self.chapter(level, index)
        groups = lesson_groups(plan["words"])
        order = lesson_order(len(groups), len(plan.get("grammar", [])), dialog_count(len(plan["words"])))
        known = set(self.known_before(level, index))
        at = {}
        for kind, nr in order:
            if kind == "w":
                known |= {self.by_key[k]["hz"] for k in groups[nr - 1]}
            at[(kind, nr)] = set(known)
        return groups, order, at

    @staticmethod
    def path(level, index):
        return CHAPTER_DIR / f"hsk{level}-c{index:02d}.txt"


TOKEN = re.compile(r"[^\s{\[\]]+(?:\{[^}]*\})?|\[|\]")


def tokenize(text, names):
    """'我 [是] 王明{Wáng Míng} 。' -> [(hz, py_override, focus)]"""
    out, focus = [], False
    for m in re.finditer(r"\[|\]|[^\s\[\]{}]+(\{[^}]*\})?", text):
        t = m.group(0)
        if t == "[":
            focus = True
            continue
        if t == "]":
            focus = False
            continue
        py = None
        if t.endswith("}") and "{" in t:
            t, py = t[:t.index("{")], t[t.index("{") + 1:-1]
        # angehängte Satzzeichen abtrennen
        tail = []
        while len(t) > 1 and is_punct(t[-1]):
            tail.insert(0, t[-1])
            t = t[:-1]
        head = []
        while len(t) > 1 and is_punct(t[0]):
            head.append(t[0])
            t = t[1:]
        out += [(h, None, False) for h in head]
        out.append((t, py, focus))
        out += [(p, None, False) for p in tail]
    return out


class ChapterFile:
    def __init__(self, text):
        self.names = {}
        self.sentences = {}      # key -> (tokens_text, de)
        self.dialogs = []        # {title, lines:[(speaker, text, de)], questions:[(q, [answers])]}
        self.grammar = {}        # nr -> {title, rule, pattern, trap, more, examples:[(text,de)], dist:[...]}
        self.errors = []
        current_g = None
        for no, raw in enumerate(text.splitlines(), 1):
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            try:
                if line.startswith("N "):
                    for m in re.finditer(r"([^\s{}]+)\{([^}]*)\}", line[2:]):
                        self.names[m.group(1)] = m.group(2)
                elif line.startswith("S "):
                    key, zh, de = [x.strip() for x in line[2:].split("|")]
                    if key in self.sentences:
                        self.errors.append(f"line {no}: second S line for {key}")
                    self.sentences[key] = (zh, de)
                    current_g = None
                elif line.startswith("D "):
                    self.dialogs.append({"title": line[2:].strip(), "lines": [], "questions": []})
                    current_g = None
                elif re.match(r"^[A-D]:", line):
                    zh, de = [x.strip() for x in line[2:].split("|")]
                    self.dialogs[-1]["lines"].append((line[0], zh, de))
                elif line.startswith("Q "):
                    parts = [x.strip() for x in line[2:].split("|")]
                    self.dialogs[-1]["questions"].append((parts[0], parts[1:]))
                elif line.startswith("G "):
                    nr, title = [x.strip() for x in line[2:].split("|", 1)]
                    current_g = {"title": title, "rule": "", "pattern": "", "trap": "", "more": "", "examples": [], "dist": [], "focus": ""}
                    self.grammar[int(nr)] = current_g
                elif current_g is not None and re.match(r"^(rule|pattern|trap|more):", line):
                    k, v = line.split(":", 1)
                    current_g[k] = (current_g[k] + " " + v.strip()).strip()
                elif current_g is not None and line.startswith("E "):
                    zh, de = [x.strip() for x in line[2:].split("|")]
                    current_g["examples"].append((zh, de))
                elif current_g is not None and line.startswith("X "):
                    focus, dist = [x.strip() for x in line[2:].split("|")]
                    current_g["focus"] = focus
                    current_g["dist"] = dist.split()
                else:
                    self.errors.append(f"line {no}: not understood: {line[:60]}")
            except (ValueError, IndexError):
                self.errors.append(f"line {no}: wrong format: {line[:60]}")


def unknown_tokens(tokens, known, names):
    return [hz for hz, _, _ in tokens
            if not (is_punct(hz) or hz in known or hz in names or NUMERAL.match(hz) or hz.isdigit())]
