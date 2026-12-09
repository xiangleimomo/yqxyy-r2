package com.bilibili.pure

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.PersistableBundle
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.CookieManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast

/**
 * Local diagnostics for normally accessible, authorized web media.
 * Observes request URLs only; never injects scripts, modifies requests, collects
 * headers/cookies, defeats access controls, or uploads the results.
 */
class MediaDiagnosticsActivity : Activity() {
    private lateinit var browser: WebView
    private lateinit var address: EditText
    private lateinit var status: TextView
    private lateinit var results: LinearLayout
    private val seen = linkedSetOf<String>()
    @Volatile private var generation = 0
    private var closed = false
    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()
    private fun text(s: String) = TextView(this).apply { text = s; setPadding(dp(8),dp(4),dp(8),dp(4)) }
    private fun button(s: String, action: () -> Unit) = Button(this).apply {
        text = s
        setOnClickListener { action() }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val top = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        top.addView(button("返回") { finish() })
        top.addView(text("动态媒体地址检测"), LinearLayout.LayoutParams(0, -2, 1f))
        root.addView(top)
        address = EditText(this).apply {
            hint = "输入 HTTPS 视频网页地址"
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI
            isSingleLine = true
        }
        root.addView(address, LinearLayout.LayoutParams(-1,-2))
        val controls = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        controls.addView(button("打开网页 / 重新检测") { startPage() }, LinearLayout.LayoutParams(0,-2,1f))
        controls.addView(button("清空") { resetResults(); status.text = "已清空，继续正常播放以检测请求。" })
        root.addView(controls)
        status = text("仅检测获准访问的媒体。请打开网页并手动播放；检测结果不上传。")
        root.addView(status)
        browser = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.mediaPlaybackRequiresUserGesture = true
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) { request.deny() }
            }
            setDownloadListener { _, _, _, _, _ -> status.text = "下载请求未执行；这里只检测播放地址。" }
        }
        root.addView(browser, LinearLayout.LayoutParams(-1,0,3f))
        root.addView(text("检测结果（点击一项复制地址，最多 30 条）"))
        results = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val scroll = ScrollView(this).apply { addView(results) }
        root.addView(scroll, LinearLayout.LayoutParams(-1,0,2f))
        setContentView(root)
    }

    private fun resetResults() {
        seen.clear()
        results.removeAllViews()
    }

    private fun startPage() {
        val raw = address.text.toString().trim()
        if (MediaAddressPolicy.httpsUri(raw) == null) {
            status.text = "请输入有效 HTTPS 网页地址。"
            return
        }
        val session = ++generation
        browser.stopLoading()
        resetResults()
        status.text = "打开网页中。请在网页内正常点击播放。"
        browser.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                MediaAddressPolicy.httpsUri(request.url.toString()) == null

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                if (request.method.equals("GET", ignoreCase = true)) {
                    val rawUrl = request.url.toString()
                    val kind = MediaAddressPolicy.kind(rawUrl)
                    if (kind != null) runOnUiThread {
                        if (!closed && session == generation) addResult(kind, rawUrl)
                    }
                }
                // Leave the original request and playback entirely unchanged.
                return null
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame && session == generation)
                    status.text = "网页加载失败（${error.errorCode}）。请检查网络或源站可用性。"
            }

            override fun onPageFinished(view: WebView, url: String) {
                if (session == generation && seen.isEmpty())
                    status.text = "网页已加载，请手动播放。若没有结果，可能使用了其他媒体格式、重定向或不可见请求。"
            }
        }
        // A direct authorized HTTPS manifest input can also be classified,
        // without making a second network request or claiming it is playable.
        MediaAddressPolicy.kind(raw)?.let { addResult(it, raw) }
        browser.loadUrl(raw)
    }

    private fun addResult(kind: String, raw: String) {
        if (seen.size >= 30 || !seen.add(raw)) return
        val row = button("$kind · ${MediaAddressPolicy.display(raw)}") {
            val clip = ClipData.newPlainText("媒体地址", raw)
            if (Build.VERSION.SDK_INT >= 33) {
                clip.description.extras = PersistableBundle().apply {
                    putBoolean("android.content.extra.IS_SENSITIVE", true)
                }
            }
            (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(clip)
            Toast.makeText(this, "已复制到本机剪贴板", Toast.LENGTH_SHORT).show()
        }
        row.isAllCaps = false
        results.addView(row, LinearLayout.LayoutParams(-1,-2))
        status.text = "已发现 ${seen.size} 条候选地址（未验证有效性或播放权限）。"
    }

    override fun onDestroy() {
        closed = true
        generation++
        browser.stopLoading()
        (browser.parent as? ViewGroup)?.removeView(browser)
        browser.destroy()
        seen.clear()
        super.onDestroy()
    }
}
