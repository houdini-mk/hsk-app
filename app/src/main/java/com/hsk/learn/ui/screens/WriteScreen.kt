package com.hsk.learn.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import com.hsk.learn.logic.CharStrokes
import com.hsk.learn.logic.StrokeResult
import com.hsk.learn.logic.WriteSession
import com.hsk.learn.tts.Speaker
import com.hsk.learn.ui.AppViewModel
import com.hsk.learn.ui.theme.Marks

@Composable
fun WriteScreen(vm: AppViewModel, speaker: Speaker, title: String, onClose: () -> Unit) {
    val w = vm.write ?: return
    @Suppress("UNUSED_VARIABLE") val tick = vm.writeTick // neu zeichnen bei Änderungen
    val s = vm.s
    val dark = vm.dark
    val c = w.current
    val strokes by produceState<CharStrokes?>(null, c.c) { value = vm.strokes(c.c) }
    var animKey by remember(c.id, w.index) { mutableIntStateOf(0) }
    var flash by remember(c.id, w.index) { mutableIntStateOf(0) }
    var outlineShown by remember(c.id, w.index) { mutableStateOf(false) }

    LaunchedEffect(c.id, w.index) { speaker.speak(c.c) }
    LaunchedEffect(w.charFinished) { if (w.charFinished) speaker.speak(c.c) }

    AppScaffold(
        vm, title = title, showThemeToggle = false, onBack = onClose,
        actions = { if (title.isNotEmpty()) WriteLives((WriteSession.MAX_ERRORS - w.errors).coerceAtLeast(0)) },
        bottomBar = {
            if (w.charFinished) Button(
                onClick = { vm.writeNext() },
                modifier = Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp).height(56.dp),
                shape = RoundedCornerShape(16.dp),
            ) { Text(s.next, fontSize = 18.sp) }
        },
    ) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(s.charOf(w.index + 1, w.total), color = MaterialTheme.colorScheme.onSurfaceVariant)
            LinearProgressIndicator(
                progress = { (w.index + if (w.charFinished) 1 else 0).toFloat() / w.total },
                modifier = Modifier.fillMaxWidth().height(6.dp),
            )
            if (w.doomed) Text(s.levelFailedNote, fontSize = 13.sp, color = Marks.wrongBorder(dark))

            // Aufgabe: Bedeutung + Lesung (das Zeichen selbst nur nach dem Schreiben oder als Vorlage)
            Card(
                Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer),
            ) {
                Row(Modifier.padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        PinyinPlain(c.pinyin, dark, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
                        Text(c.meaning(vm.lang), fontSize = 17.sp, color = MaterialTheme.colorScheme.onTertiaryContainer)
                        val st = strokes
                        if (st != null) Text(
                            if (w.charFinished) s.strokesN(st.count) else s.strokeOf(minOf(w.stroke + 1, st.count), st.count),
                            fontSize = 13.sp, color = MaterialTheme.colorScheme.onTertiaryContainer.copy(alpha = 0.7f),
                        )
                    }
                    if (w.charFinished) Text(c.c, fontSize = 44.sp, modifier = Modifier.padding(horizontal = 8.dp))
                    SpeakButton(speaker, c.c)
                }
            }

            val st = strokes
            Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                if (st != null) Box(Modifier.widthIn(max = 420.dp)) {
                    StrokeCanvas(
                        st,
                        doneStrokes = if (w.charFinished) st.count else w.stroke,
                        showOutline = !w.fromMemory || outlineShown,
                        hintStroke = if (!w.charFinished && w.showStrokeHint) w.stroke else null,
                        animateKey = animKey,
                        flashWrong = flash,
                        inkColor = MaterialTheme.colorScheme.onSurface,
                        outlineColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.13f),
                        gridColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.35f),
                        hintColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.55f),
                        wrongColor = Marks.wrongBorder(dark),
                        onStroke = if (w.charFinished) null else { pts ->
                            if (vm.onUserStroke(pts, st) == StrokeResult.WRONG) flash++
                        },
                    )
                }
            }

            if (w.charFinished) {
                val ok = !w.currentWasWrong
                Text(
                    if (ok) s.wellDone else s.withMistakes, fontSize = 20.sp, fontWeight = FontWeight.Bold,
                    color = if (ok) Marks.correctBorder(dark) else Marks.wrongBorder(dark),
                    modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center,
                )
            } else {
                Text(s.writeHere, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
            }
            Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { vm.writeHint(); animKey++ }, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp)); Text(s.animate, fontSize = 13.sp)
                }
                if (w.fromMemory) OutlinedButton(onClick = { vm.writeHint(); outlineShown = !outlineShown }, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Filled.Visibility, contentDescription = null, modifier = Modifier.size(18.dp)); Text(s.outline, fontSize = 13.sp)
                }
                OutlinedButton(onClick = { vm.writeRestartChar() }, enabled = w.stroke > 0 || w.charFinished, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(18.dp)); Text(s.restartChar, fontSize = 13.sp)
                }
            }
            Spacer(Modifier.height(4.dp))
        }
    }
}

@Composable
private fun WriteLives(lives: Int) {
    Row(Modifier.padding(end = 12.dp)) {
        repeat(3) { i ->
            Icon(
                if (i < lives) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder, contentDescription = null,
                tint = if (i < lives) Color(0xFFE53935) else MaterialTheme.colorScheme.outline, modifier = Modifier.size(22.dp),
            )
        }
    }
}
