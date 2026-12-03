package com.hsk.learn.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import com.hsk.learn.data.Lang
import com.hsk.learn.data.Mode
import com.hsk.learn.tts.Speaker
import com.hsk.learn.ui.screens.CharDetailScreen
import com.hsk.learn.ui.screens.CourseScreen
import com.hsk.learn.ui.screens.CollectionScreen
import com.hsk.learn.ui.screens.PracticeResultScreen
import com.hsk.learn.ui.screens.GrammarDetailScreen
import com.hsk.learn.ui.screens.GrammarListScreen
import com.hsk.learn.ui.screens.RunResultScreen
import com.hsk.learn.ui.screens.RunScreen
import com.hsk.learn.ui.screens.ErrorsResultScreen
import com.hsk.learn.ui.screens.ErrorsScreen
import com.hsk.learn.ui.screens.HomeScreen
import com.hsk.learn.ui.screens.InfoDialog
import com.hsk.learn.ui.screens.LearnResultScreen
import com.hsk.learn.ui.screens.LevelsScreen
import com.hsk.learn.ui.screens.MarathonResultScreen
import com.hsk.learn.ui.screens.MarathonSetupScreen
import com.hsk.learn.ui.screens.PreviewScreen
import com.hsk.learn.ui.screens.QuizScreen
import com.hsk.learn.ui.screens.StagesScreen
import com.hsk.learn.ui.screens.WriteScreen
import com.hsk.learn.ui.theme.HskTheme

/** Oberflächentexte für tiefer liegende Komponenten. */
val LocalS = staticCompositionLocalOf { strings(Lang.DE) }

@Composable
fun App(vm: AppViewModel, speaker: Speaker) {
    HskTheme(dark = vm.dark) {
        CompositionLocalProvider(LocalS provides vm.s) {
            Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                if (vm.repo == null) {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    return@Surface
                }
                var confirmExit by remember { mutableStateOf(false) }
                val screen = vm.screen
                val t = vm.s
                val inLevel = (screen is Screen.Quiz && (screen.kind == RunKind.LEARN || screen.kind == RunKind.PRACTICE)) || (screen is Screen.Write && (screen.kind == RunKind.LEARN || screen.kind == RunKind.PRACTICE))

                BackHandler(enabled = vm.stack.size > 1 && screen !is Screen.Run) { if (inLevel) confirmExit = true else vm.back() }

                when (screen) {
                    Screen.Home -> HomeScreen(vm)
                    is Screen.Stages -> StagesScreen(vm, screen.mode)
                    is Screen.Levels -> LevelsScreen(vm, screen.mode, screen.stage)
                    is Screen.Preview -> PreviewScreen(vm, speaker, screen.mode, screen.stage, screen.level)
                    is Screen.CharDetail -> CharDetailScreen(vm, speaker, screen.charId)
                    is Screen.Quiz -> QuizScreen(
                        vm, speaker,
                        title = when (screen.kind) {
                            RunKind.LEARN -> t.levelTitle(screen.stage, screen.level)
                            RunKind.MARATHON -> "${t.marathon} · ${t.modeTitle(screen.mode)}"
                            RunKind.ERRORS -> "${t.errors} · ${t.modeTitle(screen.mode)}"
                            RunKind.PRACTICE -> "${t.practiceCourse} · ${t.modeTitle(screen.mode)}"
                        },
                        onClose = { if (screen.kind == RunKind.LEARN || screen.kind == RunKind.PRACTICE) confirmExit = true else vm.back() },
                    )
                    is Screen.Write -> WriteScreen(
                        vm, speaker,
                        title = when (screen.kind) {
                            RunKind.LEARN -> t.levelTitle(screen.stage, screen.level)
                            RunKind.PRACTICE -> "${t.practiceCourse} · ${t.modeTitle(Mode.WRITE)}"
                            else -> "${t.errors} · ${t.modeTitle(Mode.WRITE)}"
                        },
                        onClose = { if (screen.kind == RunKind.LEARN || screen.kind == RunKind.PRACTICE) confirmExit = true else vm.back() },
                    )
                    is Screen.LearnResult -> LearnResultScreen(vm, speaker, screen)
                    is Screen.MarathonSetup -> MarathonSetupScreen(vm, screen.mode)
                    is Screen.MarathonResult -> MarathonResultScreen(vm, screen)
                    is Screen.Errors -> ErrorsScreen(vm, speaker, screen.mode)
                    is Screen.ErrorsResult -> ErrorsResultScreen(vm, screen)
                    Screen.Course -> CourseScreen(vm)
                    Screen.GrammarList -> GrammarListScreen(vm)
                    is Screen.GrammarDetail -> GrammarDetailScreen(vm, speaker, screen.id)
                    is Screen.Run -> RunScreen(vm, speaker, screen.kind, screen.id)
                    is Screen.RunResult -> RunResultScreen(vm, screen)
                    Screen.Collection -> CollectionScreen(vm, speaker)
                    is Screen.PracticeResult -> PracticeResultScreen(vm, speaker, screen)
                }

                if (confirmExit) AlertDialog(
                    onDismissRequest = { confirmExit = false },
                    title = { Text(t.exitTitle) },
                    text = { Text(t.exitText) },
                    confirmButton = { TextButton(onClick = { confirmExit = false; vm.back() }) { Text(t.exitConfirm) } },
                    dismissButton = { TextButton(onClick = { confirmExit = false }) { Text(t.stay) } },
                )

                if (vm.showDarkIntro) InfoDialog(
                    title = t.darkIntroTitle, text = t.darkIntro, button = t.next,
                    onConfirm = { vm.confirmDarkIntro() }, onDismiss = { vm.dismissDarkIntro() },
                )
            }
        }
    }
}
