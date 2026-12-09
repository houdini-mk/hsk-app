"""Übernimmt die Aufnahmen aus audio-cmn (CC BY-SA) und berechnet Tonhöhenverläufe.

Aufruf (venv mit miniaudio + numpy): python tools/build_audio.py <Pfad zu audio-cmn, mit 64k/ und 24k-abr/hsk/>

Ausgabe:
  app/src/main/assets/audio/s/<silbe><ton>.mp3   Einzelsilben, ü = v, neutral = 5 (je Silbe die sauberere Stimme)
  app/src/main/assets/audio/w/<hex-codepoints>.mp3  Wörter und Zeichen (Sprecherin Yue Tan)
  app/src/main/assets/audio/index.json           s, w: was vorhanden ist + Verläufe (Halbtöne, je 20 Punkte)
                                                 f: Silben mit der Sprecherin statt des Sprechers
                                                 g: Silbe -> Zeichen mit sauberer Aufnahme der Sprecherin
                                                 x: zu kurz oder abgehackt, nicht für Tonübungen
  tools/report/audio_report.txt                  Abdeckung und Auffälligkeiten
"""
import json
import shutil
import sys
import unicodedata
from pathlib import Path

import miniaudio
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "app" / "src" / "main" / "assets"
OUT = ASSETS / "audio"
REPORT = ROOT / "tools" / "report" / "audio_report.txt"
RATE = 16000

MARKS = {"̄": 1, "́": 2, "̌": 3, "̀": 4}


def syllable_key(syl):
    """'lǜ' -> 'lv4', 'ma' -> 'ma5'"""
    decomposed = unicodedata.normalize("NFD", syl.lower())
    tone = 5
    base = ""
    for ch in decomposed:
        if ch in MARKS:
            tone = MARKS[ch]
        else:
            base += ch
    base = unicodedata.normalize("NFC", base).replace("ü", "v")
    return base + str(tone)


def word_file(hz):
    return "-".join(f"{ord(c):x}" for c in hz)


def decode(path):
    """Samples oder None, wenn die Datei nicht lesbar ist."""
    try:
        # über den Speicher lesen: miniaudio öffnet unter Windows keine Dateinamen mit chinesischen Zeichen
        d = miniaudio.decode(Path(path).read_bytes(), output_format=miniaudio.SampleFormat.FLOAT32, nchannels=1, sample_rate=RATE)
    except miniaudio.DecodeError:
        return None
    return np.asarray(d.samples, dtype=np.float32)


def yin(x, rate=RATE, fmin=70.0, fmax=500.0, frame=640, hop=160, threshold=0.15, fallback=0.45):
    """YIN-Grundfrequenzschätzung; 0 = stimmlos. Entspricht web/js/core/pitch.js."""
    tau_min, tau_max = int(rate / fmax), int(rate / fmin)
    out = []
    peak = float(np.max(np.abs(x))) or 1.0
    for start in range(0, len(x) - frame - tau_max, hop):
        seg = x[start:start + frame + tau_max]
        w = seg[:frame]
        if np.sqrt(np.mean(w * w)) < 0.025 * peak:
            out.append(0.0)
            continue
        d = np.array([np.sum((w - seg[t:t + frame]) ** 2) for t in range(tau_max + 1)])
        cum = np.cumsum(d[1:])
        norm = np.ones_like(d)
        norm[1:] = d[1:] * np.arange(1, tau_max + 1) / np.where(cum == 0, 1, cum)
        tau = 0
        t = tau_min
        while t <= tau_max:
            if norm[t] < threshold:
                while t + 1 <= tau_max and norm[t + 1] < norm[t]:
                    t += 1
                tau = t
                break
            t += 1
        if not tau:
            # rasche Tonbewegungen und Knarrstimme: bestes Minimum nehmen, wenn es noch deutlich ist
            best = tau_min + int(np.argmin(norm[tau_min:tau_max + 1]))
            if norm[best] >= fallback:
                out.append(0.0)
                continue
            tau = best
        if 1 <= tau < tau_max:
            a, b, c = norm[tau - 1], norm[tau], norm[tau + 1]
            den = a - 2 * b + c
            tau = tau + (0.5 * (a - c) / den if den else 0)
        out.append(rate / tau)
    return np.array(out)


def contour(x, points=20):
    """Stimmhafter Teil als Halbtöne relativ zum Median, auf feste Punktzahl gebracht."""
    f0 = yin(x)
    f0[f0 < 0] = 0  # Interpolation am Rand kann unter null rutschen
    idx = np.nonzero(f0)[0]
    if len(idx) < 5:
        return None, None
    voiced = f0[idx[0]:idx[-1] + 1]
    positions = np.nonzero(voiced)[0]
    values = 12 * np.log2(voiced[positions])
    # Ausreißer (Oktavsprünge) glätten
    med = np.median(values)
    values = np.where(values - med > 9, values - 12, values)
    values = np.where(med - values > 9.5, values + 12, values)
    k = 5
    pad = np.pad(values, (k // 2, k // 2), mode="edge")
    values = np.array([np.median(pad[i:i + k]) for i in range(len(values))])
    xs = np.linspace(positions[0], positions[-1], points)
    res = np.interp(xs, positions, values)
    ref = float(np.median(values))
    return [round(float(v - ref), 1) for v in res], round(float(440 * 2 ** ((ref - 12 * np.log2(440)) / 12)), 1)


def classify(c):
    """Grobe Tonklasse aus dem Verlauf (nur zur Qualitätsprüfung)."""
    c = np.array(c)
    n = len(c)
    start, end, mid = c[: n // 5].mean(), c[-n // 5:].mean(), c[n // 3: 2 * n // 3].mean()
    low = c.min()
    if end - start > 2.0 and end - mid > 1.0:
        return 2 if mid - low < 3 or start - low < 2.5 else 3
    if start - end > 4.0 and mid >= end:
        return 4 if mid - end > 1.5 else 3
    if abs(end - start) <= 2.5 and c.max() - low <= 3.0:
        return 1
    if start - low > 2 and end - low > 1:
        return 3
    return 3 if mid < start and mid < end else 0


# Mindestdauer des hörbaren Teils (ms) und größte Abweichung vom typischen Verlauf (Halbtöne) je Ton
MIN_MS = {1: 300, 2: 330, 3: 480, 4: 250}
MAX_DEV = {1: 1.5, 2: 2.5, 3: 3.0, 4: 4.0}
# So viel Zeit (ms) braucht ein natürliches Ausklingen mindestens
MIN_RELEASE = 25


def shape(x):
    """Dauer des hörbaren Teils und des Ausklingens in ms."""
    n = RATE // 200
    k = len(x) // n
    db = 10 * np.log10((x[:k * n].reshape(k, n) ** 2).mean(1) + 1e-12)
    db = np.convolve(np.pad(db, 1, mode="edge"), [1 / 3] * 3, "valid")
    db -= db.max()
    loud, audible = np.nonzero(db > -12)[0], np.nonzero(db > -30)[0]
    return (audible[-1] - audible[0]) * 5, (audible[-1] - loud[-1]) * 5


def load(f):
    x = decode(f)
    return None if x is None else {"file": f, "curve": contour(x)[0], "shape": shape(x)}


def rate_takes(takes):
    """takes: [(Ton, Aufnahme)]; markiert saubere Aufnahmen mit ok."""
    for tone in range(1, 5):
        group = [r for t, r in takes if t == tone]
        curves = [r["curve"] for r in group if r["curve"]]
        typical = np.median(curves, axis=0)
        for r in group:
            dev = np.sqrt(np.mean((np.array(r["curve"]) - typical) ** 2)) if r["curve"] else 99
            r["ok"] = bool(r["shape"][0] >= MIN_MS[tone] and r["shape"][1] >= MIN_RELEASE and dev <= MAX_DEV[tone])


def choose(male, female):
    """Je Grundsilbe möglichst eine Stimme für alle vier Töne, sonst je Silbe die saubere Aufnahme."""
    out = {}
    for base in {k[:-1] for k in male}:
        keys = [base + t for t in "1234" if base + t in male]
        if all(male[k]["ok"] for k in keys):
            voice = dict.fromkeys(keys, "m")
        elif all(k in female for k in keys):
            voice = dict.fromkeys(keys, "f")
        else:
            voice = {k: "m" if male[k]["ok"] or k not in female else "f" for k in keys}
        out.update(voice)
    return out


def main(src):
    src = Path(src)
    words = json.loads((ASSETS / "words.json").read_text(encoding="utf-8"))
    chars = json.loads((ASSETS / "chars.json").read_text(encoding="utf-8"))
    syl_dir, hsk_dir, small_dir = src / "64k" / "syllabs", src / "64k" / "hsk", src / "24k-abr" / "hsk"
    shutil.rmtree(OUT, ignore_errors=True)
    (OUT / "s").mkdir(parents=True)
    (OUT / "w").mkdir(parents=True)

    broken = []
    male, neutral = {}, {}
    for f in sorted(syl_dir.glob("cmn-*.mp3")):
        key = f.stem[4:]
        if not key.isascii() or not key[-1].isdigit():
            continue
        take = load(f)
        if take is None:
            broken.append(f.name)
        else:
            (male if key[-1] in "1234" else neutral)[key] = take
    rate_takes([(int(k[-1]), r) for k, r in male.items()])

    # Sprecherin: Einzelzeichen mit eindeutiger Lesung
    candidates = []
    for c in chars:
        f = hsk_dir / f"cmn-{c['c']}.mp3"
        if len(c.get("py") or []) != 1 or not f.exists():
            continue
        key = syllable_key(c["py"][0])
        take = load(f) if key[-1] in "1234" else None
        if take:
            candidates.append((key, c["c"], take))
    rate_takes([(int(k[-1]), r) for k, _, r in candidates])
    female = {}
    for key, hz, take in candidates:
        if take["ok"] and (key not in female or take["shape"][0] > female[key][1]["shape"][0]):
            female[key] = (hz, take)

    syllables, by_female, unfit = {}, [], []
    voices = choose(male, female)
    for key in sorted(male):
        use_female = voices[key] == "f"
        take = female[key][1] if use_female else male[key]
        shutil.copy2(take["file"], OUT / "s" / f"{key}.mp3")
        syllables[key] = take["curve"]
        if use_female:
            by_female.append(key)
        if not take["ok"]:
            unfit.append(key)
    for key, take in neutral.items():
        shutil.copy2(take["file"], OUT / "s" / f"{key}.mp3")
        syllables[key] = take["curve"]

    # Einzelzeichen und Wörter bis HSK 4 (Tonübungen) in besserer Qualität, der Rest klein
    level = {}
    for w in words:
        level[w["hz"]] = min(w["hsk"], level.get(w["hz"], 9))
    wanted = set(level) | {c["c"] for c in chars}
    word_idx = {}
    for hz in sorted(wanted):
        name = f"cmn-{hz}.mp3"
        good = len(hz) == 1 or level[hz] <= 4
        f = next((d / name for d in ((hsk_dir, small_dir) if good else (small_dir, hsk_dir)) if (d / name).exists()), None)
        if not f:
            continue
        x = decode(f)
        if x is None:
            broken.append(f.name)
            continue
        shutil.copy2(f, OUT / "w" / f"{word_file(hz)}.mp3")
        word_idx[hz] = contour(x, points=max(20, 20 * len(hz)))[0]
        if len(hz) == 2 and level[hz] <= 4 and shape(x)[1] < MIN_RELEASE:
            unfit.append(hz)
    second = {k: hz for k, (hz, _) in female.items() if hz in word_idx}

    needed = {}
    for w in words:
        for s in w.get("syl", []):
            needed.setdefault(syllable_key(s), set()).add(w["hsk"])
    missing_syl = sorted(k for k in needed if k not in syllables)
    mismatches = {}
    totals = {}
    for key, c in syllables.items():
        tone = int(key[-1])
        if tone == 5 or c is None:
            continue
        totals[tone] = totals.get(tone, 0) + 1
        got = classify(c)
        if got != tone:
            mismatches.setdefault(tone, []).append((key, got))

    (OUT / "index.json").write_text(json.dumps({"s": syllables, "w": word_idx, "f": by_female, "g": second, "x": unfit}, ensure_ascii=False, allow_nan=False, separators=(",", ":")), encoding="utf-8")
    REPORT.parent.mkdir(exist_ok=True)
    lines = [f"Silbendateien: {len(syllables)}", f"Wort-/Zeichendateien: {len(word_idx)} von {len(wanted)}",
             f"Benötigte Silben ohne Datei: {len(missing_syl)}: {' '.join(missing_syl)}",
             f"Sprecherin statt Sprecher: {len(by_female)} Silben; nicht für Tonübungen: {len(unfit)}: {' '.join(unfit)}",
             f"Nicht lesbare Quelldateien: {' '.join(broken) or 'keine'}", "",
             "Grobe automatische Tonprüfung der Silben (Klassifikator ist nur ein Anhaltspunkt):"]
    for t in sorted(totals):
        bad = mismatches.get(t, [])
        lines.append(f"  Ton {t}: {totals[t] - len(bad)}/{totals[t]} passen zum erwarteten Verlauf")
        lines.append("    abweichend: " + " ".join(f"{k}->{g}" for k, g in bad[:60]))
    REPORT.write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines[:3]))
    print({t: f"{totals[t] - len(mismatches.get(t, []))}/{totals[t]}" for t in sorted(totals)})
    size = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print(f"audio/: {size / 1e6:.1f} MB")


if __name__ == "__main__":
    main(sys.argv[1])
