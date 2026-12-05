package com.hsk.learn.sync

import org.json.JSONArray
import org.json.JSONObject

/** Umwandlung zwischen JSON (Web-Oberfläche) und den Werten, die Firestore kennt. */
object Json {

    fun write(value: Any?): String = wrap(value).toString()

    private fun wrap(v: Any?): Any = when (v) {
        null -> JSONObject.NULL
        is Map<*, *> -> JSONObject().also { o -> v.forEach { (k, x) -> o.put(k.toString(), wrap(x)) } }
        is List<*> -> JSONArray().also { a -> v.forEach { a.put(wrap(it)) } }
        else -> v
    }

    fun readObject(text: String): Map<String, Any?> = unwrapObject(JSONObject(text))

    private fun unwrapObject(o: JSONObject): Map<String, Any?> =
        o.keys().asSequence().associateWith { unwrap(o.get(it)) }

    private fun unwrap(v: Any?): Any? = when (v) {
        null, JSONObject.NULL -> null
        is JSONObject -> unwrapObject(v)
        is JSONArray -> (0 until v.length()).map { unwrap(v.get(it)) }
        else -> v
    }

    /**
     * Vergleichsform, unabhängig von Schlüsselreihenfolge und Zahlentyp
     * (Firestore liefert Long/Double, JSON Int/Long/Double).
     */
    fun canonical(v: Any?): String = when (v) {
        null -> "null"
        is Map<*, *> -> v.entries.sortedBy { it.key.toString() }.joinToString(",", "{", "}") { "${it.key}:${canonical(it.value)}" }
        is List<*> -> v.joinToString(",", "[", "]") { canonical(it) }
        is Number -> v.toDouble().let { if (it == Math.floor(it) && !it.isInfinite()) it.toLong().toString() else it.toString() }
        is String -> "\"$v\""
        else -> v.toString()
    }
}
