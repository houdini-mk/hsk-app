package com.hsk.learn.logic

import kotlinx.serialization.Serializable
import kotlin.random.Random

/** Gespeicherter Marathon: alle Einträge der gewählten Stufen, falsche kommen am Ende wieder. */
@Serializable
data class MarathonState(
    val stages: List<String>,
    val order: List<Int>,
    val pos: Int,
    val wrong: List<Int>,
    val round: Int,
    val total: Int,
    val firstRoundErrors: Int,
) {
    val finished: Boolean get() = pos >= order.size && wrong.isEmpty()
    val currentId: Int? get() = order.getOrNull(pos)
}

object MarathonEngine {

    fun start(stages: List<String>, ids: List<Int>, rnd: Random = Random.Default): MarathonState {
        val order = ids.shuffled(rnd)
        return MarathonState(stages, order, 0, emptyList(), 1, order.size, 0)
    }

    fun answer(state: MarathonState, correct: Boolean, rnd: Random = Random.Default): MarathonState {
        val id = state.currentId ?: return state
        val wrong = if (correct) state.wrong else state.wrong + id
        val firstErr = state.firstRoundErrors + if (!correct && state.round == 1) 1 else 0
        val nextPos = state.pos + 1
        if (nextPos < state.order.size) return state.copy(pos = nextPos, wrong = wrong, firstRoundErrors = firstErr)
        return if (wrong.isEmpty()) state.copy(pos = nextPos, wrong = emptyList(), firstRoundErrors = firstErr)
        else state.copy(order = wrong.shuffled(rnd), pos = 0, wrong = emptyList(), round = state.round + 1, firstRoundErrors = firstErr)
    }
}
