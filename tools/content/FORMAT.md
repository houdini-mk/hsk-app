# Writing course content (read this completely)

Learner: one adult, native German, **absolute beginner**, no linguistics background. All explanations and
translations are German, with real umlauts, using "du". Chinese is simplified, Mainland standard Mandarin.

## Quality rules (most important)
1. **Natural Chinese first.** Every sentence must be something a native speaker would really say or write.
   If the allowed words cannot form a natural sentence, use a very short natural one (even a two-word
   phrase or exchange) rather than a stiff or wrong one. Never invent usage to fit the vocabulary.
2. **Only taught words.** A sentence may use words taught up to its lesson (see the briefing), names,
   and numbers. At most one other word, and only if unavoidable.
3. The German translation is faithful and idiomatic. Show the meaning of the target word that the
   briefing lists (homographs: use exactly that sense and reading).
4. Content is friendly, everyday, varied; no stereotypes, no sensitive politics, no violence.
   Facts about China must be correct and uncontroversial.
5. Explanations for grammar: no technical terms without a plain-German explanation ("Satzteil", "wer/was
   macht" is fine; "Aspekt", "Komplement", "Prädikat" only if you explain them in everyday words).

## File format (UTF-8, one item per line)

```
N 王明{Wáng Míng} 安娜{Ānnà}
S 我 | 我 叫 安娜 。 | Ich heiße Anna.
G 1 | Fragen mit 吗
rule: Setze 吗 ans Satzende, um aus einer Aussage eine Ja/Nein-Frage zu machen. Die Reihenfolge bleibt gleich.
pattern: [WER] + [TUT/IST] + 吗？
trap: Im Deutschen rückt das Verb nach vorn („Bist du …?“). Im Chinesischen bewegt sich nichts.
more: Auf 吗-Fragen antwortet man oft, indem man das Verb wiederholt: 是 oder 不是.
E 你 是 学生 [吗] ？ | Bist du Student?
X 吗 | 呢 的 很
D Im Kurs
A: 你 好 ！ | Hallo!
B: 你 好 ！ 你 叫 什么 名字 ？ | Hallo! Wie heißt du?
Q Was möchte B wissen? | den Namen | das Alter | den Beruf
```

- `N`: every personal or place name that is not in the word list, with pinyin (several N lines allowed).
- `S <key> | Chinese | German`: exactly one per chapter word, with the key from the briefing
  (including `#id` if given). The sentence must contain the word as its own token.
- Separate Chinese **words** with spaces; punctuation as separate tokens (。 ， ？ ！ 、 ：).
  Use words as they appear in word lists (中国 人, 不 是, 一 个). Numbers may be written as one token (二十五).
- A reading that differs from the usual one: write it after the token: `长{zhǎng}`, `还{huán}`, `得{děi}`.
  Always do this when the token has a second reading (了{liǎo}, 行{háng}, 觉{jiào}, 乐{yuè}, 重{chóng} ...).
- `G <n> | title` followed by `rule:` (max 45 words, plain German, what to do), `pattern:` (building
  blocks in [BRACKETS] with Chinese particles written out), `trap:` (typical mistake of German speakers,
  one or two sentences), optional `more:` (max 90 words), then **5 `E` examples** with the focus word(s) in
  `[ ]` (at least 4 of them), ordered from very simple to richer, and one `X` line:
  `X <correct focus word> | three or four plausible but wrong words` (they must make the examples wrong).
- Dialogs: `D title`, then 5-10 lines `A:`/`B:`/`C:` `Chinese | German`, then 1-3 `Q` lines with the
  correct answer FIRST and two wrong answers. Questions and answers in German. A dialog uses at least
  3 words of the chapter. Longer texts of higher levels may be told as a monologue (`A:` lines only).

Sentence length: HSK 1-2 up to 8 words, HSK 3-4 up to 16, HSK 5-6 up to 24.

## Check your file
From tools/content run:  python check_chapter.py <level> <chapter> [...]
Fix every ERROR. Check the warnings (readings, untaught words) and fix them where they are real.
