# HSK Mandarin – Chinesisch von null bis HSK 6

Lern-App für Android und Web mit einer gemeinsamen Oberfläche. Das Lernkonzept samt Quellen und Annahmen
steht in [docs/KONZEPT.md](docs/KONZEPT.md).

**Grundlage:** der neue HSK-Prüfungslehrplan (CLEC, November 2025), Stufen 1–6: 5.400 Wörter.

## Aufbau

- **Heute lernen:** ein Knopf mit Tonhören, fälligen Wiederholungen und neuen Lektionen. Der Umfang richtet
  sich nach dem Tagesziel; bei Rückstand kommt nichts Neues dazu.
- **Lernweg:** Stufe 0 (Pinyin, Töne, Bausteine), dann 136 Kapitel mit Wörtern, Grammatik, Dialogen und
  Kapiteltest. Das nächste Kapitel öffnet sich nach bestandenem Test (oder per Test überspringen), dazu
  Probetests je HSK-Stufe.
- **Karteikasten und Wiederholung:** Planung mit FSRS-6.
- **Nachschlagen:** alle Erklärungen des Kurses nach Themen, dazu Gelerntes samt Dialogen und Beispielsätzen, mit Suche.
- **Töne & Aussprache:** Einstufung, Hörtraining je Tonpaar, Tonkurve beim Nachsprechen.
- **Sammlung, Fortschritt, Schreiben:** alles Gelernte antippbar (Wort → Silbe → Zeichen → Bausteine).
- **Freie Trainer:** die bisherigen Stufenlisten, Marathon und Fehlerlisten mit dem bisherigen Fortschritt.
- **Erinnerung (Android):** höchstens eine am Tag, nicht nach dem Lernen, nach sieben Tagen Pause Ruhe.

## Ordner

- `web/` – die Oberfläche (reines JavaScript). Android zeigt dieselben Dateien in einer WebView.
- `app/` – Android-Rahmen: Anmeldung/Abgleich, Sprachausgabe, Spracherkennung, Mikrofon, Erinnerungen.
- `app/src/main/assets/` – Lerndaten für beide: Wörter, Zeichen, Strichfolgen, `path/`, `audio/`.
- `tools/` – Erzeugung der Daten.

## Inhalte neu bauen

```
python tools/content/check_chapter.py all     # Kapiteldateien prüfen (im Ordner tools/content ausführen)
python tools/build_path.py                    # Lernweg -> app/src/main/assets/path/
python tools/build_audio.py <audio-cmn>       # Aufnahmen und Tonverläufe -> app/src/main/assets/audio/
python tools/build_hsk.py <datenordner> <projektordner>   # Grunddaten (Wörter, Zeichen, Striche)
```

Format der Kapiteldateien: `tools/content/FORMAT.md`.

## Bauen und ansehen

Jeder Push auf `main` startet GitHub Actions: Tests → APK → Release (`hsk-mandarin.apk`) und die
Web-Version auf GitHub Pages. Lokal: `gradle testDebugUnitTest assembleDebug` bzw.
`python tools/build_web.py` und `python -m http.server 8080 --directory site`.

## Fortschritt und Abgleich

Google-Anmeldung (Firebase Auth) und Firestore, Regeln in `firestore.rules`. Einstellungen bleiben je Gerät.

- `users/{uid}/data/progress` – bisheriger Fortschritt (Freie Trainer), Format unverändert.
- `users/{uid}/v2/meta` und `v2/cards0…cards7` – neuer Lernweg. Zusammenführung: erledigte Lektionen und
  Lerntage werden vereinigt, je Karte gilt die zuletzt gelernte Fassung.

Die Android-App liest den Fortschritt der früheren nativen Version (DataStore) nur und verändert ihn nicht.
Anwendungs-ID und Signatur sind unverändert, ein Update installiert also darüber.

## Quellen und Lizenzen

- Wortliste: HSK-Prüfungslehrplan 11/2025 (Rechte bei CLEC/CTI); Langzeichen und englische Bedeutungen:
  bezlant/hsk-3-vocabulary (CC BY-SA 4.0, basiert auf CC-CEDICT).
- Zeichendaten und Strichfolge: Make Me a Hanzi (LGPL) / hanzi-writer-data (Arphic Public License).
- Aufnahmen: hugolpz/audio-cmn (CC BY-SA).
- Wiederholungsplan: FSRS-6 (open-spaced-repetition, MIT).
- Beispielsätze, Dialoge, Erklärungen und deutsche Bedeutungen: von einer KI für diese App geschrieben und
  automatisch sowie durch eine zweite KI geprüft, nicht von Muttersprachlern.
