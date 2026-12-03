package com.hsk.learn.ui

import com.hsk.learn.data.Lang
import com.hsk.learn.data.Mode
import com.hsk.learn.logic.QType

/** Oberflächentexte (Deutsch/Englisch). */
class S(val lang: Lang) {
    private val de = lang == Lang.DE
    private fun t(d: String, e: String) = if (de) d else e

    val appName = "HSK Mandarin"
    val subtitle = t("HSK-Wortschatz 2026 · Stufen 1–6", "HSK vocabulary 2026 · levels 1–6")

    // Bereiche
    val areaLanguage = t("Sprache", "Language")
    val areaLanguageDesc = t("Wörter verstehen, hören und aussprechen", "Understand, hear and pronounce words")
    val areaScript = t("Schriftzeichen", "Characters")
    val areaScriptDesc = t("Zeichen erkennen, zerlegen und schreiben", "Recognise, take apart and write characters")

    fun modeTitle(m: Mode) = when (m) {
        Mode.WORDS -> t("Wortschatz", "Vocabulary")
        Mode.TONES -> t("Aussprache & Töne", "Pronunciation & tones")
        Mode.CHARS -> t("Zeichen erkennen", "Recognise characters")
        Mode.RADICALS -> t("Bausteine", "Components")
        Mode.WRITE -> t("Schreiben", "Writing")
    }

    fun modeDesc(m: Mode) = when (m) {
        Mode.WORDS -> t("5.400 Wörter, HSK 1–6, in Leveln zu 20", "5,400 words, HSK 1–6, in levels of 20")
        Mode.TONES -> t("Hören und den richtigen Ton erkennen", "Listen and pick the right tones")
        Mode.CHARS -> t("1.940 Zeichen mit Bedeutung und Lesung", "1,940 characters with meaning and reading")
        Mode.RADICALS -> t("Radikale und häufige Bestandteile", "Radicals and common components")
        Mode.WRITE -> t("Strichfolge lernen und mit dem Finger schreiben", "Learn stroke order and write with your finger")
    }

    fun modeIcon(m: Mode) = when (m) {
        Mode.WORDS -> "词"
        Mode.TONES -> "声"
        Mode.CHARS -> "字"
        Mode.RADICALS -> "部"
        Mode.WRITE -> "写"
    }

    val marathon = t("Marathon", "Marathon")
    val marathonShort = t("Alle Einträge der gewählten Stufen am Stück", "All items of the chosen levels in one go")
    val errors = t("Fehler", "Mistakes")
    val errorsShort = t("Wiederhole, was du falsch hattest", "Repeat what you got wrong")

    // allgemein
    val back = t("Zurück", "Back")
    val next = t("Weiter", "Next")
    val cancel = t("Abbrechen", "Cancel")
    val start = t("Start", "Start")
    val home = t("Zum Start", "Home")
    val settings = t("Einstellungen", "Settings")
    val language = t("Sprache der App", "App language")
    val showPinyin = t("Pinyin anzeigen", "Show pinyin")
    val showPinyinDesc = t("Aus: Pinyin erst nach der Antwort – trainiert das Lesen der Zeichen.", "Off: pinyin only after answering – trains reading the characters.")
    val showTrad = t("Langzeichen anzeigen", "Show traditional characters")
    val showTradDesc = t("Zeigt die traditionelle Schreibweise (Taiwan, Hongkong) als Zusatzinfo.", "Shows the traditional form (Taiwan, Hong Kong) as extra info.")
    val darkModeLabel = t("Dunkles Design", "Dark theme")
    val about = t("Über die App & Quellen", "About & sources")
    val ok = "OK"
    val speak = t("Vorlesen", "Speak")
    val speed = t("Sprechtempo", "Speech rate")

    // Stufen & Level
    fun levelTitle(stage: String, level: Int) = if (stage == "R") t("Bausteine · Level $level", "Components · level $level") else "${stageName(stage)} · Level $level"
    fun stageName(stage: String) = if (stage == "R") t("Bausteine", "Components") else "HSK " + stage.filter { it.isDigit() }
    fun levelsPassed(p: Int, n: Int) = t("$p von $n Leveln bestanden", "$p of $n levels passed")
    fun itemsCount(m: Mode, n: Int) = when (m) {
        Mode.WORDS, Mode.TONES -> t("$n Wörter", "$n words")
        Mode.CHARS, Mode.WRITE -> t("$n Zeichen", "$n characters")
        Mode.RADICALS -> t("$n Bausteine", "$n components")
    }
    val chooseStage = t("Wähle eine Stufe", "Choose a level")
    val previewTitle = t("In diesem Level", "In this level")
    val previewHint = t("Tippe auf einen Eintrag, um ihn zu hören. Zeichen öffnen die Detailansicht.", "Tap an entry to hear it. Characters open the detail view.")
    val startLevel = t("Level starten", "Start level")
    val startWriting = t("Schreiben starten", "Start writing")

    // Quiz
    fun questionOf(i: Int, n: Int) = t("Frage $i von $n", "Question $i of $n")
    fun charOf(i: Int, n: Int) = t("Zeichen $i von $n", "Character $i of $n")
    fun reviewHeader(round: Int, i: Int, n: Int) = t("Wiederholung (Runde $round): $i von $n", "Review (round $round): $i of $n")
    fun errorsHeader(i: Int, n: Int, removed: Int) = t("$i von $n · entfernt: $removed", "$i of $n · removed: $removed")
    fun prompt(type: QType) = when (type) {
        QType.HZ_TO_MEANING -> t("Was bedeutet das?", "What does it mean?")
        QType.MEANING_TO_HZ -> t("Welche Zeichen passen?", "Which characters match?")
        QType.AUDIO_TO_MEANING -> t("Hör zu – was bedeutet das?", "Listen – what does it mean?")
        QType.HZ_AUDIO_TO_PINYIN -> t("Welche Töne hörst du?", "Which tones do you hear?")
        QType.AUDIO_TO_PINYIN -> t("Hör zu – wie schreibt man das in Pinyin?", "Listen – how is it written in pinyin?")
        QType.HZ_TO_PINYIN -> t("Wie liest man das Zeichen?", "How is this character read?")
    }
    val playAgainAudio = t("Nochmal hören", "Play again")
    val correctIs = t("Richtig wäre", "Correct answer")
    val levelFailedNote = t("Level nicht bestanden – spiel trotzdem zu Ende, danach siehst du alle Fehler.", "Level failed – play on to the end, then you'll see all mistakes.")
    val exitTitle = t("Level verlassen?", "Leave level?")
    val exitText = t("Der Fortschritt dieses Durchgangs geht verloren.", "Progress of this run will be lost.")
    val exitConfirm = t("Verlassen", "Leave")
    val stay = t("Bleiben", "Stay")

    // Ergebnis
    val levelPassed = t("Level bestanden!", "Level passed!")
    val levelFailed = t("Level nicht bestanden", "Level not passed")
    fun errorsCount(n: Int) = t("Fehler: $n", "Mistakes: $n")
    val wrongTitle = t("Falsch beantwortet:", "Answered wrongly:")
    val nextLevel = t("Nächstes Level", "Next level")
    val playAgain = t("Nochmal spielen", "Play again")
    val tryAgain = t("Nochmal versuchen", "Try again")
    val toLevels = t("Zur Levelliste", "To level list")

    // Marathon
    fun marathonDesc(m: Mode) = t(
        "Alle ${itemsWord(m)} der gewählten Stufen in zufälliger Reihenfolge. Falsch beantwortete kommen am Ende wieder, bis alles richtig ist. Der Fortschritt wird nach jeder Antwort gespeichert.",
        "All ${itemsWord(m)} of the chosen levels in random order. Wrong ones come back at the end until everything is right. Progress is saved after every answer.",
    )
    private fun itemsWord(m: Mode) = when (m) {
        Mode.WORDS, Mode.TONES -> t("Wörter", "words")
        else -> t("Zeichen", "characters")
    }
    val chooseStages = t("Stufen wählen:", "Choose levels:")
    fun inMarathon(n: Int) = t("Im Marathon: $n", "In marathon: $n")
    val savedMarathon = t("Gespeicherter Marathon", "Saved marathon")
    fun stagesLabel(x: String) = t("Stufen: $x", "Levels: $x")
    fun marathonPos(round: Int, pos: Int, n: Int) = if (round == 1) t("Fortschritt: $pos von $n", "Progress: $pos of $n") else t("Wiederholung, Runde $round: $pos von $n", "Review round $round: $pos of $n")
    val continueBtn = t("Weiter", "Continue")
    val resetProgress = t("Fortschritt zurücksetzen", "Reset progress")
    val resetTitle = t("Marathon zurücksetzen?", "Reset marathon?")
    val resetText = t("Die gespeicherte Position wird gelöscht.", "The saved position will be deleted.")
    val resetConfirm = t("Zurücksetzen", "Reset")
    val marathonDone = t("Marathon geschafft!", "Marathon complete!")
    fun itemsDone(n: Int) = t("Einträge: $n", "Items: $n")
    fun firstRoundErrors(n: Int) = t("Fehler in der ersten Runde: $n", "Mistakes in round one: $n")
    fun reviewRounds(n: Int) = t("Wiederholungsrunden: $n", "Review rounds: $n")
    val restart = t("Neuer Marathon", "New marathon")

    // Fehler
    val errorsDesc = t(
        "Hier landen automatisch alle Einträge, bei denen du dich geirrt hast. Eine richtige Antwort entfernt sie, eine falsche lässt sie stehen.",
        "Everything you got wrong lands here automatically. A correct answer removes it, a wrong one keeps it.",
    )
    val noErrors = t("Keine Fehler – super!", "No mistakes – great!")
    val allFixed = t("Alle Fehler behoben!", "All mistakes fixed!")
    val roundDone = t("Runde geschafft", "Round done")
    fun removedOf(r: Int, n: Int) = t("Entfernt: $r von $n", "Removed: $r of $n")
    fun left(n: Int) = t("Noch übrig: $n", "Still left: $n")
    val anotherRound = t("Noch eine Runde", "Another round")

    // Schwierigkeit (unabhängig vom Design)
    val hardShort = t("Schwer", "Hard")
    val hardLabel = t("Schwerer Modus", "Hard mode")
    val hardDesc = t("Schwerere Übungen mit eigenem Fortschritt (Trainer).", "Harder exercises with separate progress (trainers).")
    val darkIntroTitle = t("Schwerer Modus", "Hard mode")
    val darkIntro = t(
        "Der schwere Modus macht die Trainer anspruchsvoller und hat einen eigenen Fortschritt:\n\n" +
            "• Wortschatz: Fragen in beide Richtungen und reine Hörfragen.\n" +
            "• Töne: nur hören, ohne Schriftzeichen.\n" +
            "• Zeichen: zusätzlich Bedeutung → Zeichen und Lesung.\n" +
            "• Schreiben: aus dem Gedächtnis statt Nachzeichnen.\n\n" +
            "Du kannst jederzeit zurückwechseln – dein normaler Fortschritt bleibt erhalten. Das Design (hell/dunkel) stellst du in den Einstellungen ein.",
        "Hard mode makes the trainers more demanding and has separate progress:\n\n" +
            "• Vocabulary: questions in both directions plus listening-only questions.\n" +
            "• Tones: listening only, without characters.\n" +
            "• Characters: also meaning → character and reading.\n" +
            "• Writing: from memory instead of tracing.\n\n" +
            "You can switch back at any time – your normal progress is kept. The theme (light/dark) is set in the settings.",
    )

    // Regeln je Modus
    fun rules(m: Mode) = when (m) {
        Mode.WORDS -> t(
            "Die Wörter folgen dem neuen HSK-Lehrplan (gültig ab den Prüfungen 2026), Stufen 1–6. Jede Stufe ist in Level zu 20 Wörtern geteilt.\n\n" +
                "Ein Level hat 25 Fragen: 20 neue Wörter und 5 Wiederholungen. Jeder Fehler (bis zum 2.) bringt 5 weitere Wiederholungen, ab dem 3. Fehler ist das Level nicht bestanden.\n\n" +
                "Hier geht es um die Sprache: Bedeutung, Hören, Verstehen. Das genaue Lesen und Schreiben der Zeichen übst du im Bereich „Schriftzeichen“.",
            "Words follow the new HSK syllabus (valid from the 2026 exams), levels 1–6. Each level is split into units of 20 words.\n\n" +
                "A unit has 25 questions: 20 new words and 5 reviews. Each mistake (up to the 2nd) adds 5 more reviews; from the 3rd mistake the unit is failed.\n\n" +
                "This is about the language: meaning, listening, understanding. Reading and writing characters is trained in the “Characters” area.",
        )
        Mode.TONES -> t(
            "Mandarin hat vier Töne plus den neutralen Ton: ā (hoch, gleichbleibend), á (steigend), ǎ (fallend-steigend), à (fallend), a (neutral).\n\n" +
                "Du hörst ein Wort und wählst die richtige Schreibweise. Die falschen Antworten unterscheiden sich nur im Ton – genau darauf kommt es an.\n\n" +
                "Hinweis: Angegeben ist die Grundform. In fließender Sprache ändern sich manche Töne (z. B. 不 vor 4. Ton → bú, zwei 3. Töne → 2.+3.).",
            "Mandarin has four tones plus the neutral tone: ā (high level), á (rising), ǎ (dipping), à (falling), a (neutral).\n\n" +
                "You hear a word and choose the correct spelling. Wrong answers differ only in tone – that is exactly the point.\n\n" +
                "Note: the citation form is shown. In fluent speech some tones change (e.g. 不 before 4th tone → bú, two 3rd tones → 2nd + 3rd).",
        )
        Mode.CHARS -> t(
            "Die 1.940 Zeichen, aus denen die HSK-Wörter 1–6 bestehen, geordnet nach HSK-Stufe und Häufigkeit. Bausteine kommen möglichst vor den Zeichen, in denen sie stecken.\n\n" +
                "Die falschen Antworten sind oft ähnlich aussehende Zeichen – so lernst du, genau hinzusehen.",
            "The 1,940 characters that make up the HSK 1–6 words, ordered by HSK level and frequency. Components come before the characters that contain them where possible.\n\n" +
                "Wrong answers are often similar-looking characters – that teaches you to look closely.",
        )
        Mode.RADICALS -> t(
            "Die meisten Zeichen setzen sich aus wenigen Bausteinen zusammen, z. B. 好 = 女 (Frau) + 子 (Kind). Viele Bausteine geben einen Hinweis auf die Bedeutung (氵 = Wasser, 扌 = Hand, 口 = Mund).\n\n" +
                "Hier lernst du die häufigsten Bausteine in den HSK-Zeichen, sortiert nach Häufigkeit.",
            "Most characters are built from a few components, e.g. 好 = 女 (woman) + 子 (child). Many components hint at the meaning (氵 = water, 扌 = hand, 口 = mouth).\n\n" +
                "Here you learn the most common components in the HSK characters, sorted by frequency.",
        )
        Mode.WRITE -> t(
            "Schreibe jedes Zeichen Strich für Strich in der richtigen Reihenfolge. Ein Strich zählt, wenn Form, Richtung und Lage ungefähr stimmen.\n\n" +
                "Normal: Die Vorlage ist sichtbar, du zeichnest nach.\nSchwer: aus dem Gedächtnis – Animation und Vorlage zählen als Hilfe.\n\n" +
                "Nach 3 Fehlversuchen am selben Strich wird er dir gezeigt. Ein Zeichen mit 3 oder mehr Fehlstrichen (oder mit Hilfe) zählt als Fehler; ab 3 Fehlern ist das Level nicht bestanden.",
            "Write each character stroke by stroke in the right order. A stroke counts if shape, direction and position roughly match.\n\n" +
                "Normal: the outline is visible and you trace it.\nHard: from memory – animation and outline count as help.\n\n" +
                "After 3 failed attempts on a stroke it is shown to you. A character with 3 or more bad strokes (or with help) counts as a mistake; from 3 mistakes the level is failed.",
        )
    }
    val rulesTitle = t("So funktioniert's", "How it works")

    // Schreiben
    val animate = t("Animation", "Animate")
    val outline = t("Vorlage", "Outline")
    val restartChar = t("Neu", "Restart")
    val wellDone = t("Richtig geschrieben!", "Well written!")
    val withMistakes = t("Geschafft – mit Fehlern", "Done – with mistakes")
    fun strokeOf(i: Int, n: Int) = t("Strich $i von $n", "Stroke $i of $n")
    val writeHere = t("Schreibe hier mit dem Finger", "Write here with your finger")
    val strokes = t("Striche", "Strokes")
    fun strokesN(n: Int) = if (n == 1) t("1 Strich", "1 stroke") else t("$n Striche", "$n strokes")

    // Zeichendetail
    val components = t("Bausteine", "Components")
    val radical = t("Radikal", "Radical")
    val examples = t("Beispielwörter", "Example words")
    val origin = t("Herkunft (engl.)", "Origin")
    val traditional = t("Langzeichen", "Traditional")
    val strokeOrder = t("Strichfolge", "Stroke order")
    val play = t("Abspielen", "Play")

    // Sprachausgabe
    val ttsTitle = t("Keine chinesische Stimme", "No Chinese voice")
    val ttsNoEngine = t("Es wurde keine Sprachausgabe gefunden. Installiere „Sprachausgabe von Google“ aus dem Play Store und starte die App neu.", "No text-to-speech engine found. Install “Speech Services by Google” from the Play Store and restart the app.")
    val ttsNoChinese = t("Der Sprachausgabe fehlt eine chinesische Stimme. Tippe auf „Stimme installieren“ und lade Chinesisch (Mandarin, China) herunter. Alternativ in den Einstellungen: Bedienungshilfen → Sprachausgabe.", "The speech engine has no Chinese voice. Tap “Install voice” and download Chinese (Mandarin, China). Alternatively in settings: Accessibility → Text-to-speech.")
    val openPlay = t("Play Store öffnen", "Open Play Store")
    val installVoice = t("Stimme installieren", "Install voice")
    val ttsSettings = t("Einstellungen", "Settings")

    // Kurs
    val course = t("Kurs", "Course")
    val courseDesc = t("Lektionen mit Dialogen, Grammatik und Übungen", "Lessons with dialogues, grammar and exercises")
    val continueLearning = t("Weiter lernen", "Continue learning")
    val courseDone = t("Kurs abgeschlossen – super!", "Course completed – great!")
    fun lessonsDone(d: Int, n: Int) = t("$d von $n Lektionen", "$d of $n lessons")
    fun chapterLabel(c: String) = t("Kapitel ${c.drop(1).trimStart('0')}", "Chapter ${c.drop(1).trimStart('0')}")
    fun lessonLabel(i: Int) = t("Lektion $i", "Lesson $i")
    val review = t("Wiederholung", "Review")
    fun dueCount(n: Int) = if (n == 0) t("Nichts fällig", "Nothing due") else t("$n fällig", "$n due")
    val reviewDesc = t("Gelerntes in wachsenden Abständen wiederholen", "Repeat what you learned at growing intervals")
    val grammar = t("Grammatik", "Grammar")
    val grammarDesc = t("Satzmuster Schritt für Schritt (HSK 1–2)", "Sentence patterns step by step (HSK 1–2)")
    fun grammarDone(d: Int, n: Int) = t("$d von $n Einheiten", "$d of $n units")
    val practice = t("Üben", "Practise")
    val examplesTitle = t("Beispiele", "Examples")
    val pattern = t("Satzmuster", "Pattern")
    val inLesson = t("Eingeführt in", "Introduced in")
    val newWords = t("Neues Wort", "New word")
    val dialogTitle = t("Dialog", "Dialogue")
    val playAll = t("Alles abspielen", "Play all")
    val showTranslation = t("Übersetzung", "Translation")
    val tapWordHint = t("Tippe auf ein Wort für die Bedeutung.", "Tap a word to see its meaning.")
    val comprehension = t("Verständnisfrage", "Comprehension")
    val grammarTip = t("Grammatik-Tipp", "Grammar tip")
    val fillGap = t("Setze das passende Wort ein", "Fill in the gap")
    val buildSentence = t("Bilde den Satz", "Build the sentence")
    val listenChoose = t("Hör zu – was wird gesagt?", "Listen – what is being said?")
    val matchPairs = t("Ordne die Paare zu", "Match the pairs")
    val speakTitle = t("Sprich den Satz nach", "Say the sentence")
    val speakButton = t("Sprechen", "Speak")
    val skip = t("Überspringen", "Skip")
    val check = t("Prüfen", "Check")
    val correct = t("Richtig!", "Correct!")
    val wrong = t("Nicht ganz", "Not quite")
    val youSaid = t("Erkannt", "Recognised")
    val speakGood = t("Sehr gut ausgesprochen!", "Well pronounced!")
    val speakOk = t("Fast – versuch es noch einmal oder mach weiter.", "Almost – try again or continue.")
    val noSpeech = t("Keine Spracherkennung verfügbar. Installiere die Google-App bzw. aktiviere die Spracheingabe auf Chinesisch.", "No speech recognition available. Install the Google app or enable Chinese voice input.")
    val tryAgainSpeak = t("Nochmal", "Again")
    val lessonComplete = t("Lektion geschafft!", "Lesson complete!")
    val grammarComplete = t("Grammatik geübt!", "Grammar practised!")
    val reviewComplete = t("Wiederholung erledigt!", "Review done!")
    fun accuracy(p: Int) = t("$p % beim ersten Versuch richtig", "$p % right on the first try")
    fun learnedInfo(n: Int) = if (n == 1) t("1 Eintrag in deiner Wiederholung", "1 item in your review") else t("$n Einträge in deiner Wiederholung", "$n items in your review")
    val nextLesson2 = t("Nächste Lektion", "Next lesson")
    val toCourse = t("Zum Kurs", "To the course")
    val toGrammar = t("Zur Grammatik", "To grammar")
    val leaveLessonTitle = t("Lektion verlassen?", "Leave lesson?")
    val leaveLessonText = t("Dein Fortschritt in dieser Lektion geht verloren.", "Your progress in this lesson will be lost.")
    val coursePinyinNote = t("Pinyin richtet sich nach deiner Einstellung.", "Pinyin follows your setting.")
    val trainers = t("Trainer", "Trainers")
    // Sammlung, Übungsrunden, Zeichen im Kurs
    val newChar = t("Neues Zeichen", "New character")
    val newComponent = t("Neuer Baustein", "New component")
    val writeChar = t("Schreibe das Zeichen", "Write the character")
    val sameComponent = t("Gelernte Zeichen mit denselben Bausteinen", "Learned characters with the same components")
    val collection = t("Sammlung", "Collection")
    val collectionDesc = t("Alles, was du im Kurs gelernt hast", "Everything you learned in the course")
    val tabWords = t("Wörter", "Words")
    val tabChars = t("Zeichen", "Characters")
    val tabComponents = t("Bausteine", "Components")
    val tabGrammar = t("Grammatik", "Grammar")
    val search = t("Suchen …", "Search …")
    val allLevels = t("Alle", "All")
    val emptyCollection = t("Hier erscheint, was du im Kurs lernst.", "What you learn in the course appears here.")
    fun learnedCount(n: Int, total: Int) = t("$n von $total gelernt", "$n of $total learned")
    val practiceCourse = t("Aus dem Kurs üben", "Practise from the course")
    fun practiceCourseDesc(n: Int) = t("$n gelernte Einträge, gemischt", "$n learned items, mixed")
    val nothingLearned = t("Noch nichts gelernt – starte den Kurs.", "Nothing learned yet – start the course.")
    val onlyLearned = t("Nur im Kurs Gelerntes", "Only learned in the course")
    fun grammarMixDesc(n: Int) = t("$n geübte Einheiten, gemischt", "$n practised units, mixed")
    val grammarMix = t("Grammatik gemischt üben", "Mixed grammar practice")
    val grammarTrainer = t("Grammatik-Trainer", "Grammar trainer")


    // Konto und Abgleich mit der Web-App
    val account = t("Konto & Sync", "Account & sync")
    val signIn = t("Mit Google anmelden", "Sign in with Google")
    val signOut = t("Abmelden", "Sign out")
    val syncDesc = t("Melde dich an, damit dein Fortschritt zwischen Handy und PC abgeglichen wird.", "Sign in to sync your progress between phone and PC.")
    val syncNotSetUp = t("Der Abgleich ist in dieser Version nicht eingerichtet.", "Sync is not set up in this build.")
    fun syncSignedInAs(n: String) = t("Angemeldet als $n", "Signed in as $n")
    val syncBusy = t("Synchronisiere …", "Syncing …")
    val syncDone = t("Synchronisiert", "Synced")
    val syncError = t("Sync-Fehler", "Sync error")

    val aboutText = t(
        "Wortliste: neuer HSK-Prüfungslehrplan (CLEC, November 2025; Prüfungen ab Dezember 2026), Stufen 1–6, nach der Abschrift von hsk-tutor.com. Langzeichen und englische Bedeutungen: bezlant/hsk-3-vocabulary (CC BY-SA 4.0, auf Basis von CC-CEDICT).\n\n" +
            "Deutsche Übersetzungen: für diese App erstellt – Kurzbedeutungen zum Lernen, kein Wörterbuchersatz.\n\n" +
            "Zeichen, Zerlegung und Strichfolge: Make Me a Hanzi / hanzi-writer-data (Arphic Public License, LGPL). Strichfolge nach dem Standard der VR China.\n\n" +
            "Sprachausgabe: Android Text-to-Speech.",
        "Word list: new HSK exam syllabus (CLEC, November 2025; exams from December 2026), levels 1–6, as transcribed by hsk-tutor.com. Traditional forms and English meanings: bezlant/hsk-3-vocabulary (CC BY-SA 4.0, based on CC-CEDICT).\n\n" +
            "German translations: made for this app – short glosses for learning, not a dictionary.\n\n" +
            "Characters, decomposition and stroke order: Make Me a Hanzi / hanzi-writer-data (Arphic Public License, LGPL). Stroke order follows the PRC standard.\n\n" +
            "Speech: Android text-to-speech.",
    )
}

private val cache = HashMap<Lang, S>()
fun strings(lang: Lang): S = cache.getOrPut(lang) { S(lang) }
