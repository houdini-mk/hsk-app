package com.hsk.learn.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hsk.learn.data.Item
import com.hsk.learn.tts.Speaker
import com.hsk.learn.ui.AppViewModel
import com.hsk.learn.ui.Screen

/** Sammlung: alles, was im Kurs gelernt wurde – Wörter, Zeichen, Bausteine, Grammatik. */
@Composable
fun CollectionScreen(vm: AppViewModel, speaker: Speaker) {
    val repo = vm.repo ?: return
    val course = vm.course ?: return
    val s = vm.s
    val l = vm.learned
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var query by rememberSaveable { mutableStateOf("") }
    var hsk by rememberSaveable { mutableIntStateOf(0) }

    val words = remember(l) { repo.words.filter { it.id in l.words } }
    val chars = remember(l) { repo.chars.filter { it.id in l.chars } }
    val comps = remember(l) { repo.radicals.filter { it.id in l.radicals } }
    val grammar = remember(l) { course.grammar.filter { it.id in l.grammar } }
    val counts = listOf(words.size, chars.size, comps.size, grammar.size)
    val labels = listOf(s.tabWords, s.tabChars, s.tabComponents, s.tabGrammar)

    fun hit(vararg parts: String) = query.isBlank() || parts.any { it.contains(query.trim(), ignoreCase = true) }
    val shown: List<Item> = when (tab) {
        0 -> words.filter { (hsk == 0 || it.hsk == hsk) && hit(it.hz, it.py, it.tr, it.de, it.en) }
        1 -> chars.filter { (hsk == 0 || it.hsk == hsk) && hit(it.c, it.py.joinToString(" "), it.de, it.en) }
        2 -> comps.filter { hit(it.r, it.name, it.de, it.en) }
        else -> emptyList()
    }

    AppScaffold(vm, title = s.collection) { p ->
        Column(Modifier.fillMaxSize().padding(p).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(s.collectionDesc, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                labels.forEachIndexed { i, label -> FilterChip(selected = tab == i, onClick = { tab = i }, label = { Text("$label · ${counts[i]}") }) }
            }
            OutlinedTextField(value = query, onValueChange = { query = it }, singleLine = true, placeholder = { Text(s.search) }, modifier = Modifier.fillMaxWidth())
            if (tab <= 1) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                (0..6).forEach { n -> FilterChip(selected = hsk == n, onClick = { hsk = n }, label = { Text(if (n == 0) s.allLevels else "HSK $n") }) }
            }
            if (counts[tab] == 0) Text(s.emptyCollection, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 16.dp))
            LazyColumn(Modifier.fillMaxSize()) {
                if (tab == 3) {
                    items(grammar.filter { hit(it.title, it.pattern) }) { g ->
                        Column(Modifier.fillMaxWidth().clickable { vm.push(Screen.GrammarDetail(g.id)) }.padding(vertical = 12.dp)) {
                            Text(g.title, fontWeight = FontWeight.Medium)
                            Text(g.pattern, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        HorizontalDivider()
                    }
                } else {
                    items(shown, key = { it.id }) { it -> ItemRow(vm, speaker, it); HorizontalDivider() }
                }
                item { Spacer(Modifier.height(16.dp)) }
            }
        }
    }
}
