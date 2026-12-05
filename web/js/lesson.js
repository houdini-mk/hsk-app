// Satzbau prüfen und Gesprochenes vergleichen.

const TIME_WORDS = new Set(['今天', '明天', '昨天', '现在', '早上', '上午', '中午', '下午', '晚上', '今年', '明年', '去年',
  '每天', '周末', '以前', '以后', '小时候', '后天', '前天']);

export const OrderCheck = {
  isCorrect(answer, solution) {
    if (answer.join('|') === solution.join('|')) return true;
    if (answer.join('') === solution.join('')) return true;
    if (solution.length >= 2 && answer.length === solution.length) {
      // „明天 我“ und „我 明天“ sind beide richtig
      const swapped = [solution[1], solution[0], ...solution.slice(2)];
      if ((TIME_WORDS.has(solution[0]) || TIME_WORDS.has(solution[1])) && answer.join('|') === swapped.join('|')) return true;
    }
    return false;
  },
};

const cjk = (s) => [...s].filter((c) => { const n = c.codePointAt(0); return n >= 0x3400 && n <= 0x9fff; });
function lcs(a, b) {
  if (!a.length || !b.length) return 0;
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return dp[a.length][b.length];
}
export const SpeechMatch = {
  GOOD: 0.75,
  /** Anteil des Zielsatzes, der erkannt wurde (nach Zeichen oder Lesung ohne Töne) */
  score(target, heard, reading) {
    const t = cjk(target), h = cjk(heard);
    if (!t.length) return 0;
    const byChar = lcs(t, h) / t.length;
    const rd = (c) => reading(c) || c;
    const byPy = lcs(t.map(rd), h.map(rd)) / t.length;
    return Math.max(byChar, byPy);
  },
};
