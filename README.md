# HSK Mandarin – Wortschatz und Schriftzeichen

Android-App zum Mandarin-Lernen, aufgebaut auf der Oxford-5000-App (gleiche Level-, Marathon- und Fehlerlogik).

**Grundlage:** der neue HSK-Prüfungslehrplan (CLEC, November 2025; Prüfungen ab Dezember 2026), Stufen 1–6:
5.400 Wörter, daraus 1.940 Schriftzeichen.

## Zwei Bereiche

**Sprache** – gesprochenes Chinesisch
- *Wortschatz*: Level à 20 Wörter, 25 Fragen (20 neu + 5 Wiederholung), ab 3 Fehlern nicht bestanden.
  Dunkler Modus: beide Richtungen und reine Hörfragen.
- *Aussprache & Töne*: Wort hören, richtige Pinyin-Schreibweise wählen; die falschen Antworten unterscheiden sich nur im Ton.

**Schriftzeichen**
- *Zeichen erkennen*: Bedeutung und Lesung; Ablenker sind ähnlich aussehende Zeichen.
- *Bausteine*: die häufigsten Radikale/Komponenten der HSK-Zeichen.
- *Schreiben*: Strichfolge mit dem Finger, jeder Strich wird geprüft (heller Modus nachzeichnen, dunkler Modus aus dem Gedächtnis).
- Zeichen-Detailseite mit Strichfolge-Animation, Zerlegung und Beispielwörtern.

Einstellungen: Deutsch/Englisch, Pinyin an/aus, Langzeichen an/aus. Sprachausgabe über Android-TTS (chinesische Stimme nötig).

## Daten neu bauen

```
python tools/build_hsk.py <datenordner> <projektordner>
```

Der Datenordner braucht diese Repos:
`uranbekanarbaev/hsk-3.0-vocabulary-dataset`, `bezlant/hsk-3-vocabulary`, `skishore/makemeahanzi`, `chanind/hanzi-writer-data`.
Deutsche Übersetzungen: `tools/de/*.tsv` (Wörter), `tools/de_chars/*.tsv` (Zeichen), `tools/radicals.tsv` (Bausteine).

## Bauen

Jeder Push auf `main` startet GitHub Actions: Tests → APK → Release (`hsk-mandarin.apk`).
Lokal: `gradle testDebugUnitTest assembleDebug`.

## Quellen und Lizenzen

- Wortliste: Abschrift des HSK-Lehrplans von hsk-tutor.com; Langzeichen und englische Bedeutungen: bezlant/hsk-3-vocabulary (CC BY-SA 4.0, basiert auf CC-CEDICT).
- Zeichendaten und Strichfolge: Make Me a Hanzi / hanzi-writer-data (Arphic Public License, LGPL).
- Deutsche Kurzbedeutungen: für diese App erstellt.
