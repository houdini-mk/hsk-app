package com.hsk.learn.ui

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.hsk.learn.data.Hanzi
import com.hsk.learn.data.Item
import com.hsk.learn.data.Lang
import com.hsk.learn.data.Mode
import com.hsk.learn.data.Progress
import com.hsk.learn.data.ProgressStore
import com.hsk.learn.data.Repository
import com.hsk.learn.data.levelKey
import com.hsk.learn.data.slot
import com.hsk.learn.data.stagesOf
import com.hsk.learn.data.Course
import com.hsk.learn.data.Lesson
import com.hsk.learn.logic.LessonBuilder
import com.hsk.learn.logic.LessonRun
import com.hsk.learn.logic.Srs
import com.hsk.learn.logic.SrsItem
import com.hsk.learn.logic.Step
import java.time.LocalDate
import com.hsk.learn.logic.CharStrokes
import com.hsk.learn.logic.LearningSession
import com.hsk.learn.logic.MarathonEngine
import com.hsk.learn.logic.MarathonState
import com.hsk.learn.logic.Pt
import com.hsk.learn.logic.Question
import com.hsk.learn.logic.QuestionFactory
import com.hsk.learn.logic.SessionStatus
import com.hsk.learn.logic.StrokeResult
import com.hsk.learn.logic.WriteSession
import com.hsk.learn.logic.typesFor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.random.Random

enum class RunKind { LEARN, MARATHON, ERRORS, PRACTICE }

sealed interface Screen {
    data object Home : Screen
    data class Stages(val mode: Mode) : Screen
    data class Levels(val mode: Mode, val stage: String) : Screen
    data class Preview(val mode: Mode, val stage: String, val level: Int) : Screen
    data class CharDetail(val charId: Int) : Screen
    data class Quiz(val mode: Mode, val kind: RunKind, val stage: String = "", val level: Int = 0) : Screen
    data class Write(val kind: RunKind, val stage: String = "", val level: Int = 0) : Screen
    data class LearnResult(val mode: Mode, val stage: String, val level: Int, val passed: Boolean, val errors: Int, val wrong: List<Item>) : Screen
    data class MarathonSetup(val mode: Mode) : Screen
    data class MarathonResult(val mode: Mode, val total: Int, val firstRoundErrors: Int, val rounds: Int) : Screen
    data class Errors(val mode: Mode) : Screen
    data class ErrorsResult(val mode: Mode, val total: Int, val removed: Int, val left: Int) : Screen
    // Kurs (Busuu-Aufbau)
    data object Course : Screen
    data object GrammarList : Screen
    data class GrammarDetail(val id: String) : Screen
    data class Run(val kind: CourseRunKind, val id: String = "") : Screen
    data class RunResult(val kind: CourseRunKind, val id: String, val accuracy: Int, val learned: Int) : Screen
    // Sammlung und Übungsrunden aus dem Kurs
    data object Collection : Screen
    data class PracticeResult(val mode: Mode, val errors: Int, val wrong: List<Item>) : Screen
}

enum class CourseRunKind { LESSON, GRAMMAR, REVIEW }

/** Alles, was der Fragebildschirm braucht. */
data class QuizUi(
    val question: Question,
    val answered: Boolean,
    val selected: Int,
    val header: String,
    val progress: Float,
    val livesLeft: Int?,
    val note: String? = null,
)

class AppViewModel(app: Application) : AndroidViewModel(app) {

    private val store = ProgressStore(app)
    private val rnd = Random.Default

    /** Abgleich mit der Web-App (nur aktiv, wenn assets/firebase.json vorhanden ist). */
    val sync = com.hsk.learn.sync.SyncManager(app, store, viewModelScope)

    var repo by mutableStateOf<Repository?>(null); private set
    private var factory: QuestionFactory? = null

    var progress by mutableStateOf(Progress()); private set
    /** Design (dunkel/hell) – nur Farben. */
    val dark: Boolean get() = progress.darkMode
    /** Schwierigkeit – steuert Fragetypen, Schreiben aus dem Gedächtnis und eigenen Fortschritt. */
    val hard: Boolean get() = progress.hardMode
    val lang: Lang get() = progress.lang
    val s: S get() = strings(lang)
    val showPinyin: Boolean get() = progress.showPinyin
    val showTrad: Boolean get() = progress.showTrad

    var showDarkIntro by mutableStateOf(false); private set

    val stack = mutableStateListOf<Screen>(Screen.Home)
    val screen: Screen get() = stack.last()

    var quiz by mutableStateOf<QuizUi?>(null); private set

    init {
        viewModelScope.launch {
            val r = withContext(Dispatchers.IO) {
                val a = getApplication<Application>().assets
                fun read(n: String) = a.open(n).bufferedReader(Charsets.UTF_8).use { it.readText() }
                Repository.fromJson(read("words.json"), read("chars.json"), read("radicals.json"))
            }
            factory = QuestionFactory(r)
            val c = withContext(Dispatchers.IO) {
                Course.fromJson(getApplication<Application>().assets.open("course.json").bufferedReader(Charsets.UTF_8).use { it.readText() })
            }
            course = c
            builder = LessonBuilder(r, c, rnd)
            repo = r
        }
        viewModelScope.launch { store.progress.collect { progress = it } }
    }

    private fun slotOf(mode: Mode) = slot(mode, hard)

    // ---------------- Lernstand aus dem Kurs ----------------

    /** Was im Kurs gelernt wurde (abgeleitet aus erledigten Lektionen und Grammatik). */
    val learned: com.hsk.learn.logic.LearnedState
        get() = builder?.index?.state(progress.lessonsDone, progress.grammarDone) ?: com.hsk.learn.logic.LearnedState.EMPTY

    fun learnedItems(mode: Mode): List<Item> = builder?.index?.items(mode, learned).orEmpty()

    /** Bausteine eines Zeichens (für die Zeichen-Einführung im Kurs). */
    fun radicalsOf(c: Hanzi) = builder?.index?.radicalsOf(c).orEmpty()

    /** Schon gelernte Zeichen mit denselben Bausteinen (gruppiertes Lernen hilft beim Merken). */
    fun charFamily(c: Hanzi): List<Hanzi> {
        val idx = builder?.index ?: return emptyList()
        val mine = idx.radicalsOf(c).map { it.id }.toSet()
        if (mine.isEmpty()) return emptyList()
        val known = learned.chars
        return repo?.chars.orEmpty().filter { it.id != c.id && it.id in known && idx.radicalsOf(it).any { r -> r.id in mine } }.take(8)
    }

    // ---------------- Navigation ----------------

    fun push(sc: Screen) { stack.add(sc) }
    private fun replace(sc: Screen) { stack[stack.lastIndex] = sc }

    fun back() {
        autoNextJob?.cancel()
        if (stack.size > 1) stack.removeAt(stack.lastIndex)
        if (screen !is Screen.Quiz) quiz = null
        if (screen !is Screen.Run) run = null
    }

    private fun popTo(predicate: (Screen) -> Boolean, fallback: Screen) {
        autoNextJob?.cancel()
        quiz = null
        val i = stack.indexOfLast(predicate)
        if (i >= 0) { while (stack.size > i + 1) stack.removeAt(stack.lastIndex) }
        else { while (stack.size > 1) stack.removeAt(stack.lastIndex); stack.add(fallback) }
    }

    fun goHome() = popTo({ it is Screen.Home }, Screen.Home)
    fun backToLevels(mode: Mode, stage: String) = popTo({ it is Screen.Levels && it.mode == mode && it.stage == stage }, Screen.Levels(mode, stage))
    fun openMarathonSetup(mode: Mode) = popTo({ it is Screen.MarathonSetup && it.mode == mode }, Screen.MarathonSetup(mode))
    fun openErrorsHome(mode: Mode) = popTo({ it is Screen.Errors && it.mode == mode }, Screen.Errors(mode))

    // ---------------- Einstellungen ----------------

    fun setDarkTheme(v: Boolean) { viewModelScope.launch { store.setDarkMode(v) } }

    /** Schwerer Modus an/aus; beim ersten Einschalten erklären. */
    fun toggleHard() {
        if (!hard && !progress.darkIntroShown) { showDarkIntro = true; return }
        viewModelScope.launch { store.setHardMode(!hard) }
    }

    fun confirmDarkIntro() {
        showDarkIntro = false
        viewModelScope.launch { store.setDarkIntroShown(); store.setHardMode(true) }
    }

    fun dismissDarkIntro() { showDarkIntro = false }
    fun setLang(l: Lang) { viewModelScope.launch { store.setLang(l) } }
    fun setShowPinyin(v: Boolean) { viewModelScope.launch { store.setShowPinyin(v) } }
    fun setShowTrad(v: Boolean) { viewModelScope.launch { store.setShowTrad(v) } }

    fun isPassed(mode: Mode, stage: String, level: Int) = levelKey(stage, level) in progress.passed(mode, hard)

    fun passedCount(mode: Mode, stage: String): Int {
        val r = repo ?: return 0
        return (1..r.levelCount(mode, stage)).count { isPassed(mode, stage, it) }
    }

    /** Stufe direkt öffnen, wenn ein Modus nur eine Stufe hat (Bausteine). */
    fun openMode(mode: Mode) {
        val st = stagesOf(mode)
        if (st.size == 1) push(Screen.Levels(mode, st[0])) else push(Screen.Stages(mode))
    }

    private fun buildQuestion(item: Item, mode: Mode): Question {
        val types = typesFor(mode, hard)
        return factory!!.build(item, types.random(rnd), rnd, lang)
    }

    // ---------------- Lernen (Multiple Choice) ----------------

    private var session: LearningSession? = null
    private var sessionMode: Mode = Mode.WORDS

    fun startLevel(mode: Mode, stage: String, level: Int) {
        if (mode == Mode.WRITE) { startWriteLevel(stage, level); return }
        val r = repo ?: return
        val f = factory ?: return
        sessionMode = mode
        session = LearningSession(
            r.levelItems(mode, stage, level), r.reviewPool(mode, stage, level), typesFor(mode, hard),
            { item, type -> f.build(item, type, rnd, lang) }, rnd,
        )
        val target = Screen.Quiz(mode, RunKind.LEARN, stage, level)
        if (screen is Screen.Preview || screen is Screen.LearnResult) replace(target) else push(target)
        refreshLearnUi()
    }

    private fun refreshLearnUi() {
        val ss = session ?: return
        quiz = QuizUi(
            question = ss.current, answered = ss.answered, selected = ss.selectedIndex,
            header = s.questionOf(ss.index + 1, ss.total),
            progress = (ss.index + if (ss.answered) 1 else 0).toFloat() / ss.total,
            livesLeft = (LearningSession.MAX_ERRORS - ss.errors).coerceAtLeast(0),
            note = if (ss.doomed) s.levelFailedNote else null,
        )
    }

    private fun answerLearn(i: Int) {
        val ss = session ?: return
        if (ss.answered || ss.status != SessionStatus.IN_PROGRESS) return
        val correct = ss.answer(i)
        if (!correct) recordError(sessionMode, ss.current.item.id)
        refreshLearnUi()
        if (correct) scheduleAutoNext()
    }

    private fun nextLearn() {
        val ss = session ?: return
        val sc = screen as? Screen.Quiz ?: return
        if (ss.status == SessionStatus.IN_PROGRESS) ss.next()
        if (sc.kind == RunKind.PRACTICE && ss.status != SessionStatus.IN_PROGRESS) { finishPractice(sc.mode, ss.errors, ss.wrongItems); return }
        when (ss.status) {
            SessionStatus.IN_PROGRESS -> refreshLearnUi()
            SessionStatus.PASSED -> { markPassed(sc.mode, sc.stage, sc.level); finishLearn(sc.mode, sc.stage, sc.level, true, ss.errors, ss.wrongItems) }
            SessionStatus.FAILED -> finishLearn(sc.mode, sc.stage, sc.level, false, ss.errors, ss.wrongItems)
        }
    }

    private fun finishPractice(mode: Mode, errors: Int, wrong: List<Item>) {
        quiz = null
        session = null
        write = null
        replace(Screen.PracticeResult(mode, errors, wrong.toList()))
    }

    /** Gemischte Übungsrunde mit allem, was der Kurs freigeschaltet hat. */
    fun startPractice(mode: Mode) {
        val items = learnedItems(mode).shuffled(rnd)
        if (items.isEmpty()) return
        val f = factory ?: return
        if (mode == Mode.WRITE) {
            writeKind = RunKind.PRACTICE
            write = WriteSession(items.filterIsInstance<Hanzi>().take(10), fromMemory = hard)
            writeTick++
            val target = Screen.Write(RunKind.PRACTICE)
            if (screen is Screen.PracticeResult) replace(target) else push(target)
            return
        }
        sessionMode = mode
        val pick = items.take(20)
        val rest = items.drop(20)
        session = LearningSession(pick, rest.ifEmpty { pick }, typesFor(mode, hard), { item, type -> f.build(item, type, rnd, lang) }, rnd)
        val target = Screen.Quiz(mode, RunKind.PRACTICE)
        if (screen is Screen.PracticeResult) replace(target) else push(target)
        refreshLearnUi()
    }

    private fun markPassed(mode: Mode, stage: String, level: Int) {
        val sl = slotOf(mode)
        viewModelScope.launch { store.markPassed(sl, levelKey(stage, level)) }
    }

    private fun finishLearn(mode: Mode, stage: String, level: Int, passed: Boolean, errors: Int, wrong: List<Item>) {
        quiz = null
        session = null
        write = null
        replace(Screen.LearnResult(mode, stage, level, passed, errors, wrong.toList()))
    }

    fun openNextLevel(mode: Mode, stage: String, level: Int) {
        val next = repo?.nextLevel(mode, stage, level) ?: return
        popTo({ it is Screen.Stages && it.mode == mode }, Screen.Stages(mode))
        push(Screen.Levels(mode, next.first))
        push(Screen.Preview(mode, next.first, next.second))
    }

    // ---------------- Marathon ----------------

    private var marathon: MarathonState? = null
    private var marathonMode: Mode = Mode.WORDS
    private var marathonQuestion: Question? = null
    private var marathonAnswered = false
    private var marathonSelected = -1
    private var marathonAfter: MarathonState? = null

    fun startMarathon(mode: Mode, stages: List<String>, onlyLearned: Boolean = false) {
        val r = repo ?: return
        val known = if (onlyLearned) learnedItems(mode).map { it.id }.toSet() else null
        val ids = stages.flatMap { st -> r.stageItems(mode, st).map { it.id } }.filter { known == null || it in known }
        val st = MarathonEngine.start(stages, ids, rnd)
        val sl = slotOf(mode)
        viewModelScope.launch { store.saveMarathon(sl, st) }
        openMarathon(mode, st)
    }

    fun continueMarathon(mode: Mode) { progress.marathon(mode, hard)?.let { openMarathon(mode, it) } }

    fun resetMarathon(mode: Mode) {
        val sl = slotOf(mode)
        viewModelScope.launch { store.saveMarathon(sl, null) }
    }

    private fun openMarathon(mode: Mode, st: MarathonState) {
        marathonMode = mode
        marathon = st
        buildMarathonQuestion()
        val target = Screen.Quiz(mode, RunKind.MARATHON)
        if (screen is Screen.MarathonResult) replace(target) else push(target)
        refreshMarathonUi()
    }

    private fun buildMarathonQuestion() {
        val st = marathon ?: return
        val item = st.currentId?.let { repo?.item(it) } ?: return
        marathonQuestion = buildQuestion(item, marathonMode)
        marathonAnswered = false
        marathonSelected = -1
    }

    private fun refreshMarathonUi() {
        val st = marathon ?: return
        val q = marathonQuestion ?: return
        quiz = QuizUi(
            question = q, answered = marathonAnswered, selected = marathonSelected,
            header = if (st.round == 1) s.questionOf(st.pos + 1, st.order.size) else s.reviewHeader(st.round, st.pos + 1, st.order.size),
            progress = (st.pos + if (marathonAnswered) 1 else 0).toFloat() / st.order.size, livesLeft = null,
        )
    }

    private fun answerMarathon(i: Int) {
        val st = marathon ?: return
        val q = marathonQuestion ?: return
        if (marathonAnswered) return
        marathonAnswered = true
        marathonSelected = i
        val correct = i == q.correctIndex
        if (!correct) recordError(marathonMode, q.item.id)
        val newState = MarathonEngine.answer(st, correct, rnd)
        marathonAfter = newState
        val sl = slotOf(marathonMode)
        viewModelScope.launch { store.saveMarathon(sl, newState) }
        refreshMarathonUi()
        if (correct) scheduleAutoNext()
    }

    private fun nextMarathon() {
        val after = marathonAfter ?: return
        marathonAfter = null
        marathon = after
        if (after.finished) {
            quiz = null
            marathon = null
            replace(Screen.MarathonResult(marathonMode, after.total, after.firstRoundErrors, after.round))
            return
        }
        buildMarathonQuestion()
        refreshMarathonUi()
    }

    // ---------------- Fehler ----------------

    /** In diesem Lauf entfernte IDs (DataStore schreibt asynchron). */
    private val errRemovedIds = mutableMapOf<String, MutableSet<Int>>()

    private fun recordError(mode: Mode, id: Int) {
        val sl = slotOf(mode)
        errRemovedIds[sl]?.remove(id)
        viewModelScope.launch { store.addError(sl, id) }
    }

    private fun removeError(mode: Mode, id: Int) {
        val sl = slotOf(mode)
        errRemovedIds.getOrPut(sl) { mutableSetOf() } += id
        viewModelScope.launch { store.removeError(sl, id) }
    }

    fun errorItems(mode: Mode): List<Item> {
        val r = repo ?: return emptyList()
        val removed = errRemovedIds[slotOf(mode)].orEmpty()
        return progress.errors(mode, hard).filter { it !in removed }.mapNotNull { r.item(it) }.sortedBy { it.id }
    }

    private var errMode: Mode = Mode.WORDS
    private var errOrder: List<Item> = emptyList()
    private var errPos = 0
    private var errRemoved = 0
    private var errQuestion: Question? = null
    private var errAnswered = false
    private var errSelected = -1

    fun startErrors(mode: Mode) {
        val items = errorItems(mode).shuffled(rnd)
        if (items.isEmpty()) return
        errMode = mode
        errOrder = items
        errPos = 0
        errRemoved = 0
        if (mode == Mode.WRITE) { startWriteErrors(items.filterIsInstance<Hanzi>()); return }
        buildErrQuestion()
        val target = Screen.Quiz(mode, RunKind.ERRORS)
        if (screen is Screen.ErrorsResult) replace(target) else push(target)
        refreshErrUi()
    }

    private fun buildErrQuestion() {
        errQuestion = buildQuestion(errOrder[errPos], errMode)
        errAnswered = false
        errSelected = -1
    }

    private fun refreshErrUi() {
        val q = errQuestion ?: return
        quiz = QuizUi(
            question = q, answered = errAnswered, selected = errSelected,
            header = s.errorsHeader(errPos + 1, errOrder.size, errRemoved),
            progress = (errPos + if (errAnswered) 1 else 0).toFloat() / errOrder.size, livesLeft = null,
        )
    }

    private fun answerErrors(i: Int) {
        val q = errQuestion ?: return
        if (errAnswered) return
        errAnswered = true
        errSelected = i
        if (i == q.correctIndex) { errRemoved++; removeError(errMode, q.item.id); scheduleAutoNext() }
        refreshErrUi()
    }

    private fun nextErrors() {
        if (!errAnswered) return
        if (errPos + 1 >= errOrder.size) {
            quiz = null
            replace(Screen.ErrorsResult(errMode, errOrder.size, errRemoved, errOrder.size - errRemoved))
            return
        }
        errPos++
        buildErrQuestion()
        refreshErrUi()
    }

    // ---------------- gemeinsam für den Fragebildschirm ----------------

    fun answer(i: Int) {
        val sc = screen as? Screen.Quiz ?: return
        when (sc.kind) {
            RunKind.LEARN, RunKind.PRACTICE -> answerLearn(i)
            RunKind.MARATHON -> answerMarathon(i)
            RunKind.ERRORS -> answerErrors(i)
        }
    }

    fun next() {
        autoNextJob?.cancel()
        val sc = screen as? Screen.Quiz ?: return
        when (sc.kind) {
            RunKind.LEARN, RunKind.PRACTICE -> nextLearn()
            RunKind.MARATHON -> nextMarathon()
            RunKind.ERRORS -> nextErrors()
        }
    }

    private var autoNextJob: Job? = null

    private fun scheduleAutoNext() {
        autoNextJob?.cancel()
        autoNextJob = viewModelScope.launch {
            // Bei Hörfragen etwas länger, damit man die Lösung noch lesen kann.
            delay(if (quiz?.question?.type?.audioOnly == true) 1300 else 800)
            next()
        }
    }

    // ---------------- Strichdaten ----------------

    private val strokeCache = HashMap<String, CharStrokes>()

    suspend fun strokes(c: String): CharStrokes? {
        strokeCache[c]?.let { return it }
        val cs = withContext(Dispatchers.IO) {
            runCatching {
                val name = "strokes/%x.json".format(c.codePointAt(0))
                CharStrokes.parse(getApplication<Application>().assets.open(name).bufferedReader(Charsets.UTF_8).use { it.readText() })
            }.getOrNull()
        }
        if (cs != null) strokeCache[c] = cs
        return cs
    }

    // ---------------- Kurs, Grammatik-Trainer, Wiederholung ----------------

    var course by mutableStateOf<Course?>(null); private set
    private var builder: LessonBuilder? = null
    var run by mutableStateOf<LessonRun?>(null); private set
    var runTick by mutableIntStateOf(0); private set
    private var runKind = CourseRunKind.LESSON
    private var runId = ""

    fun today(): Long = LocalDate.now().toEpochDay()

    fun dueKeys(): List<String> = Srs.due(progress.srs.values, today()).map { it.key }

    fun nextLesson(): Lesson? = course?.nextLesson(progress.lessonsDone)

    fun startLesson(id: String) {
        val c = course ?: return
        val l = c.lessonById[id] ?: return
        val b = builder ?: return
        startRun(CourseRunKind.LESSON, id, b.lesson(l, lang))
    }

    fun startGrammar(id: String) {
        val g = course?.grammarById?.get(id) ?: return
        val b = builder ?: return
        startRun(CourseRunKind.GRAMMAR, id, b.grammarPractice(g))
    }

    /** Grammatik-Trainer: gemischte Runde aus der im Kurs gelernten Grammatik. */
    fun startGrammarMix() {
        val b = builder ?: return
        val ids = learned.grammar.toList().shuffled(rnd).take(10)
        if (ids.isEmpty()) return
        startRun(CourseRunKind.REVIEW, "grammar", b.review(ids.map { "g:$it" }, lang).shuffled(rnd))
    }

    fun startReview() {
        val b = builder ?: return
        val keys = dueKeys().take(Srs.SESSION_SIZE)
        if (keys.isEmpty()) return
        startRun(CourseRunKind.REVIEW, "", b.review(keys, lang).shuffled(rnd))
    }

    private fun startRun(kind: CourseRunKind, id: String, steps: List<Step>) {
        runKind = kind
        runId = id
        run = LessonRun(steps)
        runTick++
        val target = Screen.Run(kind, id)
        if (screen is Screen.RunResult || screen is Screen.GrammarDetail) replace(target) else push(target)
    }

    /** Antwort auf eine bewertete Übung. */
    fun runAnswer(correct: Boolean) { run?.answer(correct); runTick++ }

    fun runNext() {
        val r = run ?: return
        r.next()
        runTick++
        if (r.finished) finishRun(r)
    }

    private fun finishRun(r: LessonRun) {
        val today = today()
        val updates = mutableListOf<SrsItem>()
        // Ergebnisse der Übungen auf bestehende Einträge anwenden
        r.srsResults.forEach { (key, ok) ->
            val existing = progress.srs[key]
            updates += if (existing != null) Srs.answer(existing, ok, today) else if (runKind != CourseRunKind.REVIEW) Srs.learned(key, today) else return@forEach
        }
        var learned = 0
        when (runKind) {
            CourseRunKind.LESSON -> {
                val l = course?.lessonById?.get(runId)
                // Alle neuen Wörter und Grammatik der Lektion kommen in die Wiederholung
                val keys = if (l != null) builder?.lessonKeys(l).orEmpty() else emptyList()
                keys.filter { it !in progress.srs && updates.none { u -> u.key == it } }.forEach { updates += Srs.learned(it, today) }
                learned = keys.size
                viewModelScope.launch { store.markLessonDone(runId) }
            }
            CourseRunKind.GRAMMAR -> {
                if ("g:$runId" !in progress.srs && updates.none { it.key == "g:$runId" }) updates += Srs.learned("g:$runId", today)
                learned = 1
                viewModelScope.launch { store.markGrammarDone(runId) }
            }
            CourseRunKind.REVIEW -> learned = r.srsResults.size
        }
        viewModelScope.launch { store.putSrs(updates) }
        run = null
        replace(Screen.RunResult(runKind, runId, r.accuracy, learned))
    }

    fun openCourse() = popTo({ it is Screen.Course }, Screen.Course)
    fun openGrammarList() = popTo({ it is Screen.GrammarList }, Screen.GrammarList)

    // ---------------- Schreiben ----------------

    var write by mutableStateOf<WriteSession?>(null); private set
    /** Zähler, damit Compose nach Änderungen an der (veränderlichen) Sitzung neu zeichnet. */
    var writeTick by mutableIntStateOf(0); private set
    private var writeKind = RunKind.LEARN
    private var writeStage = ""
    private var writeLevel = 0

    private fun startWriteLevel(stage: String, level: Int) {
        val r = repo ?: return
        writeKind = RunKind.LEARN
        writeStage = stage
        writeLevel = level
        write = WriteSession(r.levelItems(Mode.WRITE, stage, level).filterIsInstance<Hanzi>(), fromMemory = hard)
        writeTick++
        val target = Screen.Write(RunKind.LEARN, stage, level)
        if (screen is Screen.Preview || screen is Screen.LearnResult) replace(target) else push(target)
    }

    private fun startWriteErrors(items: List<Hanzi>) {
        writeKind = RunKind.ERRORS
        write = WriteSession(items, fromMemory = hard)
        writeTick++
        val target = Screen.Write(RunKind.ERRORS)
        if (screen is Screen.ErrorsResult) replace(target) else push(target)
    }

    /** Ergebnis eines gezeichneten Strichs (für kurzes Feedback in der Oberfläche). */
    fun onUserStroke(points: List<Pt>, strokes: CharStrokes): StrokeResult {
        val w = write ?: return StrokeResult.CHAR_DONE
        val res = w.onStroke(points, strokes)
        if (res == StrokeResult.CHAR_DONE) {
            if (writeKind == RunKind.ERRORS) {
                if (w.currentWasWrong) recordError(Mode.WRITE, w.current.id) else { errRemoved++; removeError(Mode.WRITE, w.current.id) }
            } else if (w.currentWasWrong) recordError(Mode.WRITE, w.current.id)
        }
        writeTick++
        return res
    }

    fun writeHint() { write?.useHint(); writeTick++ }
    fun writeRestartChar() { write?.restartChar(); writeTick++ }

    fun writeNext() {
        val w = write ?: return
        w.next()
        writeTick++
        if (w.status == SessionStatus.IN_PROGRESS) return
        if (writeKind == RunKind.ERRORS) {
            write = null
            replace(Screen.ErrorsResult(Mode.WRITE, w.total, errRemoved, w.total - errRemoved))
            return
        }
        if (writeKind == RunKind.PRACTICE) { finishPractice(Mode.WRITE, w.errors, w.wrongItems); return }
        if (w.status == SessionStatus.PASSED) markPassed(Mode.WRITE, writeStage, writeLevel)
        finishLearn(Mode.WRITE, writeStage, writeLevel, w.status == SessionStatus.PASSED, w.errors, w.wrongItems)
    }
}
