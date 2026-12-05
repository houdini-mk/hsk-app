package com.hsk.learn

import android.content.res.AssetManager
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader

/**
 * Liefert die Oberfläche aus den App-Dateien mit denselben Pfaden wie auf der Webseite:
 * 'data/…' sind die Lerndaten (Assets-Wurzel), alles andere kommt aus 'web/'.
 */
class AppFiles(private val assets: AssetManager) : WebViewAssetLoader.PathHandler {

    override fun handle(path: String): WebResourceResponse {
        val file = path.ifEmpty { "index.html" }
        val asset = if (file.startsWith("data/")) file.removePrefix("data/") else "web/$file"
        val stream = if (asset.contains("..") || asset == "firebase.json") null else runCatching { assets.open(asset) }.getOrNull()
        return if (stream == null) {
            WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), "".byteInputStream())
        } else {
            val type = mimeOf(file)
            WebResourceResponse(type, if (type.startsWith("audio/") || type.startsWith("image/png")) null else "utf-8", stream)
        }
    }

    private fun mimeOf(file: String): String = when (file.substringAfterLast('.')) {
        "html" -> "text/html"
        "js" -> "text/javascript"
        "css" -> "text/css"
        "json", "webmanifest" -> "application/json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "mp3" -> "audio/mpeg"
        else -> "application/octet-stream"
    }
}
