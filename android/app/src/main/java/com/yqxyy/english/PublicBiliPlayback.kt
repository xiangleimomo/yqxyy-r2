package com.yqxyy.english

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** Public playback only: no account state, no private CC, no access escalation. */
internal object PublicBiliPlayback {
    data class Stream(val url: String, val quality: Int)
    val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .addInterceptor { chain ->
            val request = chain.request().newBuilder()
                .header("Referer", "https://www.bilibili.com/")
                .header("User-Agent", "Mozilla/5.0 (Linux; Android) AppleWebKit/537.36 Mobile Safari/537.36")
                .build()
            chain.proceed(request)
        }.build()

    private fun data(endpoint: String, params: Map<String,String>): JSONObject {
        val url = ("https://api.bilibili.com/" + endpoint).toHttpUrl().newBuilder()
        params.forEach { (key,value) -> url.addQueryParameter(key,value) }
        client.newCall(Request.Builder().url(url.build()).build()).execute().use { response ->
            if (!response.isSuccessful) throw IllegalStateException("B站公开接口 HTTP " + response.code)
            val body = response.body ?: throw IllegalStateException("无公开响应")
            val json = JSONObject(body.string())
            if(json.optInt("code",-1)!=0) throw IllegalStateException("平台未允许游客播放")
            return json.optJSONObject("data") ?: throw IllegalStateException("无公开视频数据")
        }
    }

    suspend fun resolve(bvid: String, part: Int): Stream = withContext(Dispatchers.IO) {
        require(Regex("BV[0-9A-Za-z]{10}").matches(bvid) && part in 1..10000)
        val info = data("x/web-interface/view", mapOf("bvid" to bvid))
        val pages=info.optJSONArray("pages")
        var cid=0L
        if(pages!=null) for(i in 0 until pages.length()){
            val page=pages.optJSONObject(i) ?: continue
            if(page.optInt("page")==part){cid=page.optLong("cid");break}
        }
        if(cid<=0 && part==1 && (pages==null || pages.length()==0)) cid=info.optLong("cid")
        require(cid>0) { "分P不存在" }
        val play=data("x/player/playurl", mapOf("bvid" to bvid,"cid" to cid.toString(),"qn" to "80","fnval" to "0","fnver" to "0","fourk" to "0","platform" to "html5"))
        val segments=play.optJSONArray("durl") ?: throw IllegalStateException("无游客MP4")
        require(segments.length()==1) { "不支持多段游客视频" }
        val raw=segments.getJSONObject(0).getString("url")
        val url=raw.toHttpUrl()
        require(url.isHttps && url.username.isEmpty() && url.password.isEmpty()) { "无有效HTTPS视频流" }
        Stream(url.toString(),play.optInt("quality",0))
    }
}
