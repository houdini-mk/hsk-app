package com.hsk.learn.ui.screens

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.speech.tts.TextToSpeech
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Whatshot
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.runtime.collectAsState
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hsk.learn.data.Lang
import com.hsk.learn.logic.Pinyin
import com.hsk.learn.tts.Speaker
import com.hsk.learn.tts.TtsStatus
import com.hsk.learn.ui.AppViewModel
import com.hsk.learn.ui.LocalS
import com.hsk.learn.ui.theme.Marks

/** Grundgerüst: Kopfzeile mit Zurück-Pfeil und Umschalter für den dunklen Modus. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppScaffold(
    vm: AppViewModel,
    title: String,
    showBack: Boolean = true,
    showThemeToggle: Boolean = true,
    onBack: () -> Unit = { vm.back() },
    navigationIcon: (@Composable () -> Unit)? = null,
    actions: @Composable () -> Unit = {},
    bottomBar: @Composable () -> Unit = {},
    content: @Composable (PaddingValues) -> Unit,
) {
    Scaffold(
        modifier = Modifier.fillMaxSize(),
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                modifier = Modifier.background(MaterialTheme.colorScheme.background),
                title = { Text(title, fontWeight = FontWeight.SemiBold, maxLines = 1) },
                navigationIcon = {
                    when {
                        navigationIcon != null -> navigationIcon()
                        showBack -> IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = vm.s.back) }
                    }
                },
                actions = {
                    actions()
                    // Schwierigkeit (nicht das Design – das steht in den Einstellungen)
                    if (showThemeToggle) androidx.compose.material3.FilterChip(
                        selected = vm.hard,
                        onClick = { vm.toggleHard() },
                        label = { Text(vm.s.hardShort) },
                        leadingIcon = { Icon(Icons.Filled.Whatshot, contentDescription = vm.s.hardLabel, modifier = Modifier.size(18.dp)) },
                        modifier = Modifier.padding(end = 8.dp),
                    )
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent, scrolledContainerColor = Color.Transparent),
            )
        },
        bottomBar = bottomBar,
    ) { padding -> content(padding) }
}

/** Pinyin mit Tonfarben (1 rot, 2 orange, 3 grün, 4 blau, neutral grau). */
@Composable
fun PinyinText(syllables: List<String>, fallback: String, dark: Boolean, fontSize: TextUnit = 18.sp, colored: Boolean = true) {
    if (!colored || syllables.isEmpty()) {
        Text(fallback, fontSize = fontSize, color = MaterialTheme.colorScheme.onSurfaceVariant)
        return
    }
    Text(
        buildAnnotatedString {
            syllables.forEach { syl -> withStyle(SpanStyle(color = Marks.tone(Pinyin.toneOf(syl), dark))) { append(syl) } }
        },
        fontSize = fontSize,
    )
}

/** Einfaches Pinyin (ohne Silbenliste) einfärben: jeder Buchstabenblock nach seinem Ton. */
@Composable
fun PinyinPlain(text: String, dark: Boolean, fontSize: TextUnit = 18.sp, fontWeight: FontWeight? = null) {
    Text(
        buildAnnotatedString {
            Regex("[^\\s/·,]+|[\\s/·,]+").findAll(text).forEach { m ->
                val part = m.value
                if (part.isBlank() || part.all { it in " /·," }) append(part)
                else withStyle(SpanStyle(color = Marks.tone(Pinyin.toneOf(part), dark))) { append(part) }
            }
        },
        fontSize = fontSize,
        fontWeight = fontWeight,
    )
}

/** Vorlese-Knopf. Ohne chinesische Stimme erklärt er, was zu tun ist. */
@Composable
fun SpeakButton(speaker: Speaker, text: String, tint: Color = LocalContentColor.current, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val t = LocalS.current
    var showHelp by remember { mutableStateOf(false) }
    IconButton(modifier = modifier, onClick = {
        if (!speaker.speak(text) && speaker.status != TtsStatus.INITIALIZING) showHelp = true
    }) {
        Icon(
            if (speaker.isReady || speaker.status == TtsStatus.INITIALIZING) Icons.AutoMirrored.Filled.VolumeUp else Icons.AutoMirrored.Filled.VolumeOff,
            contentDescription = t.speak, tint = tint,
        )
    }
    if (showHelp) TtsHelpDialog(speaker) { showHelp = false }
}

@Composable
fun TtsHelpDialog(speaker: Speaker, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val t = LocalS.current
    val noEngine = speaker.status == TtsStatus.NO_ENGINE
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(t.ttsTitle) },
        text = { Text(if (noEngine) t.ttsNoEngine else t.ttsNoChinese) },
        confirmButton = {
            TextButton(onClick = { onDismiss(); if (noEngine) openPlayStore(context) else installVoice(context) }) {
                Text(if (noEngine) t.openPlay else t.installVoice)
            }
        },
        dismissButton = { TextButton(onClick = { onDismiss(); openTtsSettings(context) }) { Text(t.ttsSettings) } },
    )
}

private fun Context.tryStart(vararg intents: Intent): Boolean {
    for (i in intents) {
        try { startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true } catch (_: ActivityNotFoundException) {} catch (_: SecurityException) {}
    }
    return false
}

private fun openTtsSettings(c: Context) {
    c.tryStart(Intent("com.android.settings.TTS_SETTINGS"), Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS), Intent(Settings.ACTION_SETTINGS))
}

private fun installVoice(c: Context) {
    if (!c.tryStart(Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA))) openTtsSettings(c)
}

private fun openPlayStore(c: Context) {
    val pkg = "com.google.android.tts"
    c.tryStart(
        Intent(Intent.ACTION_VIEW, android.net.Uri.parse("market://details?id=$pkg")),
        Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://play.google.com/store/apps/details?id=$pkg")),
    )
}

/** Hinweisfenster (Regeln, dunkler Modus, Quellen). */
@Composable
fun InfoDialog(title: String, text: String, button: String, onConfirm: () -> Unit, onDismiss: () -> Unit = onConfirm) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Column(Modifier.verticalScroll(rememberScrollState())) { Text(text, fontSize = 15.sp, lineHeight = 21.sp) } },
        confirmButton = { TextButton(onClick = onConfirm) { Text(button) } },
    )
}

/** Einstellungen: Sprache, Pinyin, Langzeichen, Quellen. */
@Composable
fun SettingsDialog(vm: AppViewModel, onDismiss: () -> Unit) {
    val s = vm.s
    var showAbout by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(s.settings) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(s.language, fontWeight = FontWeight.SemiBold)
                Lang.entries.forEach { l ->
                    val selected = l == vm.lang
                    Surface(
                        onClick = { vm.setLang(l) },
                        shape = RoundedCornerShape(12.dp),
                        color = if (selected) MaterialTheme.colorScheme.primaryContainer else Color.Transparent,
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) {
                        Row(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(l.flag, fontSize = 22.sp)
                            Spacer(Modifier.width(12.dp))
                            Text(l.title, fontSize = 17.sp, modifier = Modifier.weight(1f))
                            if (selected) Icon(Icons.Filled.Check, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
                HorizontalDivider(Modifier.padding(vertical = 6.dp))
                SettingSwitch(s.darkModeLabel, "", vm.dark) { vm.setDarkTheme(it) }
                SettingSwitch(s.hardLabel, s.hardDesc, vm.hard) { vm.toggleHard() }
                HorizontalDivider(Modifier.padding(vertical = 6.dp))
                SettingSwitch(s.showPinyin, s.showPinyinDesc, vm.showPinyin) { vm.setShowPinyin(it) }
                SettingSwitch(s.showTrad, s.showTradDesc, vm.showTrad) { vm.setShowTrad(it) }
                HorizontalDivider(Modifier.padding(vertical = 6.dp))
                SyncSection(vm)
                HorizontalDivider(Modifier.padding(vertical = 6.dp))
                TextButton(onClick = { showAbout = true }) { Text(s.about) }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(s.ok) } },
    )
    if (showAbout) InfoDialog(s.about, s.aboutText, s.ok, { showAbout = false })
}

/** Konto und Abgleich mit der Web-App. */
@Composable
private fun SyncSection(vm: AppViewModel) {
    val s = vm.s
    val state by vm.sync.state.collectAsState()
    val user by vm.sync.user.collectAsState()
    val error by vm.sync.error.collectAsState()
    val activity = androidx.compose.ui.platform.LocalContext.current.let { c ->
        var x = c
        while (x is android.content.ContextWrapper && x !is android.app.Activity) x = x.baseContext
        x as? android.app.Activity
    }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(s.account, fontWeight = FontWeight.SemiBold)
        if (state == com.hsk.learn.sync.SyncState.UNAVAILABLE) {
            Text(s.syncNotSetUp, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else if (user != null) {
            Text(s.syncSignedInAs(user.orEmpty()), fontSize = 14.sp)
            val label = when (state) {
                com.hsk.learn.sync.SyncState.BUSY -> s.syncBusy
                com.hsk.learn.sync.SyncState.ERROR -> s.syncError + if (error.isNotBlank()) " ($error)" else ""
                else -> s.syncDone
            }
            Text(label, fontSize = 13.sp, color = if (state == com.hsk.learn.sync.SyncState.ERROR) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)
            OutlinedButton(onClick = { vm.sync.signOut() }) { Text(s.signOut) }
        } else {
            Text(s.syncDesc, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Button(onClick = { activity?.let { vm.sync.signIn(it) } }) { Text(s.signIn) }
            if (state == com.hsk.learn.sync.SyncState.ERROR) Text(error, fontSize = 13.sp, color = MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
private fun SettingSwitch(title: String, desc: String, value: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 16.sp)
            if (desc.isNotBlank()) Text(desc, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, lineHeight = 16.sp)
        }
        Spacer(Modifier.width(8.dp))
        Switch(checked = value, onCheckedChange = onChange)
    }
}
