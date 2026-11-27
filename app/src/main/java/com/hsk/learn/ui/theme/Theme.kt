package com.hsk.learn.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val Light = lightColorScheme(
    primary = Color(0xFFB4232A),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFFFE1DC),
    onPrimaryContainer = Color(0xFF410004),
    secondary = Color(0xFF8A5A00),
    secondaryContainer = Color(0xFFFFE6B3),
    onSecondaryContainer = Color(0xFF2B1A00),
    tertiary = Color(0xFF1F5E8C),
    tertiaryContainer = Color(0xFFD6E8FA),
    onTertiaryContainer = Color(0xFF001D33),
    background = Color(0xFFFFFBF7),
    surface = Color(0xFFFFFFFF),
    surfaceVariant = Color(0xFFF3E9E4),
)

private val Dark = darkColorScheme(
    primary = Color(0xFFFFB4AB),
    onPrimary = Color(0xFF690005),
    primaryContainer = Color(0xFF5C1418),
    onPrimaryContainer = Color(0xFFFFDAD5),
    secondary = Color(0xFFFBBF24),
    secondaryContainer = Color(0xFF4A3510),
    onSecondaryContainer = Color(0xFFFFE6B3),
    tertiary = Color(0xFF9CCBFB),
    tertiaryContainer = Color(0xFF14354F),
    onTertiaryContainer = Color(0xFFD6E8FA),
    background = Color(0xFF15100F),
    surface = Color(0xFF201A19),
    surfaceVariant = Color(0xFF2F2624),
)

/** Farben für bestanden / richtig / falsch. */
object Marks {
    fun passed(dark: Boolean) = if (dark) Color(0xFF2E7D4F) else Color(0xFF43A047)
    fun notPassed(dark: Boolean) = if (dark) Color(0xFF3A3434) else Color(0xFFE3DAD6)
    fun correctBg(dark: Boolean) = if (dark) Color(0xFF1F5E3A) else Color(0xFFC8F2D4)
    fun correctBorder(dark: Boolean) = if (dark) Color(0xFF4ADE80) else Color(0xFF2E7D32)
    fun wrongBg(dark: Boolean) = if (dark) Color(0xFF6B2323) else Color(0xFFFFD4D4)
    fun wrongBorder(dark: Boolean) = if (dark) Color(0xFFF87171) else Color(0xFFC62828)
    /** Farben der vier Töne (gängige Konvention) für Pinyin. */
    fun tone(t: Int, dark: Boolean): Color = when (t) {
        1 -> if (dark) Color(0xFFFF8A80) else Color(0xFFD32F2F)
        2 -> if (dark) Color(0xFFFFCC80) else Color(0xFFE67E00)
        3 -> if (dark) Color(0xFFA5D6A7) else Color(0xFF2E7D32)
        4 -> if (dark) Color(0xFF90CAF9) else Color(0xFF1565C0)
        else -> if (dark) Color(0xFFBDBDBD) else Color(0xFF757575)
    }
}

@Composable
fun HskTheme(dark: Boolean, content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (dark) Dark else Light, content = content)
}
