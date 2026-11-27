package com.hsk.learn.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import com.hsk.learn.logic.CharStrokes
import com.hsk.learn.logic.PathCmd
import com.hsk.learn.logic.Pt

/** Umriss eines Strichs als Compose-Pfad im Maßstab [scale] (Zeichenraum 1024). */
fun outlinePath(cmds: List<PathCmd>, scale: Float): Path = Path().apply {
    for (c in cmds) when (c) {
        is PathCmd.Move -> moveTo(c.p.x * scale, c.p.y * scale)
        is PathCmd.Line -> lineTo(c.p.x * scale, c.p.y * scale)
        is PathCmd.Quad -> quadraticTo(c.c.x * scale, c.c.y * scale, c.p.x * scale, c.p.y * scale)
        is PathCmd.Cubic -> cubicTo(c.c1.x * scale, c.c1.y * scale, c.c2.x * scale, c.c2.y * scale, c.p.x * scale, c.p.y * scale)
        PathCmd.Close -> close()
    }
}

/** Teil der Mittellinie bis zum Anteil [f] (0…1) als Pfad. */
private fun partialMedian(m: List<Pt>, f: Float, scale: Float): Path {
    val p = Path()
    if (m.isEmpty()) return p
    val total = m.zipWithNext().sumOf { (a, b) -> a.dist(b).toDouble() }.toFloat()
    // Verlängert, damit der Pinsel den Strichanfang/-ende ganz bedeckt
    p.moveTo(m[0].x * scale, m[0].y * scale)
    var left = total * f
    for ((a, b) in m.zipWithNext()) {
        val d = a.dist(b)
        if (left >= d) { p.lineTo(b.x * scale, b.y * scale); left -= d } else {
            val t = if (d == 0f) 0f else left / d
            p.lineTo((a.x + (b.x - a.x) * t) * scale, (a.y + (b.y - a.y) * t) * scale)
            break
        }
    }
    return p
}

/** Hilfslinien „米字格“ wie auf chinesischem Schreibpapier. */
private fun DrawScope.drawGrid(color: Color) {
    val w = size.width
    val dash = PathEffect.dashPathEffect(floatArrayOf(12f, 10f))
    drawRect(color, style = Stroke(width = 2f))
    drawLine(color, Offset(w / 2, 0f), Offset(w / 2, w), strokeWidth = 1.5f, pathEffect = dash)
    drawLine(color, Offset(0f, w / 2), Offset(w, w / 2), strokeWidth = 1.5f, pathEffect = dash)
    drawLine(color, Offset(0f, 0f), Offset(w, w), strokeWidth = 1f, pathEffect = dash)
    drawLine(color, Offset(w, 0f), Offset(0f, w), strokeWidth = 1f, pathEffect = dash)
}

/**
 * Zeichenfläche für ein Schriftzeichen.
 *
 * @param doneStrokes so viele Striche sind fertig und werden ausgefüllt gezeigt
 * @param showOutline Vorlage (alle Striche blass) anzeigen
 * @param hintStroke dieser Strich wird hervorgehoben (Hinweis)
 * @param animateKey bei Änderung wird die Strichfolge einmal animiert
 * @param flashWrong bei Änderung kurz rot aufleuchten (falscher Strich)
 * @param onStroke wenn gesetzt, kann mit dem Finger geschrieben werden
 */
@Composable
fun StrokeCanvas(
    strokes: CharStrokes,
    modifier: Modifier = Modifier,
    doneStrokes: Int = strokes.count,
    showOutline: Boolean = false,
    hintStroke: Int? = null,
    animateKey: Int = 0,
    flashWrong: Int = 0,
    inkColor: Color,
    outlineColor: Color,
    gridColor: Color,
    hintColor: Color,
    wrongColor: Color,
    onStroke: ((List<Pt>) -> Unit)? = null,
) {
    // Animation der Strichfolge: Fortschritt über alle Striche (0 … count)
    val anim = remember(strokes) { Animatable(-1f) }
    LaunchedEffect(animateKey, strokes) {
        if (animateKey > 0) {
            anim.snapTo(0f)
            anim.animateTo(strokes.count.toFloat(), tween(durationMillis = 650 * strokes.count, easing = LinearEasing))
            anim.snapTo(-1f)
        }
    }
    val wrongAnim = remember { Animatable(0f) }
    LaunchedEffect(flashWrong) {
        if (flashWrong > 0) { wrongAnim.snapTo(1f); wrongAnim.animateTo(0f, tween(600)) }
    }

    // immer die aktuelle Rückruffunktion verwenden (Eingabe-Block startet nicht bei jeder Änderung neu)
    val strokeCallback by rememberUpdatedState(onStroke)
    // Aktuell gezeichnete Linie (Bildschirmkoordinaten)
    val current = remember { mutableStateListOf<Offset>() }
    var canvasSize by remember { mutableStateOf(0f) }
    var lastStroke by remember { mutableStateOf<List<Offset>>(emptyList()) }
    var tick by remember { mutableIntStateOf(0) }

    val input = if (onStroke != null) Modifier.pointerInput(strokes) {
        awaitEachGesture {
            val down = awaitFirstDown()
            current.clear()
            current += down.position
            down.consume()
            while (true) {
                val ev = awaitPointerEvent()
                val ch = ev.changes.firstOrNull() ?: break
                if (!ch.pressed) break
                if (ch.positionChange() != Offset.Zero) { current += ch.position; ch.consume() }
            }
            val sc = canvasSize / 1024f
            if (sc > 0f && current.isNotEmpty()) {
                val pts = current.map { Pt(it.x / sc, it.y / sc) }
                lastStroke = current.toList()
                tick++
                strokeCallback?.invoke(pts)
            }
            current.clear()
        }
    } else Modifier

    Canvas(modifier.fillMaxWidth().aspectRatio(1f).then(input)) {
        canvasSize = size.width
        val sc = size.width / 1024f
        drawGrid(gridColor)
        val animating = anim.value >= 0f
        val outlines = strokes.outlines.map { outlinePath(it, sc) }

        if (showOutline || animating) outlines.forEach { drawPath(it, outlineColor) }

        if (animating) {
            val full = anim.value.toInt()
            for (i in 0 until minOf(full, strokes.count)) drawPath(outlines[i], inkColor)
            if (full < strokes.count) {
                val f = anim.value - full
                clipPath(outlines[full]) {
                    drawPath(partialMedian(strokes.medians[full], f, sc), inkColor, style = Stroke(width = 150f * sc, cap = StrokeCap.Round, join = StrokeJoin.Round))
                }
            }
        } else {
            for (i in 0 until minOf(doneStrokes, strokes.count)) drawPath(outlines[i], inkColor)
            hintStroke?.let { h -> if (h in outlines.indices) {
                drawPath(outlines[h], hintColor)
                val m = strokes.medians[h]
                if (m.isNotEmpty()) drawCircle(hintColor.copy(alpha = 1f), radius = 34f * sc, center = Offset(m[0].x * sc, m[0].y * sc))
            } }
        }

        // falscher Strich: kurz rot nachleuchten
        if (wrongAnim.value > 0f && lastStroke.size > 1) {
            val p = Path().apply { moveTo(lastStroke[0].x, lastStroke[0].y); lastStroke.drop(1).forEach { lineTo(it.x, it.y) } }
            drawPath(p, wrongColor.copy(alpha = wrongAnim.value), style = Stroke(width = 40f * sc, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
        // gerade gezeichnete Linie
        if (current.size > 1) {
            val p = Path().apply { moveTo(current[0].x, current[0].y); current.drop(1).forEach { lineTo(it.x, it.y) } }
            drawPath(p, inkColor.copy(alpha = 0.85f), style = Stroke(width = 44f * sc, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
        @Suppress("UNUSED_EXPRESSION") tick
    }
}
