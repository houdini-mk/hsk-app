package com.hsk.learn.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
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
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hsk.learn.data.Hanzi
import com.hsk.learn.data.Item
import com.hsk.learn.data.Mode
import com.hsk.learn.data.Radical
import com.hsk.learn.data.Word
import com.hsk.learn.data.stagesOf
import com.hsk.learn.logic.QType
import com.hsk.learn.logic.Question
import com.hsk.learn.tts.Speaker
import com.hsk.learn.ui.AppViewModel
import com.hsk.learn.ui.QuizUi
import com.hsk.learn.ui.Screen
import com.hsk.learn.ui.theme.Marks

private fun canSpeak(item: Item) = item !is Radical

// ---------------- Frage ----------------

@Composable
fun QuizScreen(vm: AppViewModel, speaker: Speaker, title: String, onClose: () -> Unit) {
    val ui = vm.quiz ?: return
    val s = vm.s
    val q = ui.question
    val dark = vm.dark
    val wrongAnswered = ui.answered && ui.selected != q.correctIndex

    // Hörfragen und Ton-Fragen automatisch vorlesen
    LaunchedEffect(q) { if (q.type.autoSpeak && canSpeak(q.item)) speaker.speak(q.item.hz) }
    // Nach der Antwort das Wort vorlesen (verbindet Schrift, Klang und Bedeutung)
    LaunchedEffect(ui.answered) { if (ui.answered && !q.type.autoSpeak && canSpeak(q.item)) speaker.speak(q.item.hz) }

    AppScaffold(
        vm, title = title, showThemeToggle = false, onBack = onClose,
        actions = { ui.livesLeft?.let { Lives(it) } },
        bottomBar = {
            if (wrongAnswered) Button(
                onClick = { vm.next() },
                modifier = Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp).height(56.dp),
                shape = RoundedCornerShape(16.dp),
            ) { Text(s.next, fontSize = 18.sp) }
        },
    ) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(ui.header, color = MaterialTheme.colorScheme.onSurfaceVariant)
            LinearProgressIndicator(progress = { ui.progress }, modifier = Modifier.fillMaxWidth().height(6.dp))
            ui.note?.let { Text(it, fontSize = 13.sp, color = Marks.wrongBorder(dark)) }
            PromptCard(vm, speaker, ui)
            for (i in q.options.indices) OptionButton(vm, q, ui, i)
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun Lives(lives: Int) {
    Row(Modifier.padding(end = 12.dp)) {
        repeat(3) { i ->
            Icon(
                if (i < lives) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder, contentDescription = null,
                tint = if (i < lives) Color(0xFFE53935) else MaterialTheme.colorScheme.outline, modifier = Modifier.size(22.dp),
            )
        }
    }
}

@Composable
private fun PromptCard(vm: AppViewModel, speaker: Speaker, ui: QuizUi) {
    val s = vm.s
    val q = ui.question
    val item = q.item
    val dark = vm.dark
    val revealed = ui.answered
    Card(
        modifier = Modifier.fillMaxWidth().heightIn(min = 190.dp),
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
    ) {
        val on = MaterialTheme.colorScheme.onPrimaryContainer
        Column(Modifier.fillMaxWidth().padding(18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(s.prompt(q.type), fontSize = 13.sp, color = on.copy(alpha = 0.7f))
            Spacer(Modifier.height(8.dp))
            val showHz = when (q.type) {
                QType.HZ_TO_MEANING, QType.HZ_AUDIO_TO_PINYIN, QType.HZ_TO_PINYIN -> true
                else -> revealed
            }
            if (q.type == QType.MEANING_TO_HZ) {
                Text(item.meaning(vm.lang), fontSize = 24.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, color = on)
                if (item is Word && item.pos.isNotBlank()) Text(item.posText(vm.lang), fontSize = 14.sp, color = on.copy(alpha = 0.7f))
            }
            if (q.type.audioOnly && !revealed) {
                FilledIconButton(
                    onClick = { speaker.speak(item.hz) },
                    modifier = Modifier.size(88.dp),
                    shape = CircleShape,
                    colors = IconButtonDefaults.filledIconButtonColors(containerColor = MaterialTheme.colorScheme.primary),
                ) { Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = s.playAgainAudio, modifier = Modifier.size(44.dp)) }
                Spacer(Modifier.height(4.dp))
                Text(s.playAgainAudio, fontSize = 13.sp, color = on.copy(alpha = 0.7f))
            }
            if (showHz) {
                Text(item.hz, fontSize = if (item.hz.length > 3) 44.sp else 60.sp, color = on, textAlign = TextAlign.Center)
                // Pinyin: nie bei Ton-/Lesefragen vor der Antwort; sonst nach Einstellung
                val pinyinAllowed = (!q.type.pinyinOptions && item !is Radical) || revealed
                if (pinyinAllowed && (vm.showPinyin || revealed)) PinyinFor(item, dark, 20.sp)
                if (item is Word && item.pos.isNotBlank() && q.type == QType.HZ_TO_MEANING) Text(item.posText(vm.lang), fontSize = 14.sp, color = on.copy(alpha = 0.7f))
                if (revealed && q.type != QType.HZ_TO_MEANING && q.type != QType.MEANING_TO_HZ) Text(item.meaning(vm.lang), fontSize = 16.sp, color = on, textAlign = TextAlign.Center)
                if (revealed && vm.showTrad && item.trad.isNotBlank()) Text("${s.traditional}: ${item.trad}", fontSize = 14.sp, color = on.copy(alpha = 0.7f))
            }
            if (canSpeak(item) && (showHz || q.type.audioOnly) && !(q.type.audioOnly && !revealed)) SpeakButton(speaker, item.hz, tint = on)
        }
    }
}

@Composable
private fun PinyinFor(item: Item, dark: Boolean, size: androidx.compose.ui.unit.TextUnit) {
    when (item) {
        is Word -> PinyinText(item.syl, item.py, dark, fontSize = size)
        is Hanzi -> PinyinPlain(item.pinyin, dark, fontSize = size)
        is Radical -> if (item.name.isNotBlank()) Text(item.name, fontSize = size)
    }
}

@Composable
private fun OptionButton(vm: AppViewModel, q: Question, ui: QuizUi, i: Int) {
    val dark = vm.dark
    val isCorrect = i == q.correctIndex
    val isSelected = i == ui.selected
    val bg = when {
        !ui.answered -> MaterialTheme.colorScheme.surface
        isCorrect -> Marks.correctBg(dark)
        isSelected -> Marks.wrongBg(dark)
        else -> MaterialTheme.colorScheme.surface
    }
    val border = when {
        !ui.answered -> MaterialTheme.colorScheme.outlineVariant
        isCorrect -> Marks.correctBorder(dark)
        isSelected -> Marks.wrongBorder(dark)
        else -> MaterialTheme.colorScheme.outlineVariant
    }
    val opt = q.options[i]
    Surface(
        onClick = { vm.answer(i) },
        enabled = !ui.answered,
        modifier = Modifier.fillMaxWidth().heightIn(min = 60.dp),
        shape = RoundedCornerShape(16.dp),
        color = bg,
        border = BorderStroke(2.dp, border),
    ) {
        Row(Modifier.padding(horizontal = 18.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            when {
                q.type.hanziOptions -> {
                    Text(opt.text, fontSize = 30.sp, color = MaterialTheme.colorScheme.onSurface)
                    if (opt.sub.isNotBlank() && (vm.showPinyin || ui.answered)) {
                        Spacer(Modifier.width(14.dp))
                        Text(opt.sub, fontSize = 16.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                q.type.pinyinOptions -> Text(opt.text, fontSize = 22.sp, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.weight(1f))
                else -> Text(opt.text, fontSize = 18.sp, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.weight(1f))
            }
        }
    }
}

// ---------------- Ergebnis eines Levels ----------------

@Composable
fun LearnResultScreen(vm: AppViewModel, speaker: Speaker, r: Screen.LearnResult) {
    val s = vm.s
    val next = vm.repo?.nextLevel(r.mode, r.stage, r.level)
    AppScaffold(vm, title = s.levelTitle(r.stage, r.level), onBack = { vm.backToLevels(r.mode, r.stage) }) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(20.dp).verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(if (r.passed) "🎉" else "😕", fontSize = 64.sp)
            Text(if (r.passed) s.levelPassed else s.levelFailed, fontSize = 28.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
            Text(s.errorsCount(r.errors), color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (r.wrong.isNotEmpty()) Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    Text(s.wrongTitle, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(vertical = 6.dp))
                    r.wrong.forEachIndexed { i, it -> if (i > 0) HorizontalDivider(); ItemRow(vm, speaker, it) }
                }
            }
            if (r.passed && next != null) Button(onClick = { vm.openNextLevel(r.mode, r.stage, r.level) }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.nextLevel) }
            if (r.passed) OutlinedButton(onClick = { vm.startLevel(r.mode, r.stage, r.level) }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.playAgain) }
            else Button(onClick = { vm.startLevel(r.mode, r.stage, r.level) }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.tryAgain) }
            OutlinedButton(onClick = { vm.backToLevels(r.mode, r.stage) }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.toLevels) }
        }
    }
}

// ---------------- Marathon ----------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MarathonSetupScreen(vm: AppViewModel, mode: Mode) {
    val repo = vm.repo ?: return
    val s = vm.s
    val saved = vm.progress.marathon(mode, vm.hard)
    val selected = remember { mutableStateListOf<String>() }
    var confirmReset by remember { mutableStateOf(false) }
    val learnedIds = remember(vm.progress.lessonsDone) { vm.learnedItems(mode).map { it.id }.toSet() }
    var onlyLearned by remember { mutableStateOf(learnedIds.isNotEmpty()) }
    fun countOf(st: String) = repo.stageItems(mode, st).count { !onlyLearned || it.id in learnedIds }
    AppScaffold(vm, title = "${s.marathon} · ${s.modeTitle(mode)}") { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(20.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(s.marathonDesc(mode), color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (saved != null) {
                Card(
                    Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
                ) {
                    Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(s.savedMarathon, fontWeight = FontWeight.Bold, fontSize = 20.sp)
                        Text(s.stagesLabel(saved.stages.joinToString(", ") { s.stageName(it) }))
                        Text(s.marathonPos(saved.round, saved.pos, saved.order.size))
                        Button(onClick = { vm.continueMarathon(mode) }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.continueBtn) }
                        OutlinedButton(onClick = { confirmReset = true }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.resetProgress) }
                    }
                }
            } else {
                Text(s.chooseStages, fontWeight = FontWeight.SemiBold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    stagesOf(mode).forEach { st ->
                        val on = st in selected
                        FilterChip(
                            selected = on, onClick = { if (on) selected.remove(st) else selected.add(st) },
                            label = { Text("${s.stageName(st)} · ${countOf(st)}", fontSize = 16.sp) },
                        )
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(s.onlyLearned, Modifier.weight(1f))
                    androidx.compose.material3.Switch(checked = onlyLearned, onCheckedChange = { onlyLearned = it })
                }
                val total = selected.sumOf { countOf(it) }
                Text(s.inMarathon(total), color = MaterialTheme.colorScheme.onSurfaceVariant)
                Button(
                    onClick = { vm.startMarathon(mode, stagesOf(mode).filter { it in selected }, onlyLearned) },
                    enabled = total > 0,
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                ) { Text(s.start) }
            }
        }
    }
    if (confirmReset) AlertDialog(
        onDismissRequest = { confirmReset = false },
        title = { Text(s.resetTitle) },
        text = { Text(s.resetText) },
        confirmButton = { TextButton(onClick = { confirmReset = false; vm.resetMarathon(mode) }) { Text(s.resetConfirm) } },
        dismissButton = { TextButton(onClick = { confirmReset = false }) { Text(s.cancel) } },
    )
}

@Composable
fun MarathonResultScreen(vm: AppViewModel, r: Screen.MarathonResult) {
    val s = vm.s
    AppScaffold(vm, title = s.marathon, onBack = { vm.goHome() }) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Spacer(Modifier.height(24.dp))
            Text("🏁", fontSize = 64.sp)
            Text(s.marathonDone, fontSize = 28.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
            Text(s.itemsDone(r.total))
            Text(s.firstRoundErrors(r.firstRoundErrors))
            Text(s.reviewRounds(r.rounds - 1), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Button(onClick = { vm.openMarathonSetup(r.mode) }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.restart) }
            OutlinedButton(onClick = { vm.goHome() }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.home) }
        }
    }
}

// ---------------- Fehler ----------------

@Composable
fun ErrorsScreen(vm: AppViewModel, speaker: Speaker, mode: Mode) {
    val s = vm.s
    val items = vm.errorItems(mode)
    AppScaffold(
        vm, title = "${s.errors} · ${s.modeTitle(mode)} · ${items.size}",
        bottomBar = {
            if (items.isNotEmpty()) Button(
                onClick = { vm.startErrors(mode) },
                modifier = Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp).height(56.dp),
                shape = RoundedCornerShape(16.dp),
            ) { Text(s.start, fontSize = 18.sp) }
        },
    ) { p ->
        Column(Modifier.fillMaxSize().padding(p).padding(horizontal = 20.dp).verticalScroll(rememberScrollState())) {
            Text(s.errorsDesc, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (items.isEmpty()) {
                Spacer(Modifier.height(40.dp))
                Text("🎉", fontSize = 56.sp, modifier = Modifier.align(Alignment.CenterHorizontally))
                Text(s.noErrors, fontSize = 22.sp, fontWeight = FontWeight.Bold, modifier = Modifier.align(Alignment.CenterHorizontally))
            } else {
                Spacer(Modifier.height(8.dp))
                items.forEachIndexed { i, it -> if (i > 0) HorizontalDivider(); ItemRow(vm, speaker, it) }
                Spacer(Modifier.height(12.dp))
            }
        }
    }
}

@Composable
fun ErrorsResultScreen(vm: AppViewModel, r: Screen.ErrorsResult) {
    val s = vm.s
    AppScaffold(vm, title = s.errors, onBack = { vm.openErrorsHome(r.mode) }) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Spacer(Modifier.height(24.dp))
            Text(if (r.left == 0) "🎉" else "💪", fontSize = 64.sp)
            Text(if (r.left == 0) s.allFixed else s.roundDone, fontSize = 28.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
            Text(s.removedOf(r.removed, r.total))
            Text(s.left(r.left), color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (r.left > 0) Button(onClick = { vm.startErrors(r.mode) }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.anotherRound) }
            OutlinedButton(onClick = { vm.goHome() }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.home) }
        }
    }
}

// ---------------- Ergebnis einer Übungsrunde aus dem Kurs ----------------

@Composable
fun PracticeResultScreen(vm: AppViewModel, speaker: Speaker, r: Screen.PracticeResult) {
    val s = vm.s
    AppScaffold(vm, title = s.practiceCourse, onBack = { vm.goHome() }) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(20.dp).verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(if (r.errors < 3) "🎉" else "💪", fontSize = 64.sp)
            Text(s.roundDone, fontSize = 28.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
            Text(s.errorsCount(r.errors), color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (r.wrong.isNotEmpty()) Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    Text(s.wrongTitle, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(vertical = 6.dp))
                    r.wrong.forEachIndexed { i, it -> if (i > 0) HorizontalDivider(); ItemRow(vm, speaker, it) }
                }
            }
            Button(onClick = { vm.startPractice(r.mode) }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.playAgain) }
            OutlinedButton(onClick = { vm.goHome() }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.home) }
        }
    }
}
