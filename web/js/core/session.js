// Tagesplan: Töne → fällige Wiederholungen → Neues vom Lernweg, passend zum Zeitbudget.
// Lastregler: etwa 4 Abfragen je Minute; neue Wörter nur, solange die Wiederholung ins Budget passt.
// (Zahlen sind Entwurfsentscheidungen, siehe docs/KONZEPT.md.)
import { retrievability } from './fsrs.js';

export const MINUTE_CHOICES = [5, 10, 15, 20, 30, 45];
const NEW_WORDS = { 5: 2, 10: 3, 15: 4, 20: 5, 30: 7, 45: 10 };
const TONE_TRIALS = { 5: 8, 10: 12, 15: 16, 20: 20, 30: 28, 45: 40 };
export const REVIEWS_PER_MINUTE = 4;
const LESSON_MINUTES = { intro: 5, words: 5, grammar: 5, dialog: 4, test: 4 };

export const newWordsPerDay = (minutes) => NEW_WORDS[minutes] ?? Math.max(2, Math.round(minutes / 4));
export const capacity = (minutes) => minutes * REVIEWS_PER_MINUTE;

/**
 * @param st       Lernstand (pathStore.state)
 * @param path     Path
 * @param opts     {minutes, stage0Skipped, now, dueKeys, today:{reviews,words,seconds}}
 * @returns {tones, reviews:[keys], backlog, lessons:[lesson], newAllowed, minutes}
 */
export function planDay(st, path, opts) {
  const { minutes, stage0Skipped, now = Date.now(), dueKeys, today } = opts;
  const cap = capacity(minutes);
  // dringlichste zuerst: geringste Behaltenswahrscheinlichkeit
  const sorted = dueKeys.slice().sort((a, b) => retrievability(st.cards[a], now) - retrievability(st.cards[b], now));
  const roomForReviews = Math.max(0, cap - (today.reviews || 0));
  const reviews = sorted.slice(0, Math.min(sorted.length, Math.max(roomForReviews, Math.min(sorted.length, 10))));
  const backlog = dueKeys.length > cap;
  const newAllowed = backlog ? 0 : Math.max(0, newWordsPerDay(minutes) - (today.words || 0));

  // Zeitbudget: Töne und Wiederholungen zuerst, der Rest für Lektionen
  // schon heute beantwortete Tonfragen (z. B. vor einer Unterbrechung) nicht noch einmal
  const toneTrials = Math.max(0, (TONE_TRIALS[minutes] ?? 16) - (today.tones || 0));
  const used = (today.seconds || 0) / 60 + reviews.length / REVIEWS_PER_MINUTE / 1.2 + toneTrials * 6 / 60;
  let left = minutes - used;
  const lessons = [];
  let words = newAllowed;
  for (const lesson of path.upcoming(st, stage0Skipped, 10)) {
    const need = LESSON_MINUTES[lesson.type] ?? 5;
    if (backlog && lesson.type === 'words') break;
    if (lesson.type === 'words') {
      // eine Wort-Lektion wird begonnen, wenn mindestens die Hälfte ins Tagespensum passt
      if (words < Math.ceil(lesson.words.length / 2)) break;
      words -= lesson.words.length;
    }
    if (lessons.length && left < need * 0.6) break;
    lessons.push(lesson);
    left -= need;
    if (lesson.type === 'test') break;
  }
  return { tones: toneTrials, reviews, backlog, lessons, newAllowed, minutes };
}

/** Prognose aus dem echten Tempo der letzten 14 Tage (erst ab 14 Lerntagen), als Spanne in Monaten */
export function forecast(state, totalWords, learnedWords, now = Date.now()) {
  const days = Object.keys(state.days).sort();
  if (days.length < 14) return null;
  const since = now - 28 * 86400000;
  const recent = days.filter((d) => Date.parse(d) >= since);
  if (!recent.length) return null;
  const span = Math.max(14, Math.round((now - Date.parse(recent[0])) / 86400000));
  const perDay = recent.reduce((n, d) => n + (state.days[d].words || 0), 0) / span;
  if (perDay <= 0) return null;
  const months = (totalWords - learnedWords) / perDay / 30;
  return { low: Math.max(0, Math.round(months * 0.8)), high: Math.round(months * 1.4), perDay };
}
