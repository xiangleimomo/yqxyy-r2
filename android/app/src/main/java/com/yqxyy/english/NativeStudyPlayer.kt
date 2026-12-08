package com.yqxyy.english

import android.app.Activity
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.PlaybackException
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.ProgressiveMediaSource
import androidx.media3.exoplayer.source.MergingMediaSource
import androidx.media3.ui.PlayerView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.bilibili.pure.data.api.BilibiliApi
import com.bilibili.pure.data.repository.BilibiliRepository
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

@UnstableApi
class NativeStudyPlayer(private val activity: Activity, private val browser: WebView, private val root: FrameLayout) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val handler = Handler(Looper.getMainLooper())
    private var player: ExoPlayer? = null
    private var view: PlayerView? = null
    private var reply: JavaScriptReplyProxy? = null
    private var task: Job? = null
    private var ccTask: Job? = null
    private var aid = 0L
    private var cid = 0L
    private var lastLayout = 0L
    private var generation = 0
    private var attached = false
    private var visibleAllowed = true
    private var lastRequest = 0L
    private var verified = false
    private var loginOpen = false
    private val repository by lazy { BilibiliRepository() }
    private val origin = Uri.parse(BuildConfig.APP_URL).let { "${it.scheme}://${it.authority}" }
    private fun trusted(): Boolean = browser.url?.let { val u=Uri.parse(it); "${u.scheme}://${u.authority}" == origin && u.fragment?.startsWith("/video-study/") == true } == true
    private fun emit(data: JSONObject) { try { reply?.postMessage(data.toString()) } catch (_: Exception) {} }
    private fun error(message: String) { emit(JSONObject().put("event","error").put("message",message)) }
    private val tick = object: Runnable {
        override fun run() {
            if (player != null && (!trusted() || (!loginOpen && visibleAllowed && android.os.SystemClock.elapsedRealtime()-lastLayout>3000))) close()
            player?.let { p -> emit(JSONObject().put("event","time").put("position",p.currentPosition).put("playing",p.isPlaying)) }
            if(attached) handler.postDelayed(this,150)
        }
    }
    fun attach() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(browser,"YQXStudyNative",setOf(origin)) { _, message, sourceOrigin, _, proxy ->
            if(sourceOrigin.toString().trimEnd('/') != origin || !trusted()) return@addWebMessageListener
            val raw=message.data ?: return@addWebMessageListener
            if(raw.length>2048)return@addWebMessageListener
            val d=try{JSONObject(raw)}catch(_:Exception){return@addWebMessageListener}
            when(d.optString("action")){
                "load" -> {
                    val bv=d.optString("bvid")
                    val part=d.optInt("part",1)
                    if(!Regex("BV[0-9A-Za-z]{10}").matches(bv)||part !in 1..10000)return@addWebMessageListener
                    val now=android.os.SystemClock.elapsedRealtime()
                    if(lastRequest!=0L&&now-lastRequest<1000)return@addWebMessageListener
                    lastRequest=now
                    close();reply=proxy;lastLayout=now;load(bv,part)
                }
                "layout" -> if(reply===proxy || player!=null){layout(d)}
                "login" -> if(reply!=null&&!loginOpen){player?.pause();loginOpen=true;activity.startActivityForResult(android.content.Intent(activity,BiliStudyLoginActivity::class.java),LOGIN_REQUEST)}
                "command" -> if(player!=null)command(d)
                "cc" -> if(player!=null)subtitles()
                "close" -> close()
            }
        }
        attached=true;handler.post(tick)
    }
    private fun load(bvid:String,part:Int) {
        val token=++generation
        val p=ExoPlayer.Builder(activity).build()
        player=p
        val v=activity.layoutInflater.inflate(R.layout.study_native_player,root,false) as PlayerView
        v.player=p;v.visibility=View.INVISIBLE;view=v;root.addView(v,FrameLayout.LayoutParams(1,1))
        p.addListener(object:Player.Listener {
            override fun onPlaybackStateChanged(state:Int) {
                if(token==generation&&state==Player.STATE_READY)emit(JSONObject().put("event","ready").put("duration",p.duration))
            }
            override fun onVideoSizeChanged(size:androidx.media3.common.VideoSize){if(token==generation&&size.width>0&&size.height>0)emit(JSONObject().put("event","resolution").put("width",size.width).put("height",size.height))}
            override fun onPlayerError(e:PlaybackException){if(token==generation)error("视频播放失败："+e.errorCodeName)}
        })
        task=scope.launch{
            try {
                if(BilibiliApi.loginCookies.isBlank()){
                    emit(JSONObject().put("event","login_required").put("message","请先登录B站，再播放视频"))
                    return@launch
                }
                val nav=repository.getNavInfo().getOrElse{
                    if(token==generation)emit(JSONObject().put("event","login_required").put("message","无法核验B站登录，请检查网络或重新登录"))
                    return@launch
                }
                if(token!=generation)return@launch
                if(!nav.isLogin||nav.mid<=0){
                    emit(JSONObject().put("event","login_required").put("message","B站会话未登录或已过期"))
                    return@launch
                }
                verified=true
                emit(JSONObject().put("event","login_verified"))
                val info=repository.getVideoInfo(bvid).getOrThrow()
                val pages=info.pages.orEmpty()
                val page=pages.find{it.page==part}
                val selectedCid=page?.cid ?: if(part==1&&pages.isEmpty())info.cid else throw IllegalArgumentException("分P不存在")
                if(token!=generation)return@launch
                aid=info.aid;cid=selectedCid
                val result=repository.getPlayUrlDash(bvid,selectedCid).getOrThrow()
                if(token!=generation)return@launch
                val factory=ProgressiveMediaSource.Factory(DefaultDataSource.Factory(activity,OkHttpDataSource.Factory(BilibiliApi.httpClient)))
                val dash=result.dash
                val target=result.accept_quality?.firstOrNull()
                val videos=dash?.video.orEmpty()
                val video=videos.filter{it.id==target}.minByOrNull{it.bandwidth}
                    ?:videos.filter{target!=null&&it.id<target}.maxByOrNull{it.id}
                    ?:videos.minByOrNull{it.id}
                if(video!=null){
                    val vs=factory.createMediaSource(MediaItem.fromUri(video.getUrl()))
                    val audio=dash?.audio?.firstOrNull()?:dash?.flac?.audio
                    val media=audio?.let{MergingMediaSource(vs,factory.createMediaSource(MediaItem.fromUri(it.getUrl())))}?:vs
                    p.setMediaSource(media)
                }else{
                    val url=result.durl?.firstOrNull()?.url?:throw IllegalStateException("无可用视频")
                    p.setMediaSource(factory.createMediaSource(MediaItem.fromUri(url)))
                }
                p.prepare();p.playWhenReady=false
            }catch(e:CancellationException){throw e}catch(e:Exception){if(token==generation)error("视频加载失败："+e.javaClass.simpleName+"；请检查视频权限或网络")}
        }
    }
    private fun layout(d:JSONObject){
        lastLayout=android.os.SystemClock.elapsedRealtime()
        val v=view?:return
        val viewport=d.optDouble("viewport",0.0)
        val x=d.optDouble("x",0.0);val y=d.optDouble("y",0.0);val w=d.optDouble("w",0.0);val h=d.optDouble("h",0.0)
        if(!d.optBoolean("show")||!verified||!visibleAllowed||viewport<=0||listOf(x,y,w,h,viewport).any{!it.isFinite()}||w<=0||h<=0){v.visibility=View.INVISIBLE;return}
        val scale=browser.width/viewport
        val left=(x*scale).roundToInt();val top=(y*scale).roundToInt();val width=(w*scale).roundToInt();val height=(h*scale).roundToInt()
        if(left< -2||top< -2||width<1||height<1||left+width>root.width+2||top+height>root.height+2){v.visibility=View.INVISIBLE;return}
        val old=v.layoutParams as FrameLayout.LayoutParams
        if(old.width!=width||old.height!=height||old.leftMargin!=left||old.topMargin!=top){
            val lp=FrameLayout.LayoutParams(width,height);lp.leftMargin=left;lp.topMargin=top;v.layoutParams=lp
        }
        v.visibility=View.VISIBLE
    }
    private fun command(d:JSONObject){
        if(!verified)return
        val p=player?:return
        when(d.optString("command")){
            "seek" -> {val seconds=d.optDouble("value",-1.0);if(seconds.isFinite()&&seconds in 0.0..86400.0){val ms=(seconds*1000).toLong();if(p.duration>0&&ms<=p.duration)p.seekTo(ms)}}
            "pause" -> p.pause()
            "play" -> p.play()
            "setRate" -> {val speed=d.optDouble("value",1.0);if(speed.isFinite()&&speed in 0.5..2.0)p.setPlaybackSpeed(speed.toFloat())}
        }
    }
    private fun subtitles(){
        if(!verified||aid<=0||cid<=0||ccTask?.isActive==true)return
        val token=generation;val a=aid;val c=cid
        ccTask=scope.launch {
            try{
                val tracks=repository.getSubtitleTracks(a,c).getOrThrow()
                val out=JSONArray()
                for(lang in listOf("en","zh")){
                    val t=tracks.firstOrNull{it.lan.equals(lang,true)||it.lan.startsWith("$lang-",true)||it.lan.startsWith("ai-$lang",true)}?:continue
                    val body=repository.getSubtitleContent(t.subtitleUrl).getOrThrow()
                    val cues=JSONArray()
                    body.body.forEach{cue -> cues.put(JSONObject().put("start_ms",(cue.from*1000).toLong()).put("end_ms",(cue.to*1000).toLong()).put("text",cue.content))}
                    out.put(JSONObject().put("language",lang).put("cues",cues))
                }
                if(token==generation)emit(JSONObject().put("event","cc").put("tracks",out))
            }catch(e:CancellationException){throw e}catch(e:Exception){if(token==generation)emit(JSONObject().put("event","cc_error").put("message","字幕读取失败；请检查平台权限"))}
        }
    }
    fun pause(){visibleAllowed=false;player?.pause();view?.visibility=View.INVISIBLE}
    fun resume(){visibleAllowed=true;lastLayout=android.os.SystemClock.elapsedRealtime()}
    fun loginResult(ok:Boolean){loginOpen=false;lastLayout=android.os.SystemClock.elapsedRealtime();if(trusted())emit(JSONObject().put("event",if(ok)"login_return" else "login_required").put("message",if(ok)"正在重新核验登录" else "未完成B站登录"))}
    companion object { const val LOGIN_REQUEST = 1701 }
    fun close(){verified=false;generation++;task?.cancel();ccTask?.cancel();view?.player=null;view?.let{root.removeView(it)};view=null;player?.release();player=null;reply=null;aid=0;cid=0;visibleAllowed=true}
    fun destroy(){attached=false;handler.removeCallbacks(tick);close();scope.cancel()}
}
