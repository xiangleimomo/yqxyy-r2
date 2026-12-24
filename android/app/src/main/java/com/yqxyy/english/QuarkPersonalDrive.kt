package com.yqxyy.english

import android.app.Activity
import android.app.AlertDialog
import android.text.InputType
import android.widget.EditText
import android.widget.LinearLayout
import okhttp3.Credentials
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MediaType.Companion.toMediaType
import org.xmlpull.v1.XmlPullParser
import android.util.Xml
import java.io.StringReader
import java.text.Normalizer
import java.util.Locale
import java.util.concurrent.TimeUnit

/** Personal, read-only WebDAV mount of an authorized Quark account. No Quark
 * credentials/cookies, filenames or DAV URLs are sent to R2, Supabase or JS. */
internal class QuarkPersonalDrive(private val activity: Activity) {
    data class File(val url: HttpUrl, val name: String, val size: Long)
    data class Target(val id: String, val tmdb: Long, val zh: String, val en: String)
    data class Session(val root: HttpUrl, val user: String, val password: String) {
        fun contains(url: HttpUrl): Boolean = url.scheme == root.scheme &&
            url.host == root.host && url.port == root.port &&
            url.username.isEmpty() && url.password.isEmpty() && url.query == null &&
            url.fragment == null && url.encodedPath.startsWith(root.encodedPath) &&
            url.pathSegments.none { it.contains('/') || it.contains('\\') || it == "." || it == ".." }
        fun client(): OkHttpClient = OkHttpClient.Builder()
            .followRedirects(false).followSslRedirects(false)
            .connectTimeout(12, TimeUnit.SECONDS).readTimeout(20, TimeUnit.SECONDS).callTimeout(30, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                val req = chain.request()
                require(contains(req.url)) { "WebDAV 文件不在授权目录内" }
                chain.proceed(req.newBuilder().header("Authorization", Credentials.basic(user, password)).build())
            }.build()
    }
    data class Selection(val session: Session, val file: File)
    private var session: Session? = null
    private val bindings = mutableMapOf<String, File>()
    private var dialog: AlertDialog? = null

    fun closeDialog() { dialog?.dismiss(); dialog = null }
    fun clear() { closeDialog(); session = null; bindings.clear() }

    fun configure(force: Boolean, onCancel: () -> Unit, onReady: (Session) -> Unit) {
        if (!force) session?.let { onReady(it); return }
        closeDialog()
        val box = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (activity.resources.displayMetrics.density * 20).toInt()
            setPadding(pad, 0, pad, 0)
        }
        fun input(hintText: String, type: Int) = EditText(activity).apply {
            hint = hintText; inputType = type; setSingleLine(true); box.addView(this)
        }
        val root = input("HTTPS WebDAV 夸克资源目录（以 / 结尾）", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
        val user = input("WebDAV 只读用户名", InputType.TYPE_CLASS_TEXT)
        val password = input("WebDAV 密码（仅本次运行）", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        val d = AlertDialog.Builder(activity).setTitle("个人夸克网盘 · 实验")
            .setMessage("先在个人 OpenList 中授权挂载夸克网盘，开启只读 WebDAV。请填其 HTTPS 资源目录，而非夸克分享链接。")
            .setView(box).setNegativeButton("取消") { _, _ -> onCancel() }
            .setPositiveButton("连接", null).create()
        d.setOnCancelListener { onCancel() }
        d.setOnShowListener {
            d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val url = root.text.toString().trim().toHttpUrlOrNull()
                if (url == null || url.scheme != "https" || url.username.isNotEmpty() || url.password.isNotEmpty() ||
                    !url.encodedPath.endsWith("/") || url.query != null || url.fragment != null || user.text.isBlank() || password.text.isEmpty()) {
                    root.error = "需要 HTTPS 目录地址、用户名和密码"; return@setOnClickListener
                }
                val s = Session(url, user.text.toString(), password.text.toString())
                session = s; bindings.clear(); password.text.clear(); d.dismiss(); onReady(s)
            }
        }
        dialog = d; d.show()
    }

    /** Only scan the explicitly selected root; bounded breadth-first traversal. */
    fun scan(s: Session): List<File> {
        val http = s.client()
        val pending = ArrayDeque<HttpUrl>(); pending.add(s.root)
        val seen = mutableSetOf<HttpUrl>()
        val files = linkedMapOf<HttpUrl, File>()
        val deadline = System.nanoTime() + TimeUnit.MINUTES.toNanos(2)
        val body = """<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/></d:prop></d:propfind>"""
            .toRequestBody("application/xml; charset=utf-8".toMediaType())
        while (pending.isNotEmpty()) {
            require(System.nanoTime() < deadline) { "扫描超时，请缩小目录" }
            val dir = pending.removeFirst()
            if (!seen.add(dir)) continue
            require(seen.size <= 100) { "目录过多，请绑定更小的影片目录" }
            val req = Request.Builder().url(dir).header("Depth", "1").method("PROPFIND", body).build()
            http.newCall(req).execute().use { response ->
                require(response.code == 207) { "WebDAV 目录读取失败（HTTP ${response.code}）" }
                val source = response.body?.source() ?: error("空目录响应")
                require(!source.request(2_000_001)) { "目录响应过大，请缩小目录" }
                val xml = source.readUtf8()
                require(!xml.contains("<!DOCTYPE", true)) { "不安全的目录响应" }
                val parser = Xml.newPullParser()
                parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, true)
                parser.setInput(StringReader(xml))
                var href = ""; var size = -1L; var folder = false; var inRow = false
                var event = parser.eventType
                while (event != XmlPullParser.END_DOCUMENT) {
                    if (event == XmlPullParser.START_TAG && parser.namespace == "DAV:") {
                        when (parser.name) {
                            "response" -> { href = ""; size = -1; folder = false; inRow = true }
                            "href" -> if (inRow) href = parser.nextText()
                            "collection" -> if (inRow) folder = true
                            "getcontentlength" -> if (inRow) size = parser.nextText().trim().toLongOrNull() ?: -1
                        }
                    } else if (event == XmlPullParser.END_TAG && parser.namespace == "DAV:" && parser.name == "response") {
                        inRow = false
                        val url = if (href.isNotBlank()) dir.resolve(href) else null
                        if (url != null && s.contains(url) && url != dir) {
                            if (folder) {
                                val child = if (url.encodedPath.endsWith("/")) url else url.newBuilder().addPathSegment("").build()
                                if (child !in seen && child !in pending) pending.add(child)
                                require(pending.size <= 100) { "目录过多，请缩小范围" }
                            } else {
                                val name = url.pathSegments.lastOrNull().orEmpty()
                                if (isVideo(name)) files[url] = File(url, name, size)
                                require(files.size <= 3000) { "视频过多，请缩小范围" }
                            }
                        }
                    }
                    event = parser.next()
                }
            }
        }
        return files.values.toList()
    }

    fun choose(s: Session, target: Target, files: List<File>, onCancel: () -> Unit, onReady: (Selection) -> Unit) {
        val candidates = files.filter { score(target, it.name) > 0 }.sortedByDescending { score(target, it.name) }
        val previous = bindings[target.id]
        val cached = files.firstOrNull { it == previous && it.size > 0 }
        if (cached != null) {
            onReady(Selection(s, cached)); return
        }
        val rows = candidates.ifEmpty { files }.take(120)
        if (rows.isEmpty()) {
            dialog = AlertDialog.Builder(activity).setTitle("没有找到视频").setMessage("授权目录内没有 MP4、MKV、WebM 或 MOV 文件。")
                .setPositiveButton("返回") { _, _ -> onCancel() }.setOnCancelListener { onCancel() }.show(); return
        }
        val labels = rows.map { f -> f.url.pathSegments.dropLast(1).takeLast(2).joinToString("/") + "/" + f.name +
            if (f.size > 0) " · " + String.format(Locale.ROOT, "%.2f GB", f.size / 1e9) else "" }.toTypedArray()
        var chosen = 0
        dialog = AlertDialog.Builder(activity)
            .setTitle(if (candidates.isEmpty()) "未自动匹配，手动选择" else "确认匹配 · " + target.zh.ifBlank { target.en })
            .setSingleChoiceItems(labels, 0) { _, which -> chosen = which }
            .setPositiveButton("确认同版本并播放") { _, _ ->
                val file = rows[chosen]; bindings[target.id] = file; onReady(Selection(s, file))
            }.setNegativeButton("取消") { _, _ -> onCancel() }.setOnCancelListener { onCancel() }.show()
    }
    fun checkRange(sel: Selection) {
        val r = Request.Builder().url(sel.file.url).header("Range", "bytes=0-0").get().build()
        sel.session.client().newCall(r).execute().use { res ->
            require(res.code == 206 && res.header("Content-Range").orEmpty().startsWith("bytes 0-0/")) {
                "此网盘线路不支持可验证的 Range 跳转（HTTP ${res.code}）"
            }
        }
    }

    companion object {
        fun isVideo(name: String): Boolean = name.substringAfterLast('.', "").lowercase(Locale.ROOT) in setOf("mp4","mkv","webm","mov")
        private fun norm(s: String) = Normalizer.normalize(s, Normalizer.Form.NFKC).lowercase(Locale.ROOT)
            .replace(Regex("[^\\p{L}\\p{N}]"), "")
        fun score(t: Target, name: String): Int {
            if (!isVideo(name)) return 0
            val base = name.substringBeforeLast('.')
            if (Regex("(?i)(trailer|sample|预告|花絮|片段|解说)").containsMatchIn(base)) return 0
            val ids = Regex("(?i)(?:^|[^a-z0-9])tmdb[ _-]*(\\d+)(?!\\d)").findAll(base).map { it.groupValues[1].toLongOrNull() }.toList()
            if (ids.isNotEmpty()) return if (t.tmdb > 0 && ids.distinct() == listOf(t.tmdb)) 100 else 0
            val title = norm(base)
            val names = listOf(t.zh, t.en).map(::norm).filter { it.length >= 3 }
            if (names.any { title == it }) return 80
            if (names.any { title.contains(it) }) return 50
            return 0
        }
    }
}
