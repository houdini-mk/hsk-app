package com.hsk.learn.logic

/**
 * Vergleicht das Ergebnis der Spracherkennung mit dem Zielsatz.
 * Die Erkennung liefert manchmal gleich klingende andere Zeichen – deshalb wird zusätzlich
 * über die Lesung ohne Töne verglichen. Ergebnis 0…1 (Anteil des Zielsatzes, der getroffen wurde).
 */
object SpeechMatch {
    private fun cjk(s: String) = s.filter { it.code in 0x3400..0x9FFF }

    private fun lcs(a: List<String>, b: List<String>): Int {
        if (a.isEmpty() || b.isEmpty()) return 0
        val dp = Array(a.size + 1) { IntArray(b.size + 1) }
        for (i in 1..a.size) for (j in 1..b.size) {
            dp[i][j] = if (a[i - 1] == b[j - 1]) dp[i - 1][j - 1] + 1 else maxOf(dp[i - 1][j], dp[i][j - 1])
        }
        return dp[a.size][b.size]
    }

    /** @param reading Lesung eines Zeichens ohne Ton (z. B. aus der Zeichenliste), null = unbekannt */
    fun score(target: String, heard: String, reading: (Char) -> String?): Float {
        val t = cjk(target)
        val h = cjk(heard)
        if (t.isEmpty()) return 0f
        val byChar = lcs(t.map { it.toString() }, h.map { it.toString() }).toFloat() / t.length
        val byPy = lcs(t.map { reading(it) ?: it.toString() }, h.map { reading(it) ?: it.toString() }).toFloat() / t.length
        return maxOf(byChar, byPy)
    }

    const val GOOD = 0.75f
}
