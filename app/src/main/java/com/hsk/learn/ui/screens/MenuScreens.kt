package com.hsk.learn.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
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
import com.hsk.learn.logic.CharStrokes
import com.hsk.learn.tts.Speaker
import com.hsk.learn.ui.AppViewModel
import com.hsk.learn.ui.Screen
import com.hsk.learn.ui.theme.Marks

// ---------------- Startseite ----------------

@Composable
fun HomeScreen(vm: AppViewModel) {
    val s = vm.s
    var showSettings by remember { mutableStateOf(false) }
    AppScaffold(
        vm, title = s.appName,
        navigationIcon = { IconButton(onClick = { showSettings = true }) { Icon(Icons.Filled.Settings, contentDescription = s.settings) } },
    ) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(s.subtitle, color = MaterialTheme.colorScheme.onSurfaceVariant)
            CourseHomeCard(vm)
            CollectionCard(vm)
            Text(s.trainers, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 8.dp))
            GrammarTrainerCard(vm)
            AreaHeader(s.areaLanguage, "说", s.areaLanguageDesc)
            ModeCard(vm, Mode.WORDS, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer)
            ModeCard(vm, Mode.TONES, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer)
            Spacer(Modifier.height(4.dp))
            AreaHeader(s.areaScript, "写", s.areaScriptDesc)
            ModeCard(vm, Mode.CHARS, MaterialTheme.colorScheme.tertiaryContainer, MaterialTheme.colorScheme.onTertiaryContainer)
            ModeCard(vm, Mode.RADICALS, MaterialTheme.colorScheme.tertiaryContainer, MaterialTheme.colorScheme.onTertiaryContainer)
            ModeCard(vm, Mode.WRITE, MaterialTheme.colorScheme.tertiaryContainer, MaterialTheme.colorScheme.onTertiaryContainer)
            Spacer(Modifier.height(16.dp))
        }
    }
    if (showSettings) SettingsDialog(vm) { showSettings = false }
}

@Composable
private fun AreaHeader(title: String, glyph: String, desc: String) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
        Text(glyph, fontSize = 28.sp, color = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.width(10.dp))
        Column {
            Text(title, fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(desc, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun ModeCard(vm: AppViewModel, mode: Mode, bg: Color, fg: Color) {
    val s = vm.s
    val repo = vm.repo
    val total = repo?.itemsOf(mode)?.size ?: 0
    val passed = vm.learnedItems(mode).size
    Card(
        onClick = { vm.openMode(mode) },
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = bg, contentColor = fg),
    ) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(56.dp), contentAlignment = Alignment.Center) {
                Text(s.modeIcon(mode), fontSize = 38.sp, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(s.modeTitle(mode), fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
                Text(s.modeDesc(mode), fontSize = 13.sp, color = fg.copy(alpha = 0.75f))
                if (total > 0) {
                    Spacer(Modifier.height(6.dp))
                    LinearProgressIndicator(progress = { passed.toFloat() / total }, modifier = Modifier.fillMaxWidth().height(5.dp))
                    Text(s.learnedCount(passed, total), fontSize = 12.sp, color = fg.copy(alpha = 0.7f))
                }
            }
            Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null)
        }
    }
}

// ---------------- Stufen eines Modus ----------------

@Composable
fun StagesScreen(vm: AppViewModel, mode: Mode) {
    val repo = vm.repo ?: return
    val s = vm.s
    var showRules by remember { mutableStateOf(false) }
    AppScaffold(
        vm, title = s.modeTitle(mode),
        actions = { IconButton(onClick = { showRules = true }) { Icon(Icons.Filled.Info, contentDescription = s.rulesTitle) } },
    ) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            PracticeCard(vm, mode)
            Text(s.chooseStage, color = MaterialTheme.colorScheme.onSurfaceVariant)
            stagesOf(mode).forEach { st ->
                val n = repo.levelCount(mode, st)
                val passed = vm.passedCount(mode, st)
                val count = repo.stageItems(mode, st).size
                Card(
                    onClick = { vm.push(Screen.Levels(mode, st)) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(18.dp),
                ) {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(s.stageName(st), fontSize = 20.sp, fontWeight = FontWeight.Bold)
                            Text(s.itemsCount(mode, count) + " · " + s.levelsPassed(passed, n), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Spacer(Modifier.height(6.dp))
                            LinearProgressIndicator(progress = { if (n == 0) 0f else passed.toFloat() / n }, modifier = Modifier.fillMaxWidth().height(5.dp))
                        }
                        Spacer(Modifier.width(10.dp))
                        Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null)
                    }
                }
            }
            ExtraButtons(vm, mode)
            Spacer(Modifier.height(16.dp))
        }
    }
    if (showRules) InfoDialog(s.rulesTitle, s.rules(mode), s.ok, { showRules = false })
}

/** Marathon und Fehler eines Modus. */
@Composable
private fun ExtraButtons(vm: AppViewModel, mode: Mode) {
    val s = vm.s
    val errCount = vm.errorItems(mode).size
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth().padding(top = 6.dp)) {
        if (mode.hasMarathon) OutlinedButton(onClick = { vm.push(Screen.MarathonSetup(mode)) }, modifier = Modifier.weight(1f).height(52.dp)) {
            Icon(Icons.Filled.Timer, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(s.marathon)
        }
        OutlinedButton(onClick = { vm.push(Screen.Errors(mode)) }, modifier = Modifier.weight(1f).height(52.dp)) {
            Icon(Icons.Filled.ErrorOutline, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text("${s.errors} · $errCount")
        }
    }
}

// ---------------- Level einer Stufe ----------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LevelsScreen(vm: AppViewModel, mode: Mode, stage: String) {
    val repo = vm.repo ?: return
    val s = vm.s
    val n = repo.levelCount(mode, stage)
    var showRules by remember { mutableStateOf(false) }
    val single = stagesOf(mode).size == 1
    AppScaffold(
        vm, title = if (single) s.modeTitle(mode) else "${s.modeTitle(mode)} · ${s.stageName(stage)}",
        actions = { IconButton(onClick = { showRules = true }) { Icon(Icons.Filled.Info, contentDescription = s.rulesTitle) } },
    ) { p ->
        Column(Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp).verticalScroll(rememberScrollState())) {
            if (single) { PracticeCard(vm, mode); Spacer(Modifier.height(8.dp)) }
            Text(s.levelsPassed(vm.passedCount(mode, stage), n), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(12.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                for (l in 1..n) {
                    val passed = vm.isPassed(mode, stage, l)
                    val first = repo.levelItems(mode, stage, l).firstOrNull()?.hz.orEmpty()
                    Surface(
                        onClick = { vm.push(Screen.Preview(mode, stage, l)) },
                        shape = RoundedCornerShape(16.dp),
                        color = if (passed) Marks.passed(vm.dark) else MaterialTheme.colorScheme.surfaceVariant,
                        contentColor = if (passed) Color.White else MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.size(width = 72.dp, height = 72.dp),
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                            Text("$l", fontSize = 20.sp, fontWeight = FontWeight.Bold)
                            Text(first.take(3), fontSize = 13.sp, maxLines = 1)
                            val items = repo.levelItems(mode, stage, l)
                            val known = items.count { it.id in vm.learned.words || it.id in vm.learned.chars || it.id in vm.learned.radicals }
                            if (known > 0) Text("$known/${items.size}", fontSize = 10.sp)
                        }
                    }
                }
            }
            if (single) ExtraButtons(vm, mode)
            Spacer(Modifier.height(20.dp))
        }
    }
    if (showRules) InfoDialog(s.rulesTitle, s.rules(mode), s.ok, { showRules = false })
}

// ---------------- Vorschau eines Levels ----------------

@Composable
fun PreviewScreen(vm: AppViewModel, speaker: Speaker, mode: Mode, stage: String, level: Int) {
    val repo = vm.repo ?: return
    val s = vm.s
    val items = repo.levelItems(mode, stage, level)
    AppScaffold(
        vm, title = s.levelTitle(stage, level),
        bottomBar = {
            Button(
                onClick = { vm.startLevel(mode, stage, level) },
                modifier = Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp).height(56.dp),
                shape = RoundedCornerShape(16.dp),
            ) { Text(if (mode == Mode.WRITE) s.startWriting else s.startLevel, fontSize = 18.sp) }
        },
    ) { p ->
        Column(Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp).verticalScroll(rememberScrollState())) {
            Text(s.previewHint, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(8.dp))
            items.forEachIndexed { i, it ->
                if (i > 0) HorizontalDivider()
                ItemRow(vm, speaker, it)
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

/** Eine Zeile in Listen (Vorschau, Fehler, Ergebnis). */
@Composable
fun ItemRow(vm: AppViewModel, speaker: Speaker, item: Item) {
    val dark = vm.dark
    val onClick: () -> Unit = {
        when (item) {
            is Word -> { speaker.speak(item.hz) }
            is Hanzi -> vm.push(Screen.CharDetail(item.id))
            is Radical -> { vm.repo?.charByC?.get(item.r)?.let { vm.push(Screen.CharDetail(it.id)) } }
        }
    }
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(item.hz, fontSize = if (item.hz.length > 3) 24.sp else 30.sp, modifier = Modifier.widthIn(min = 64.dp))
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            when (item) {
                is Word -> {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        PinyinText(item.syl, item.py, dark, fontSize = 16.sp)
                        if (item.pos.isNotBlank()) {
                            Spacer(Modifier.width(8.dp))
                            Text(item.posText(vm.lang), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    Text(item.meaning(vm.lang), fontSize = 15.sp)
                    if (vm.showTrad && item.tr.isNotBlank()) Text("${vm.s.traditional}: ${item.tr}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                is Hanzi -> {
                    PinyinPlain(item.pinyin, dark, fontSize = 16.sp)
                    Text(item.meaning(vm.lang), fontSize = 15.sp)
                    Text(vm.s.strokesN(item.n), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                is Radical -> {
                    Text(item.meaning(vm.lang), fontSize = 16.sp, fontWeight = FontWeight.Medium)
                    if (item.name.isNotBlank()) Text(item.name, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    val examples = item.chars.take(8).mapNotNull { vm.repo?.charById?.get(it)?.c }.joinToString(" ")
                    Text(examples, fontSize = 18.sp, color = MaterialTheme.colorScheme.primary)
                }
            }
        }
        if (item is Word) SpeakButton(speaker, item.hz)
    }
}

// ---------------- Zeichen im Detail ----------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CharDetailScreen(vm: AppViewModel, speaker: Speaker, charId: Int) {
    val repo = vm.repo ?: return
    val c = repo.charById[charId] ?: return
    val s = vm.s
    val strokes by produceState<CharStrokes?>(null, c.c) { value = vm.strokes(c.c) }
    var animKey by remember(charId) { mutableIntStateOf(1) }
    LaunchedEffect(charId) { speaker.speak(c.c) }
    AppScaffold(vm, title = c.c, showThemeToggle = false) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(horizontal = 20.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    PinyinPlain(c.pinyin, vm.dark, fontSize = 26.sp, fontWeight = FontWeight.SemiBold)
                    Text(c.meaning(vm.lang), fontSize = 18.sp)
                    Text("HSK ${c.hsk} · " + s.strokesN(c.n), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                SpeakButton(speaker, c.c)
            }
            strokes?.let { st ->
                Box(Modifier.fillMaxWidth().padding(horizontal = 24.dp)) {
                    StrokeCanvas(
                        st, animateKey = animKey,
                        inkColor = MaterialTheme.colorScheme.onSurface,
                        outlineColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.12f),
                        gridColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.35f),
                        hintColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.5f),
                        wrongColor = Marks.wrongBorder(vm.dark),
                    )
                }
                OutlinedButton(onClick = { animKey++ }, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("${s.strokeOrder} · ${s.play}") }
            }
            // Bausteine
            val comps = c.components
            if (comps.isNotEmpty() || c.rad.isNotBlank()) {
                Text(s.components, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    (comps + listOfNotNull(c.rad.takeIf { it.isNotBlank() && it !in comps })).forEach { comp ->
                        val asChar = repo.charByC[comp]
                        val meaning = repo.radicalByR[comp]?.meaning(vm.lang) ?: asChar?.meaning(vm.lang) ?: ""
                        Surface(
                            onClick = { asChar?.let { vm.push(Screen.CharDetail(it.id)) } },
                            enabled = asChar != null && asChar.id != c.id,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        ) {
                            Row(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(comp, fontSize = 24.sp)
                                if (meaning.isNotBlank()) { Spacer(Modifier.width(8.dp)); Text(meaning.take(24), fontSize = 13.sp) }
                                if (comp == c.rad) { Spacer(Modifier.width(6.dp)); Text("· ${s.radical}", fontSize = 11.sp, color = MaterialTheme.colorScheme.primary) }
                            }
                        }
                    }
                }
            }
            if (c.ety.isNotBlank()) {
                Text(s.origin, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                Text(c.ety, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            val ex = repo.wordsWithChar(c.c)
            if (ex.isNotEmpty()) {
                Text(s.examples, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                ex.forEachIndexed { i, w -> if (i > 0) HorizontalDivider(); ItemRow(vm, speaker, w) }
            }
            Spacer(Modifier.height(20.dp))
        }
    }
}

/** Kreis mit Text, z. B. für kleine Kennzeichnungen. */
@Composable
fun Badge(text: String, bg: Color, fg: Color) {
    Surface(shape = CircleShape, color = bg, contentColor = fg) {
        Text(text, modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp), fontSize = 12.sp, textAlign = TextAlign.Center)
    }
}

// ---------------- Sammlung, Übungskarte, Grammatik-Trainer ----------------

/** Karte „Sammlung“ auf der Startseite. */
@Composable
fun CollectionCard(vm: AppViewModel) {
    val s = vm.s
    val l = vm.learned
    Card(
        onClick = { vm.push(Screen.Collection) },
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer, contentColor = MaterialTheme.colorScheme.onSecondaryContainer),
    ) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(56.dp), contentAlignment = Alignment.Center) { Text("集", fontSize = 38.sp, fontWeight = FontWeight.Bold) }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(s.collection, fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
                Text("${l.words.size} ${s.tabWords} · ${l.chars.size} ${s.tabChars} · ${l.radicals.size} ${s.tabComponents} · ${l.grammar.size} ${s.tabGrammar}", fontSize = 13.sp)
            }
            Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null)
        }
    }
}

/** Gemischte Grammatik-Runde aus dem im Kurs Gelernten. */
@Composable
fun GrammarTrainerCard(vm: AppViewModel) {
    val s = vm.s
    val n = vm.learned.grammar.size
    Card(
        onClick = { if (n > 0) vm.startGrammarMix() },
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer, contentColor = MaterialTheme.colorScheme.onPrimaryContainer),
    ) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(56.dp), contentAlignment = Alignment.Center) { Text("法", fontSize = 38.sp, fontWeight = FontWeight.Bold) }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(s.grammarTrainer, fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
                Text(if (n > 0) s.grammarMixDesc(n) else s.nothingLearned, fontSize = 13.sp)
            }
            Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null)
        }
    }
}

/** „Aus dem Kurs üben“: gemischte Runde mit allem, was freigeschaltet ist. */
@Composable
fun PracticeCard(vm: AppViewModel, mode: Mode) {
    val s = vm.s
    val n = vm.learnedItems(mode).size
    Card(
        onClick = { if (n > 0) vm.startPractice(mode) },
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer, contentColor = MaterialTheme.colorScheme.onPrimaryContainer),
    ) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("▶ " + s.practiceCourse, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                Text(if (n > 0) s.practiceCourseDesc(n) else s.nothingLearned, fontSize = 13.sp)
            }
            Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null)
        }
    }
}
