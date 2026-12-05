// FSRS-6 mit Standardgewichten, ohne Lernschritte und ohne Zufallsstreuung.
// Entspricht py-fsrs 6.3 (MIT, open-spaced-repetition) – geprüft mit tools/testdata/fsrs_vectors.json.
// Die Android-App rechnet identisch (logic/Fsrs.kt).

export const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835,
  0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
export const RETENTION = 0.9;
export const DAY = 86400000;
export const MAX_INTERVAL = 36500;
const DECAY = -W[20];
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;

export const Rating = { AGAIN: 1, HARD: 2, GOOD: 3, EASY: 4 };

const clampD = (d) => Math.min(10, Math.max(1, d));
const clampS = (s) => Math.max(0.001, s);

/** Python-Rundung (bei ,5 zur geraden Zahl) */
export function roundHalfEven(x) {
  const f = Math.floor(x), diff = x - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

const initialStability = (r) => clampS(W[r - 1]);
const initialDifficulty = (r, clamp = true) => { const d = W[4] - Math.exp(W[5] * (r - 1)) + 1; return clamp ? clampD(d) : d; };

export function intervalDays(s) {
  const raw = (s / FACTOR) * (Math.pow(RETENTION, 1 / DECAY) - 1);
  return Math.min(MAX_INTERVAL, Math.max(1, roundHalfEven(raw)));
}

/** Wahrscheinlichkeit, die Karte jetzt noch zu wissen (0 ohne Wiederholung) */
export function retrievability(card, now) {
  if (!card || !card.last) return 0;
  const days = Math.max(0, Math.floor((now - card.last) / DAY));
  return Math.pow(1 + FACTOR * days / card.s, DECAY);
}

function shortTermStability(s, r) {
  let inc = Math.exp(W[17] * (r - 3 + W[18])) * Math.pow(s, -W[19]);
  if (r >= 2) inc = Math.max(inc, 1);
  return clampS(s * inc);
}

function nextDifficulty(d, r) {
  const easy = initialDifficulty(Rating.EASY, false);
  const delta = -(W[6] * (r - 3));
  const damped = d + ((10 - d) * delta) / 9;
  return clampD(W[7] * easy + (1 - W[7]) * damped);
}

function nextStability(d, s, R, r) {
  if (r === Rating.AGAIN) {
    const long = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - R) * W[14]);
    const short = s / Math.exp(W[17] * W[18]);
    return clampS(Math.min(long, short));
  }
  const hard = r === Rating.HARD ? W[15] : 1;
  const easy = r === Rating.EASY ? W[16] : 1;
  return clampS(s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp((1 - R) * W[10]) - 1) * hard * easy));
}

/**
 * Bewertung eintragen. card: {s, d, last, due, reps, lapses} oder null (erste Begegnung).
 * Liefert eine neue Karte; die Eingabe bleibt unverändert.
 */
export function review(card, rating, now) {
  let s, d, lapses = card?.lapses || 0;
  if (!card || !card.last) {
    s = initialStability(rating);
    d = initialDifficulty(rating);
  } else {
    const days = Math.floor((now - card.last) / DAY);
    s = days < 1 ? shortTermStability(card.s, rating) : nextStability(card.d, card.s, retrievability(card, now), rating);
    d = nextDifficulty(card.d, rating);
    if (rating === Rating.AGAIN) lapses++;
  }
  return { s, d, last: now, due: now + intervalDays(s) * DAY, reps: (card?.reps || 0) + 1, lapses };
}

/** Lernzustand für die Anzeige */
export function stage(card) {
  if (!card || !card.last) return 'new';
  if (card.s < 7) return 'learning';
  if (card.s < 30) return 'solid';
  return 'secure';
}
