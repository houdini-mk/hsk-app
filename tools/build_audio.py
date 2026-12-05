"""Übernimmt die Aufnahmen aus audio-cmn (CC BY-SA) und berechnet Tonhöhenverläufe.

Aufruf (venv mit miniaudio + numpy): python tools/build_audio.py <Pfad zu audio-cmn>

Ausgabe:
  app/src/main/assets/audio/s/<silbe><ton>.mp3   Einzelsilben (Sprecher Chen Wang), ü = v, neutral = 5
  app/src/main/assets/audio/w/<hex-codepoints>.mp3  Wörter und Zeichen (Sprecherin Yue Tan)
  app/src/main/assets/audio/index.json           was vorhanden ist + Verläufe (Halbtöne, je 20 Punkte)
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


def main(src):
    src = Path(src)
    words = json.loads((ASSETS / "words.json").read_text(encoding="utf-8"))
    chars = json.loads((ASSETS / "chars.json").read_text(encoding="utf-8"))
    syl_dir, hsk_dir = src / "24k-abr" / "syllabs", src / "24k-abr" / "hsk"
    shutil.rmtree(OUT, ignore_errors=True)
    (OUT / "s").mkdir(parents=True)
    (OUT / "w").mkdir(parents=True)

    syllables = {}
    broken = []
    for f in sorted(syl_dir.glob("cmn-*.mp3")):
        key = f.stem[4:]
        if not key.isascii() or not key[-1].isdigit():
            continue
        x = decode(f)
        if x is None:
            broken.append(f.name)
            continue
        shutil.copy2(f, OUT / "s" / f"{key}.mp3")
        syllables[key] = contour(x)[0]

    wanted = {w["hz"] for w in words} | {c["c"] for c in chars}
    word_idx = {}
    for hz in sorted(wanted):
        f = hsk_dir / f"cmn-{hz}.mp3"
        if f.exists():
            x = decode(f)
            if x is None:
                broken.append(f.name)
                continue
            shutil.copy2(f, OUT / "w" / f"{word_file(hz)}.mp3")
            word_idx[hz] = contour(x, points=max(20, 20 * len(hz)))[0]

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

    (OUT / "index.json").write_text(json.dumps({"s": syllables, "w": word_idx}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    REPORT.parent.mkdir(exist_ok=True)
    lines = [f"Silbendateien: {len(syllables)}", f"Wort-/Zeichendateien: {len(word_idx)} von {len(wanted)}",
             f"Benötigte Silben ohne Datei: {len(missing_syl)}: {' '.join(missing_syl)}",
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
