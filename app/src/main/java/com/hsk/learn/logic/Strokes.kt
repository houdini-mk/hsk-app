package com.hsk.learn.logic

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/** Punkt im Zeichenraum 1024 × 1024, y nach unten. */
data class Pt(val x: Float, val y: Float) {
    fun dist(o: Pt) = hypot(x - o.x, y - o.y)
}

/** Rohdaten aus assets/strokes/<hex>.json: Umriss je Strich (SVG) und Mittellinie je Strich. */
@Serializable
data class StrokeData(val s: List<String>, val m: List<List<List<Int>>>)

/**
 * Strichdaten eines Zeichens, bereits in den Zeichenraum mit y nach unten umgerechnet
 * (Quelldaten haben y nach oben mit Grundlinie 900).
 */
class CharStrokes(val outlines: List<List<PathCmd>>, val medians: List<List<Pt>>) {
    val count: Int get() = medians.size

    companion object {
        private val json = Json { ignoreUnknownKeys = true }
        fun parse(text: String): CharStrokes {
            val d = json.decodeFromString<StrokeData>(text)
            return CharStrokes(
                outlines = d.s.map { SvgPath.parse(it) },
                medians = d.m.map { pts -> pts.map { Pt(it[0].toFloat(), 900f - it[1]) } },
            )
        }
    }
}

/** Ein Pfadbefehl mit bereits umgerechneten Koordinaten. */
sealed interface PathCmd {
    data class Move(val p: Pt) : PathCmd
    data class Line(val p: Pt) : PathCmd
    data class Quad(val c: Pt, val p: Pt) : PathCmd
    data class Cubic(val c1: Pt, val c2: Pt, val p: Pt) : PathCmd
    data object Close : PathCmd
}

/** Minimaler SVG-Pfadparser für die Befehle M, L, Q, C, Z (absolut) der Strichdaten. */
object SvgPath {
    fun parse(d: String): List<PathCmd> {
        val tokens = Regex("[MLQCZmlqcz]|-?\\d*\\.?\\d+(?:e-?\\d+)?").findAll(d).map { it.value }.toList()
        val out = mutableListOf<PathCmd>()
        var i = 0
        var cmd = 'M'
        fun num(): Float = tokens[i++].toFloat()
        fun pt(): Pt { val x = num(); val y = num(); return Pt(x, 900f - y) }
        while (i < tokens.size) {
            val t = tokens[i]
            if (t[0].isLetter()) { cmd = t[0].uppercaseChar(); i++; if (cmd == 'Z') { out += PathCmd.Close; continue } }
            when (cmd) {
                'M' -> { out += PathCmd.Move(pt()); cmd = 'L' }
                'L' -> out += PathCmd.Line(pt())
                'Q' -> { val c = pt(); val p = pt(); out += PathCmd.Quad(c, p) }
                'C' -> { val c1 = pt(); val c2 = pt(); val p = pt(); out += PathCmd.Cubic(c1, c2, p) }
                else -> i++
            }
        }
        return out
    }
}

/**
 * Prüft einen gezeichneten Strich gegen die erwartete Mittellinie.
 * Angelehnt an die Prüfung von Hanzi Writer: mittlerer Abstand, Start- und Endpunkt
 * (damit die Richtung stimmt) und ungefähre Länge.
 */
object StrokeMatcher {
    const val AVG_DIST = 115f
    const val END_DIST = 230f

    fun length(pts: List<Pt>): Float = pts.zipWithNext().sumOf { (a, b) -> a.dist(b).toDouble() }.toFloat()

    /** Gleichmäßig verteilte Punkte entlang der Linie. */
    fun resample(pts: List<Pt>, n: Int): List<Pt> {
        if (pts.isEmpty()) return emptyList()
        if (pts.size == 1) return List(n) { pts[0] }
        val total = length(pts)
        if (total == 0f) return List(n) { pts[0] }
        val step = total / (n - 1)
        val out = mutableListOf(pts[0])
        var acc = 0f
        var i = 1
        var prev = pts[0]
        while (out.size < n - 1 && i < pts.size) {
            val cur = pts[i]
            val seg = prev.dist(cur)
            if (acc + seg >= step && seg > 0f) {
                val t = (step - acc) / seg
                val np = Pt(prev.x + (cur.x - prev.x) * t, prev.y + (cur.y - prev.y) * t)
                out += np
                prev = np
                acc = 0f
            } else {
                acc += seg
                prev = cur
                i++
            }
        }
        while (out.size < n) out += pts.last()
        return out
    }

    fun matches(user: List<Pt>, median: List<Pt>, leniency: Float = 1f): Boolean {
        if (user.isEmpty() || median.isEmpty()) return false
        val u = resample(user, 24)
        val m = resample(median, 48)
        val avg = u.sumOf { p -> m.minOf { it.dist(p) }.toDouble() }.toFloat() / u.size
        if (avg > AVG_DIST * leniency) return false
        val start = u.first().dist(m.first())
        val end = u.last().dist(m.last())
        if (start > END_DIST * leniency || end > END_DIST * leniency) return false
        val lu = length(u)
        val lm = length(m)
        if (lm > 120f) {
            val ratio = lu / lm
            if (ratio < 0.35f / leniency || ratio > 2.6f * leniency) return false
        }
        // Richtung grob prüfen: Start muss näher am erwarteten Start liegen als am Ende.
        if (lm > 120f && u.first().dist(m.first()) > u.first().dist(m.last())) return false
        return true
    }

    /** Begrenzungsrahmen (für Tests und Hinweise). */
    fun bounds(pts: List<Pt>): FloatArray {
        var x0 = Float.MAX_VALUE; var y0 = Float.MAX_VALUE; var x1 = -Float.MAX_VALUE; var y1 = -Float.MAX_VALUE
        for (p in pts) { x0 = min(x0, p.x); y0 = min(y0, p.y); x1 = max(x1, p.x); y1 = max(y1, p.y) }
        return floatArrayOf(x0, y0, x1, y1)
    }
}
