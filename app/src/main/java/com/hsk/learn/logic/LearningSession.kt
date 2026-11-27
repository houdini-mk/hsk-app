package com.hsk.learn.logic

import com.hsk.learn.data.Item
import kotlin.random.Random

enum class SessionStatus { IN_PROGRESS, PASSED, FAILED }

/**
 * Ein Level im Modus „Lernen“ (Regeln wie in der Oxford-App):
 * 20 neue Einträge + 5 Wiederholungen. Der 1. und 2. Fehler fügen je 5 Wiederholungen hinzu,
 * ab dem 3. Fehler ist das Level nicht bestanden, wird aber zu Ende gespielt.
 *
 * @param types Fragetypen; bei mehreren werden sie gleichmäßig verteilt.
 * @param build baut die Frage für einen Eintrag und Typ.
 */
class LearningSession(
    val levelItems: List<Item>,
    private val reviewPool: List<Item>,
    private val types: List<QType>,
    private val build: (Item, QType) -> Question,
    private val rnd: Random = Random.Default,
) {
    companion object {
        const val BASE_REVIEW = 5
        const val EXTRA_PER_ERROR = 5
        const val MAX_ERRORS = 3
    }

    val queue: MutableList<Question> = mutableListOf()
    var index: Int = 0; private set
    var errors: Int = 0; private set
    var status: SessionStatus = SessionStatus.IN_PROGRESS; private set
    var answered: Boolean = false; private set
    var selectedIndex: Int = -1; private set
    val wrongItems: MutableList<Item> = mutableListOf()

    private val usedIds = mutableSetOf<Int>()

    init {
        val base = (levelItems + pickReview(BASE_REVIEW)).shuffled(rnd)
        val typeList = List(base.size) { types[it % types.size] }.shuffled(rnd)
        base.forEachIndexed { i, it -> queue += build(it, typeList[i]) }
        usedIds += base.map { it.id }
    }

    val current: Question get() = queue[index]
    val total: Int get() = queue.size
    val doomed: Boolean get() = errors >= MAX_ERRORS

    fun answer(optionIndex: Int): Boolean {
        check(status == SessionStatus.IN_PROGRESS && !answered)
        answered = true
        selectedIndex = optionIndex
        val q = current
        val correct = optionIndex == q.correctIndex
        if (!correct) {
            errors++
            if (wrongItems.none { it.id == q.item.id }) wrongItems += q.item
            if (errors < MAX_ERRORS) addExtra(EXTRA_PER_ERROR)
        }
        return correct
    }

    fun next() {
        if (status != SessionStatus.IN_PROGRESS) return
        check(answered)
        answered = false
        selectedIndex = -1
        if (index + 1 >= queue.size) {
            status = if (errors >= MAX_ERRORS) SessionStatus.FAILED else SessionStatus.PASSED
        } else index++
    }

    private fun addExtra(n: Int) {
        pickReview(n).forEach {
            queue += build(it, types.random(rnd))
            usedIds += it.id
        }
    }

    /** n Einträge aus dem Wiederholungspool: zuerst unbenutzte, sonst beliebige, notfalls aus dem Level. */
    private fun pickReview(n: Int): List<Item> {
        val result = mutableListOf<Item>()
        result += reviewPool.filter { it.id !in usedIds }.shuffled(rnd).take(n)
        if (result.size < n && reviewPool.isNotEmpty()) {
            val chosen = result.map { it.id }.toSet()
            result += reviewPool.filter { it.id !in chosen }.shuffled(rnd).take(n - result.size)
            while (result.size < n) result += reviewPool.random(rnd)
        }
        while (result.size < n) result += levelItems.shuffled(rnd).take(n - result.size)
        return result
    }
}
