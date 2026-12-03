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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.School
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hsk.learn.data.Grammar
import com.hsk.learn.tts.Speaker
import com.hsk.learn.ui.AppViewModel
import com.hsk.learn.ui.CourseRunKind
import com.hsk.learn.ui.Screen
import com.hsk.learn.ui.theme.Marks

// ---------------- Startseiten-Karte ----------------

/** Große Karte oben auf der Startseite: weiterlernen, Wiederholung, Grammatik. */
@Composable
fun CourseHomeCard(vm: AppViewModel) {
    val c = vm.course ?: return
    val s = vm.s
    val next = vm.nextLesson()
    val done = vm.progress.lessonsDone.size
    val due = vm.dueKeys().size
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary),
    ) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.School, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text(s.course, fontSize = 20.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text(s.lessonsDone(done, c.lessons.size), fontSize = 13.sp)
            }
            LinearProgressIndicator(
                progress = { done.toFloat() / c.lessons.size }, modifier = Modifier.fillMaxWidth().height(6.dp),
                color = MaterialTheme.colorScheme.onPrimary, trackColor = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.25f),
            )
            if (next != null) {
                val ch = c.chapterById[next.chapterId]
                Text("${s.chapterLabel(next.chapterId)} · ${ch?.title.orEmpty()}", fontSize = 13.sp)
                Text("${s.lessonLabel(next.index)}: ${next.title}", fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                Button(
                    onClick = { vm.startLesson(next.id) },
                    colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.onPrimary, contentColor = MaterialTheme.colorScheme.primary),
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                ) { Icon(Icons.Filled.PlayArrow, null); Spacer(Modifier.width(6.dp)); Text(s.continueLearning, fontSize = 17.sp) }
            } else Text(s.courseDone, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SmallTile(s.review, s.dueCount(due), Icons.Filled.Refresh, Modifier.weight(1f), highlight = due > 0) { if (due > 0) vm.startReview() }
                SmallTile(s.grammar, s.grammarDone(vm.progress.grammarDone.size, c.grammar.size), Icons.Filled.CheckCircle, Modifier.weight(1f)) { vm.push(Screen.GrammarList) }
            }
            OutlinedButton(
                onClick = { vm.push(Screen.Course) }, modifier = Modifier.fillMaxWidth(),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.6f)),
            ) { Text(s.course + " · " + s.lessonsDone(done, c.lessons.size), color = MaterialTheme.colorScheme.onPrimary) }
        }
    }
}

@Composable
private fun SmallTile(title: String, sub: String, icon: androidx.compose.ui.graphics.vector.ImageVector, modifier: Modifier, highlight: Boolean = false, onClick: () -> Unit) {
    Surface(
        onClick = onClick, modifier = modifier, shape = RoundedCornerShape(16.dp),
        color = if (highlight) MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.15f),
        contentColor = if (highlight) MaterialTheme.colorScheme.onSecondaryContainer else MaterialTheme.colorScheme.onPrimary,
    ) {
        Column(Modifier.padding(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(icon, null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(6.dp))
                Text(title, fontWeight = FontWeight.SemiBold)
            }
            Text(sub, fontSize = 12.sp)
        }
    }
}

// ---------------- Kursübersicht ----------------

@Composable
fun CourseScreen(vm: AppViewModel) {
    val c = vm.course ?: return
    val s = vm.s
    val done = vm.progress.lessonsDone
    val next = vm.nextLesson()
    var openChapter by rememberSaveable { mutableStateOf(next?.chapterId ?: c.chapters.first().id) }
    AppScaffold(vm, title = s.course) { p ->
        Column(Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(s.courseDesc, color = MaterialTheme.colorScheme.onSurfaceVariant)
            var lastHsk = 0
            c.chapters.forEach { ch ->
                if (ch.hsk != lastHsk) {
                    lastHsk = ch.hsk
                    Text("HSK ${ch.hsk}", fontSize = 22.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
                }
                val chDone = ch.lessons.count { it.id in done }
                val open = openChapter == ch.id
                Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                    Column {
                        Row(Modifier.fillMaxWidth().clickable { openChapter = if (open) "" else ch.id }.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(44.dp), contentAlignment = Alignment.Center) {
                                Surface(shape = CircleShape, color = if (chDone == ch.lessons.size) Marks.passed(vm.dark) else MaterialTheme.colorScheme.primaryContainer, modifier = Modifier.size(44.dp)) {}
                                Text(ch.id.drop(1).trimStart('0'), fontWeight = FontWeight.Bold, color = if (chDone == ch.lessons.size) Color.White else MaterialTheme.colorScheme.onPrimaryContainer)
                            }
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(ch.title, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                                Text(ch.desc, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("$chDone / ${ch.lessons.size}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        if (open) ch.lessons.forEach { l ->
                            HorizontalDivider()
                            val isDone = l.id in done
                            val isNext = next?.id == l.id
                            Row(
                                Modifier.fillMaxWidth().clickable { vm.startLesson(l.id) }.padding(horizontal = 16.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(
                                    if (isDone) Icons.Filled.CheckCircle else Icons.Filled.PlayArrow, null,
                                    tint = when { isDone -> Marks.passed(vm.dark); isNext -> MaterialTheme.colorScheme.primary; else -> MaterialTheme.colorScheme.outline },
                                )
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text("${s.lessonLabel(l.index)}: ${l.title}", fontWeight = if (isNext) FontWeight.Bold else FontWeight.Normal)
                                    val ws = l.wordIds.take(6).mapNotNull { vm.repo?.wordById?.get(it)?.hz }.joinToString(" ")
                                    Text(ws, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Icon(Icons.AutoMirrored.Filled.ArrowForward, null, modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

// ---------------- Grammatik-Trainer ----------------

@Composable
fun GrammarListScreen(vm: AppViewModel) {
    val c = vm.course ?: return
    val s = vm.s
    val done = vm.progress.grammarDone
    AppScaffold(vm, title = s.grammar) { p ->
        Column(Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp).verticalScroll(rememberScrollState())) {
            Text(s.grammarDesc, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (vm.learned.grammar.isNotEmpty()) Button(onClick = { vm.startGrammarMix() }, Modifier.fillMaxWidth().padding(top = 8.dp)) { Text("▶ ${s.grammarMix} · ${s.grammarMixDesc(vm.learned.grammar.size)}") }
            listOf(1, 2).forEach { hsk ->
                val list = c.grammar.filter { it.hsk == hsk }
                Text("HSK $hsk · " + s.grammarDone(list.count { it.id in done }, list.size), fontSize = 20.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 14.dp, bottom = 6.dp))
                list.forEachIndexed { i, g ->
                    if (i > 0) HorizontalDivider()
                    Row(Modifier.fillMaxWidth().clickable { vm.push(Screen.GrammarDetail(g.id)) }.padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Surface(shape = CircleShape, color = if (g.id in done) Marks.passed(vm.dark) else MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.size(34.dp)) {
                            Box(contentAlignment = Alignment.Center) {
                                Text("${i + 1}", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = if (g.id in done) Color.White else MaterialTheme.colorScheme.onSurface)
                            }
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(g.title, fontWeight = FontWeight.Medium)
                            Text(g.pattern, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
            Spacer(Modifier.height(20.dp))
        }
    }
}

@Composable
fun GrammarDetailScreen(vm: AppViewModel, speaker: Speaker, id: String) {
    val g = vm.course?.grammarById?.get(id) ?: return
    val s = vm.s
    val lesson = vm.course?.lessonForGrammar(id)
    AppScaffold(
        vm, title = s.grammar,
        bottomBar = {
            Button(
                onClick = { vm.startGrammar(id) },
                modifier = Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp).height(56.dp),
                shape = RoundedCornerShape(16.dp),
            ) { Text(s.practice, fontSize = 18.sp) }
        },
    ) { p ->
        Column(Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp).verticalScroll(rememberScrollState())) {
            GrammarCard(vm, speaker, g, allExamples = true)
            if (lesson != null) Text(
                "${s.inLesson}: ${s.chapterLabel(lesson.chapterId)}, ${s.lessonLabel(lesson.index)} – ${lesson.title}",
                fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(vertical = 12.dp),
            )
        }
    }
}

/** Erklärung einer Grammatik-Einheit (Trainer und Grammatik-Tipp in Lektionen). */
@Composable
fun GrammarCard(vm: AppViewModel, speaker: Speaker, g: Grammar, allExamples: Boolean) {
    val s = vm.s
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(g.title, fontSize = 22.sp, fontWeight = FontWeight.Bold)
        if (g.pattern.isNotBlank()) Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.secondaryContainer, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp)) {
                Text(s.pattern, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.7f))
                Text(g.pattern, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSecondaryContainer)
            }
        }
        g.text.forEach { Text(it, fontSize = 15.sp, lineHeight = 22.sp) }
        Text(s.examplesTitle, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 4.dp))
        (if (allExamples) g.examples else g.examples.take(3)).forEach { ex ->
            Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                Row(Modifier.padding(start = 12.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        SentenceView(vm, ex, highlight = ex.focus, showPinyin = true)
                        Text(ex.de, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    SpeakButton(speaker, ex.text)
                }
            }
        }
    }
}

// ---------------- Ergebnis ----------------

@Composable
fun RunResultScreen(vm: AppViewModel, r: Screen.RunResult) {
    val s = vm.s
    val next = if (r.kind == CourseRunKind.LESSON) vm.course?.lessonAfter(r.id) else null
    AppScaffold(vm, title = when (r.kind) { CourseRunKind.LESSON -> s.course; CourseRunKind.GRAMMAR -> s.grammar; CourseRunKind.REVIEW -> s.review }, onBack = { vm.goHome() }) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(20.dp).verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Spacer(Modifier.height(20.dp))
            Text(if (r.accuracy >= 80) "🎉" else "💪", fontSize = 64.sp)
            Text(
                when (r.kind) { CourseRunKind.LESSON -> s.lessonComplete; CourseRunKind.GRAMMAR -> s.grammarComplete; CourseRunKind.REVIEW -> s.reviewComplete },
                fontSize = 28.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center,
            )
            Text(s.accuracy(r.accuracy))
            if (r.kind != CourseRunKind.REVIEW) Text(s.learnedInfo(r.learned), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(8.dp))
            if (next != null) Button(onClick = { vm.startLesson(next.id) }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.nextLesson2 + ": " + next.title) }
            when (r.kind) {
                CourseRunKind.GRAMMAR -> OutlinedButton(onClick = { vm.openGrammarList() }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.toGrammar) }
                else -> OutlinedButton(onClick = { vm.openCourse() }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.toCourse) }
            }
            OutlinedButton(onClick = { vm.goHome() }, Modifier.fillMaxWidth().height(52.dp)) { Text(s.home) }
        }
    }
}

// ---------------- Satzanzeige ----------------

/**
 * Satz als Wortblöcke (Pinyin über den Zeichen). Wörter sind antippbar und zeigen ihre Bedeutung.
 * @param blank Index eines Wortes, das als Lücke angezeigt wird (mit [blankText] gefüllt)
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SentenceView(
    vm: AppViewModel,
    sentence: com.hsk.learn.data.Sentence,
    highlight: Int = -1,
    blank: Int = -1,
    blankText: String? = null,
    blankColor: Color? = null,
    showPinyin: Boolean = vm.showPinyin,
    size: Int = 24,
) {
    var info by remember { mutableStateOf<com.hsk.learn.data.Word?>(null) }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        sentence.toks.forEachIndexed { i, t ->
            val isBlank = i == blank
            val word = if (!t.isPunct) vm.repo?.wordByHz?.get(t.hz) else null
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = if (word != null && !isBlank) Modifier.clickable { info = word } else Modifier,
            ) {
                if (showPinyin && !t.isPunct) Text(if (isBlank && blankText == null) " " else t.py, fontSize = (size * 0.5).sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                else if (showPinyin) Text(" ", fontSize = (size * 0.5).sp)
                if (isBlank) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = blankColor ?: MaterialTheme.colorScheme.primaryContainer,
                    ) {
                        Text(blankText ?: "＿＿", fontSize = size.sp, modifier = Modifier.padding(horizontal = 6.dp))
                    }
                } else Text(
                    t.hz, fontSize = size.sp,
                    color = if (i == highlight) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                    fontWeight = if (i == highlight) FontWeight.Bold else FontWeight.Normal,
                )
            }
        }
    }
    info?.let { w ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { info = null },
            title = { Text(w.hz, fontSize = 32.sp) },
            text = {
                Column {
                    PinyinText(w.syl, w.py, vm.dark, fontSize = 18.sp)
                    Text(w.meaning(vm.lang), fontSize = 17.sp)
                    if (w.pos.isNotBlank()) Text(w.posText(vm.lang) + " · HSK ${w.hsk}", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            },
            confirmButton = { androidx.compose.material3.TextButton(onClick = { info = null }) { Text(vm.s.ok) } },
        )
    }
}
