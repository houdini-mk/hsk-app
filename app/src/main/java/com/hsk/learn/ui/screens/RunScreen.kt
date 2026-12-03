package com.hsk.learn.ui.screens

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hsk.learn.data.Word
import com.hsk.learn.logic.OrderCheck
import com.hsk.learn.logic.QType
import com.hsk.learn.logic.SpeechMatch
import com.hsk.learn.logic.Step
import com.hsk.learn.tts.Speaker
import com.hsk.learn.ui.AppViewModel
import com.hsk.learn.ui.CourseRunKind
import com.hsk.learn.ui.theme.Marks
import kotlinx.coroutines.delay

@Composable
fun RunScreen(vm: AppViewModel, speaker: Speaker, kind: CourseRunKind, id: String) {
    val r = vm.run ?: return
    @Suppress("UNUSED_VARIABLE") val tick = vm.runTick
    val s = vm.s
    val step = r.current ?: return
    var confirmLeave by remember { mutableStateOf(false) }
    androidx.activity.compose.BackHandler { confirmLeave = true }
    val title = when (kind) {
        CourseRunKind.LESSON -> vm.course?.lessonById?.get(id)?.title ?: s.course
        CourseRunKind.GRAMMAR -> s.grammar
        CourseRunKind.REVIEW -> if (id == "grammar") s.grammarTrainer else s.review
    }
    AppScaffold(
        vm, title = title, showThemeToggle = false,
        navigationIcon = { IconButton(onClick = { confirmLeave = true }) { Icon(Icons.Filled.Close, contentDescription = s.back) } },
    ) { p ->
        Column(Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp)) {
            LinearProgressIndicator(progress = { r.progress }, modifier = Modifier.fillMaxWidth().height(8.dp))
            Spacer(Modifier.height(10.dp))
            // Jeder Schritt bekommt eigenen Zustand (Schlüssel = Position in der Warteschlange)
            androidx.compose.runtime.key(r.index) {
                when (step) {
                    is Step.WordIntro -> WordIntroStep(vm, speaker, step.word)
                    is Step.Choice -> ChoiceStep(vm, speaker, step)
                    is Step.Match -> MatchStep(vm, step.words)
                    is Step.Dialog -> DialogStep(vm, speaker, step)
                    is Step.Comprehension -> OptionsStep(vm, s.comprehension, step.q, null, step.options, step.correct, null)
                    is Step.GrammarTip -> InfoStep(vm) { Text(s.grammarTip, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold); GrammarCard(vm, speaker, step.grammar, allExamples = false) }
                    is Step.Gap -> GapStep(vm, speaker, step)
                    is Step.Order -> OrderStep(vm, speaker, step)
                    is Step.Listen -> ListenStep(vm, speaker, step)
                    is Step.Speak -> SpeakStep(vm, speaker, step)
                    is Step.CharIntro -> CharIntroStep(vm, speaker, step.item)
                    is Step.CharWrite -> CharWriteStep(vm, speaker, step)
                }
            }
        }
    }
    if (confirmLeave) AlertDialog(
        onDismissRequest = { confirmLeave = false },
        title = { Text(s.leaveLessonTitle) },
        text = { Text(s.leaveLessonText) },
        confirmButton = { TextButton(onClick = { confirmLeave = false; speaker.stop(); vm.back() }) { Text(s.exitConfirm) } },
        dismissButton = { TextButton(onClick = { confirmLeave = false }) { Text(s.stay) } },
    )
}

// ---------------- gemeinsame Bausteine ----------------

/** Rahmen für einen Schritt: scrollbarer Inhalt + Knopfleiste unten. */
@Composable
private fun StepFrame(bottom: @Composable () -> Unit, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            content()
            Spacer(Modifier.height(8.dp))
        }
        Box(Modifier.fillMaxWidth().navigationBarsPadding().padding(vertical = 10.dp)) { bottom() }
    }
}

/** Rückmeldung nach einer Antwort und „Weiter“. */
@Composable
private fun FeedbackBar(vm: AppViewModel, correct: Boolean?, detail: String? = null, onNext: () -> Unit = { vm.runNext() }) {
    val s = vm.s
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (correct != null) Surface(
            shape = RoundedCornerShape(14.dp),
            color = if (correct) Marks.correctBg(vm.dark) else Marks.wrongBg(vm.dark),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(Modifier.padding(12.dp)) {
                Text(if (correct) s.correct else s.wrong, fontWeight = FontWeight.Bold, color = if (correct) Marks.correctBorder(vm.dark) else Marks.wrongBorder(vm.dark))
                if (detail != null) Text(detail, fontSize = 15.sp)
            }
        }
        Button(onClick = onNext, modifier = Modifier.fillMaxWidth().height(54.dp), shape = RoundedCornerShape(16.dp)) { Text(s.next, fontSize = 18.sp) }
    }
}

@Composable
private fun InfoStep(vm: AppViewModel, content: @Composable () -> Unit) {
    StepFrame(bottom = { FeedbackBar(vm, null) }) { content() }
}

@Composable
private fun AnswerButton(text: String, sub: String?, state: Int, enabled: Boolean, dark: Boolean, big: Boolean = false, onClick: () -> Unit) {
    // state: 0 neutral, 1 richtig, 2 falsch gewählt
    Surface(
        onClick = onClick, enabled = enabled,
        modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
        shape = RoundedCornerShape(16.dp),
        color = when (state) { 1 -> Marks.correctBg(dark); 2 -> Marks.wrongBg(dark); else -> MaterialTheme.colorScheme.surface },
        border = BorderStroke(2.dp, when (state) { 1 -> Marks.correctBorder(dark); 2 -> Marks.wrongBorder(dark); else -> MaterialTheme.colorScheme.outlineVariant }),
    ) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(text, fontSize = if (big) 28.sp else 17.sp, color = MaterialTheme.colorScheme.onSurface)
            if (!sub.isNullOrBlank()) { Spacer(Modifier.width(12.dp)); Text(sub, fontSize = 15.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        }
    }
}

@Composable
private fun StepTitle(text: String) = Text(text, fontSize = 15.sp, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)

// ---------------- Vokabeln ----------------

@Composable
private fun WordIntroStep(vm: AppViewModel, speaker: Speaker, w: Word) {
    LaunchedEffect(w.id) { speaker.speak(w.hz) }
    InfoStep(vm) {
        StepTitle(vm.s.newWords)
        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(24.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
            Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(w.hz, fontSize = 64.sp)
                PinyinText(w.syl, w.py, vm.dark, fontSize = 24.sp)
                Text(w.meaning(vm.lang), fontSize = 22.sp, textAlign = TextAlign.Center, fontWeight = FontWeight.Medium)
                if (w.pos.isNotBlank()) Text(w.posText(vm.lang), fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (vm.showTrad && w.tr.isNotBlank()) Text("${vm.s.traditional}: ${w.tr}", fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                SpeakButton(speaker, w.hz)
            }
        }
    }
}

@Composable
private fun ChoiceStep(vm: AppViewModel, speaker: Speaker, step: Step.Choice) {
    val q = step.question
    val item = q.item
    var selected by remember { mutableIntStateOf(-1) }
    LaunchedEffect(q) { if (q.type.autoSpeak) speaker.speak(item.hz) }
    LaunchedEffect(selected) {
        if (selected >= 0) {
            speaker.speak(item.hz)
            if (selected == q.correctIndex) { delay(900); vm.runNext() }
        }
    }
    StepFrame(bottom = { if (selected >= 0 && selected != q.correctIndex) FeedbackBar(vm, false, "${item.hz} · ${item.pinyin} · ${item.meaning(vm.lang)}") }) {
        StepTitle(vm.s.prompt(q.type))
        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(24.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
            Column(Modifier.fillMaxWidth().padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                when (q.type) {
                    QType.MEANING_TO_HZ -> Text(item.meaning(vm.lang), fontSize = 24.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
                    QType.AUDIO_TO_MEANING -> BigPlay(speaker, item.hz)
                    else -> {
                        Text(item.hz, fontSize = 56.sp)
                        if (vm.showPinyin || selected >= 0) Text(item.pinyin, fontSize = 20.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                if (selected >= 0 && q.type != QType.HZ_TO_MEANING) Text("${item.hz} · ${item.pinyin}", fontSize = 18.sp)
            }
        }
        q.options.forEachIndexed { i, o ->
            AnswerButton(
                o.text, if (q.type.hanziOptions && (vm.showPinyin || selected >= 0)) o.sub else null,
                state = when { selected < 0 -> 0; i == q.correctIndex -> 1; i == selected -> 2; else -> 0 },
                enabled = selected < 0, dark = vm.dark, big = q.type.hanziOptions,
            ) { selected = i; vm.runAnswer(i == q.correctIndex) }
        }
    }
}

@Composable
private fun BigPlay(speaker: Speaker, text: String) {
    FilledIconButton(
        onClick = { speaker.speak(text) }, modifier = Modifier.size(84.dp), shape = CircleShape,
        colors = IconButtonDefaults.filledIconButtonColors(containerColor = MaterialTheme.colorScheme.primary),
    ) { Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = null, modifier = Modifier.size(42.dp)) }
}

@Composable
private fun MatchStep(vm: AppViewModel, words: List<Word>) {
    val left = remember { words.shuffled() }
    val right = remember { words.shuffled() }
    val matched = remember { mutableStateListOf<Int>() }
    var selLeft by remember { mutableIntStateOf(-1) }
    var wrongFlash by remember { mutableIntStateOf(-1) }
    var errors by remember { mutableIntStateOf(0) }
    var reported by remember { mutableStateOf(false) }
    val done = matched.size == words.size
    LaunchedEffect(done) { if (done && !reported) { reported = true; vm.runAnswer(errors == 0) } }
    LaunchedEffect(wrongFlash) { if (wrongFlash >= 0) { delay(600); wrongFlash = -1 } }
    StepFrame(bottom = { if (done) FeedbackBar(vm, errors == 0) }) {
        StepTitle(vm.s.matchPairs)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                left.forEach { w ->
                    val m = w.id in matched
                    AnswerButton(w.hz, null, state = if (m) 1 else 0, enabled = !m, dark = vm.dark, big = true) { selLeft = w.id }
                    if (selLeft == w.id && !m) Surface(color = MaterialTheme.colorScheme.primary, modifier = Modifier.fillMaxWidth().height(3.dp)) {}
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                right.forEach { w ->
                    val m = w.id in matched
                    AnswerButton(w.meaning(vm.lang), null, state = when { m -> 1; wrongFlash == w.id -> 2; else -> 0 }, enabled = !m && selLeft >= 0, dark = vm.dark) {
                        if (selLeft == w.id) { matched += w.id; selLeft = -1 } else { errors++; wrongFlash = w.id }
                    }
                }
            }
        }
    }
}

// ---------------- Dialog ----------------

@Composable
private fun DialogStep(vm: AppViewModel, speaker: Speaker, step: Step.Dialog) {
    val s = vm.s
    var showDe by remember { mutableStateOf(false) }
    val l = step.lesson
    InfoStep(vm) {
        StepTitle(s.dialogTitle)
        if (l.tip.isNotBlank()) Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.secondaryContainer, modifier = Modifier.fillMaxWidth()) {
            Text("💡 " + l.tip, modifier = Modifier.padding(12.dp), fontSize = 14.sp, color = MaterialTheme.colorScheme.onSecondaryContainer)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { speaker.speakAll(l.dialog.map { it.sentence.text }) }) { Icon(Icons.AutoMirrored.Filled.VolumeUp, null); Spacer(Modifier.width(6.dp)); Text(s.playAll) }
            FilterChip(selected = showDe, onClick = { showDe = !showDe }, label = { Text(s.showTranslation) })
        }
        Text(s.tapWordHint, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        val speakers = l.dialog.map { it.speaker }.distinct()
        l.dialog.forEach { line ->
            val left = speakers.indexOf(line.speaker) % 2 == 0
            Row(Modifier.fillMaxWidth(), horizontalArrangement = if (left) Arrangement.Start else Arrangement.End) {
                Card(
                    modifier = Modifier.fillMaxWidth(0.92f),
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = if (left) MaterialTheme.colorScheme.surfaceVariant else MaterialTheme.colorScheme.tertiaryContainer),
                ) {
                    Row(Modifier.padding(start = 12.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            line.name?.let { Text(it.hz + if (vm.showPinyin) "  ${it.py}" else "", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary) }
                            SentenceView(vm, line.sentence, size = 22)
                            if (showDe) Text(line.sentence.de, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        SpeakButton(speaker, line.sentence.text)
                    }
                }
            }
        }
    }
}

// ---------------- Auswahl (Verständnis, Hören) ----------------

@Composable
private fun OptionsStep(vm: AppViewModel, title: String, question: String?, header: (@Composable () -> Unit)?, options: List<String>, correct: Int, onAnswered: (() -> Unit)?) {
    var selected by remember { mutableIntStateOf(-1) }
    StepFrame(bottom = { if (selected >= 0) FeedbackBar(vm, selected == correct, if (selected != correct) options[correct] else null) }) {
        StepTitle(title)
        header?.invoke()
        if (question != null) Text(question, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
        options.forEachIndexed { i, o ->
            AnswerButton(o, null, state = when { selected < 0 -> 0; i == correct -> 1; i == selected -> 2; else -> 0 }, enabled = selected < 0, dark = vm.dark) {
                selected = i
                vm.runAnswer(i == correct)
                onAnswered?.invoke()
            }
        }
    }
}

@Composable
private fun ListenStep(vm: AppViewModel, speaker: Speaker, step: Step.Listen) {
    var answered by remember { mutableStateOf(false) }
    LaunchedEffect(step) { speaker.speak(step.sentence.text) }
    OptionsStep(
        vm, vm.s.listenChoose, null,
        header = {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                BigPlay(speaker, step.sentence.text)
                if (answered) SentenceView(vm, step.sentence, showPinyin = true)
            }
        },
        options = step.options, correct = step.correct, onAnswered = { answered = true },
    )
}

// ---------------- Lückentext ----------------

@Composable
private fun GapStep(vm: AppViewModel, speaker: Speaker, step: Step.Gap) {
    var selected by remember { mutableIntStateOf(-1) }
    val ok = selected == step.correct
    LaunchedEffect(selected) { if (selected >= 0) speaker.speak(step.sentence.text) }
    StepFrame(bottom = { if (selected >= 0) FeedbackBar(vm, ok, if (!ok) step.sentence.text + "\n" + step.sentence.de else step.sentence.de) }) {
        StepTitle(vm.s.fillGap)
        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
            Column(Modifier.padding(16.dp)) {
                SentenceView(
                    vm, step.sentence, blank = step.sentence.focus,
                    blankText = if (selected >= 0) step.options[selected] else null,
                    blankColor = if (selected < 0) null else if (ok) Marks.correctBg(vm.dark) else Marks.wrongBg(vm.dark),
                    size = 26,
                )
                if (selected < 0) Text(step.sentence.de, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        step.options.forEachIndexed { i, o ->
            val py = vm.repo?.wordByHz?.get(o)?.pinyin
            AnswerButton(o, if (vm.showPinyin) py else null, state = when { selected < 0 -> 0; i == step.correct -> 1; i == selected -> 2; else -> 0 }, enabled = selected < 0, dark = vm.dark, big = true) {
                selected = i
                vm.runAnswer(i == step.correct)
            }
        }
    }
}

// ---------------- Satzbau ----------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun OrderStep(vm: AppViewModel, speaker: Speaker, step: Step.Order) {
    val solution = step.sentence.words.map { it.hz }
    val chosen = remember { mutableStateListOf<Int>() }   // Indizes in step.pieces
    var checked by remember { mutableStateOf<Boolean?>(null) }
    val pyOf = step.sentence.words.associate { it.hz to it.py }
    StepFrame(bottom = {
        if (checked == null) Button(
            onClick = {
                val ok = OrderCheck.isCorrect(chosen.map { step.pieces[it] }, solution)
                checked = ok
                vm.runAnswer(ok)
                speaker.speak(step.sentence.text)
            },
            enabled = chosen.size == step.pieces.size,
            modifier = Modifier.fillMaxWidth().height(54.dp), shape = RoundedCornerShape(16.dp),
        ) { Text(vm.s.check, fontSize = 18.sp) }
        else FeedbackBar(vm, checked, if (checked == false) step.sentence.text + "\n" + step.sentence.pinyin else step.sentence.pinyin)
    }) {
        StepTitle(vm.s.buildSentence)
        Text(step.sentence.de, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
        // Antwortzeile
        Surface(
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(2.dp, when (checked) { true -> Marks.correctBorder(vm.dark); false -> Marks.wrongBorder(vm.dark); null -> MaterialTheme.colorScheme.outlineVariant }),
            modifier = Modifier.fillMaxWidth().heightIn(min = 76.dp),
        ) {
            FlowRow(Modifier.padding(10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                chosen.toList().forEach { idx ->
                    WordChip(step.pieces[idx], if (vm.showPinyin) pyOf[step.pieces[idx]] else null, enabled = checked == null) { chosen.remove(idx) }
                }
            }
        }
        Spacer(Modifier.height(6.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            step.pieces.forEachIndexed { i, piece ->
                val used = i in chosen
                WordChip(piece, if (vm.showPinyin) pyOf[piece] else null, enabled = !used && checked == null, faded = used) { chosen += i }
            }
        }
    }
}

@Composable
private fun WordChip(text: String, py: String?, enabled: Boolean, faded: Boolean = false, onClick: () -> Unit) {
    Surface(
        onClick = onClick, enabled = enabled, shape = RoundedCornerShape(12.dp),
        color = if (faded) MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f) else MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.5.dp, if (faded) Color.Transparent else MaterialTheme.colorScheme.outline),
    ) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            if (py != null) Text(if (faded) " " else py, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(if (faded) "　" else text, fontSize = 22.sp)
        }
    }
}

// ---------------- Sprechen ----------------

@Composable
private fun SpeakStep(vm: AppViewModel, speaker: Speaker, step: Step.Speak) {
    val s = vm.s
    val ctx = LocalContext.current
    var heard by remember { mutableStateOf<String?>(null) }
    var score by remember { mutableStateOf(-1f) }
    var unavailable by remember { mutableStateOf(false) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        if (res.resultCode == Activity.RESULT_OK) {
            val list = res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS).orEmpty()
            val best = list.maxByOrNull { SpeechMatch.score(step.sentence.text, it) { c -> vm.repo?.plainReading(c) } }
            heard = best ?: ""
            score = if (best == null) 0f else SpeechMatch.score(step.sentence.text, best) { c -> vm.repo?.plainReading(c) }
        }
    }
    LaunchedEffect(step) { speaker.speak(step.sentence.text) }
    StepFrame(bottom = {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            if (score >= 0f) Surface(
                shape = RoundedCornerShape(14.dp),
                color = if (score >= SpeechMatch.GOOD) Marks.correctBg(vm.dark) else MaterialTheme.colorScheme.secondaryContainer,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(12.dp)) {
                    Text(if (score >= SpeechMatch.GOOD) s.speakGood else s.speakOk, fontWeight = FontWeight.Bold)
                    Text("${s.youSaid}: ${heard.orEmpty()}  (${(score * 100).toInt()} %)", fontSize = 14.sp)
                }
            }
            if (unavailable) Text(s.noSpeech, fontSize = 13.sp, color = Marks.wrongBorder(vm.dark))
            Button(onClick = { speaker.stop(); vm.runNext() }, modifier = Modifier.fillMaxWidth().height(54.dp), shape = RoundedCornerShape(16.dp)) {
                Text(if (score >= 0f) s.next else s.skip, fontSize = 18.sp)
            }
        }
    }) {
        StepTitle(s.speakTitle)
        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
            Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    SentenceView(vm, step.sentence, showPinyin = true, size = 26)
                    Text(step.sentence.de, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                SpeakButton(speaker, step.sentence.text)
            }
        }
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            FilledIconButton(
                onClick = {
                    speaker.stop()
                    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN")
                        .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
                        .putExtra(RecognizerIntent.EXTRA_PROMPT, step.sentence.text)
                    if (intent.resolveActivity(ctx.packageManager) == null) unavailable = true
                    else try { launcher.launch(intent) } catch (e: Exception) { unavailable = true }
                },
                modifier = Modifier.size(88.dp), shape = CircleShape,
                colors = IconButtonDefaults.filledIconButtonColors(containerColor = MaterialTheme.colorScheme.primary),
            ) { Icon(Icons.Filled.Mic, contentDescription = s.speakButton, modifier = Modifier.size(44.dp)) }
            Text(if (score >= 0f) s.tryAgainSpeak else s.speakButton, fontSize = 14.sp)
        }
    }
}

// ---------------- Zeichen und Bausteine im Kurs ----------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CharIntroStep(vm: AppViewModel, speaker: Speaker, item: com.hsk.learn.data.Item) {
    val s = vm.s
    val repo = vm.repo ?: return
    val hanzi = (item as? com.hsk.learn.data.Hanzi) ?: repo.charByC[item.hz]
    val strokes by androidx.compose.runtime.produceState<com.hsk.learn.logic.CharStrokes?>(null, hanzi?.c) { value = hanzi?.let { vm.strokes(it.c) } }
    LaunchedEffect(item.id) { speaker.speak(item.hz) }
    InfoStep(vm) {
        StepTitle(if (item is com.hsk.learn.data.Radical) s.newComponent else s.newChar)
        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(24.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
            Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(item.hz, fontSize = 64.sp)
                PinyinPlain(item.pinyin, vm.dark, fontSize = 24.sp)
                Text(item.meaning(vm.lang), fontSize = 22.sp, textAlign = TextAlign.Center, fontWeight = FontWeight.Medium)
                if (item is com.hsk.learn.data.Hanzi) Text(s.strokesN(item.n), fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                SpeakButton(speaker, item.hz)
            }
        }
        strokes?.let { st ->
            Box(Modifier.fillMaxWidth().padding(horizontal = 56.dp)) {
                StrokeCanvas(
                    st, showOutline = true, animateKey = 1,
                    inkColor = MaterialTheme.colorScheme.onSurface, outlineColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.13f),
                    gridColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.35f), hintColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.55f),
                    wrongColor = Marks.wrongBorder(vm.dark),
                )
            }
        }
        if (item is com.hsk.learn.data.Hanzi) {
            val comps = remember(item.id) { vm.radicalsOf(item) }
            if (comps.isNotEmpty()) {
                Text(s.components, fontWeight = FontWeight.SemiBold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    comps.forEach { c ->
                        Surface(shape = RoundedCornerShape(12.dp), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
                            Row(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(c.hz, fontSize = 24.sp); Spacer(Modifier.width(8.dp)); Text(c.meaning(vm.lang).take(24), fontSize = 13.sp)
                            }
                        }
                    }
                }
            }
            val family = remember(item.id) { vm.charFamily(item) }
            if (family.isNotEmpty()) {
                Text(s.sameComponent, fontWeight = FontWeight.SemiBold)
                Text(family.joinToString(" ") { it.c }, fontSize = 24.sp)
            }
            val ex = remember(item.id) { repo.wordsWithChar(item.c, 3) }
            if (ex.isNotEmpty()) {
                Text(s.examples, fontWeight = FontWeight.SemiBold)
                ex.forEach { w -> Text("${w.hz} · ${w.py} · ${w.meaning(vm.lang)}", fontSize = 14.sp) }
            }
        } else if (item is com.hsk.learn.data.Radical) {
            val exs = item.chars.take(8).mapNotNull { repo.charById[it]?.c }.joinToString(" ")
            if (exs.isNotBlank()) { Text(s.examples, fontWeight = FontWeight.SemiBold); Text(exs, fontSize = 24.sp, color = MaterialTheme.colorScheme.primary) }
        }
    }
}

/** Zeichen schreiben: nachzeichnen (schwerer Modus: aus dem Gedächtnis). Überspringbar. */
@Composable
private fun CharWriteStep(vm: AppViewModel, speaker: Speaker, step: Step.CharWrite) {
    val s = vm.s
    val c = step.char
    val w = remember { com.hsk.learn.logic.WriteSession(listOf(c), fromMemory = vm.hard) }
    var tick by remember { mutableIntStateOf(0) }
    var animKey by remember { mutableIntStateOf(0) }
    var flash by remember { mutableIntStateOf(0) }
    var outlineShown by remember { mutableStateOf(false) }
    var answered by remember { mutableStateOf(false) }
    val strokes by androidx.compose.runtime.produceState<com.hsk.learn.logic.CharStrokes?>(null, c.c) { value = vm.strokes(c.c) }
    @Suppress("UNUSED_VARIABLE") val t = tick
    LaunchedEffect(c.id) { speaker.speak(c.c) }
    StepFrame(bottom = {
        if (w.charFinished) FeedbackBar(vm, !w.currentWasWrong)
        else OutlinedButton(onClick = { vm.runNext() }, modifier = Modifier.fillMaxWidth().height(54.dp), shape = RoundedCornerShape(16.dp)) { Text(s.skip, fontSize = 18.sp) }
    }) {
        StepTitle(s.writeChar)
        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer)) {
            Row(Modifier.padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    PinyinPlain(c.pinyin, vm.dark, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
                    Text(c.meaning(vm.lang), fontSize = 17.sp)
                    strokes?.let { st -> Text(if (w.charFinished) s.strokesN(st.count) else s.strokeOf(minOf(w.stroke + 1, st.count), st.count), fontSize = 13.sp, color = MaterialTheme.colorScheme.onTertiaryContainer.copy(alpha = 0.7f)) }
                }
                if (w.charFinished) Text(c.c, fontSize = 44.sp, modifier = Modifier.padding(horizontal = 8.dp))
                SpeakButton(speaker, c.c)
            }
        }
        strokes?.let { st ->
            Box(Modifier.fillMaxWidth().padding(horizontal = 24.dp)) {
                StrokeCanvas(
                    st,
                    doneStrokes = if (w.charFinished) st.count else w.stroke,
                    showOutline = !w.fromMemory || outlineShown || w.charFinished,
                    hintStroke = if (!w.charFinished && w.showStrokeHint) w.stroke else null,
                    animateKey = animKey, flashWrong = flash,
                    inkColor = MaterialTheme.colorScheme.onSurface, outlineColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.13f),
                    gridColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.35f), hintColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.55f),
                    wrongColor = Marks.wrongBorder(vm.dark),
                    onStroke = if (w.charFinished) null else { pts ->
                        val res = w.onStroke(pts, st)
                        if (res == com.hsk.learn.logic.StrokeResult.WRONG) flash++
                        if (res == com.hsk.learn.logic.StrokeResult.CHAR_DONE && !answered) { answered = true; vm.runAnswer(!w.currentWasWrong); speaker.speak(c.c) }
                        tick++
                    },
                )
            }
        }
        if (w.charFinished) {
            val ok = !w.currentWasWrong
            Text(if (ok) s.wellDone else s.withMistakes, fontSize = 20.sp, fontWeight = FontWeight.Bold,
                color = if (ok) Marks.correctBorder(vm.dark) else Marks.wrongBorder(vm.dark), modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(onClick = { w.useHint(); animKey++; tick++ }, modifier = Modifier.weight(1f)) { Text(s.animate, fontSize = 13.sp) }
                if (w.fromMemory) OutlinedButton(onClick = { w.useHint(); outlineShown = !outlineShown; tick++ }, modifier = Modifier.weight(1f)) { Text(s.outline, fontSize = 13.sp) }
                OutlinedButton(onClick = { w.restartChar(); tick++ }, enabled = w.stroke > 0, modifier = Modifier.weight(1f)) { Text(s.restartChar, fontSize = 13.sp) }
            }
        }
    }
}
