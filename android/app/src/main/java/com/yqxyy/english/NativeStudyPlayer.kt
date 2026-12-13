package com.yqxyy.english

import android.app.Activity
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.view.Gravity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import androidx.media3.common.MediaItem
import androidx.media3.common.C
import androidx.media3.common.MimeTypes
import androidx.media3.common.Player
import androidx.media3.common.PlaybackException
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsManifest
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
    var movieHandoff: MovieNativeHandoff? = null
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
    private var landscapeControlsMode = false
    private var floatingCaptions: LinearLayout? = null
    private var floatingEn: TextView? = null
    private var floatingZh: TextView? = null
    private var lastCaptionState = ""
    private var nativeSettingsVisible = false
    private var listening = false
    private var listeningButton: TextView? = null
    private var lastRequest = 0L
    private var verified = false
    private var mediaAllowed = false
    private var directMode = false
    private var directRouteKey = ""
    private var directUrl = ""
    // Only the actual current single-file media URL, never Bilibili cookies,
    // headers, split DASH tracks or a URL supplied by a web cast command.
    private var castMediaUrl = ""
    private var directHls = false
    private var loginOpen = false
    private var adminLoginReply: JavaScriptReplyProxy? = null
    private var adminTask: Job? = null
    private fun adminRoute():Boolean=browser.url?.let{val u=Uri.parse(it); "${u.scheme}://${u.authority}"==origin&&u.fragment=="/video-study/admin"}==true
    private val repository by lazy { BilibiliRepository() }
    private val origin = Uri.parse(BuildConfig.APP_URL).let { "${it.scheme}://${it.authority}" }
    private fun movieRoute():Boolean=browser.url?.let{val u=Uri.parse(it); "${u.scheme}://${u.authority}"==origin&&u.fragment?.matches(Regex("/movie/[A-Za-z0-9_.%-]{1,160}(?:/vs-[a-z0-9_-]{1,97})?"))==true}==true
    private fun animationRoute():Boolean=browser.url?.let{val u=Uri.parse(it); "${u.scheme}://${u.authority}"==origin&&u.fragment?.matches(Regex("/(?:series|lesson)/[A-Za-z0-9_-]+(?:/[0-9]+)?"))==true}==true
    private fun trusted(): Boolean = browser.url?.let { val u=Uri.parse(it); "${u.scheme}://${u.authority}" == origin && (u.fragment?.startsWith("/video-study/") == true || movieRoute() || animationRoute()) } == true
    private fun emit(data: JSONObject) { try { reply?.postMessage(data.toString()) } catch (_: Exception) {} }
    private fun error(message: String) { emit(JSONObject().put("event","error").put("message",message)) }
    private val tick = object: Runnable {
        override fun run() {
            if(adminTask?.isActive==true&&!adminRoute())adminTask?.cancel()
            if (player != null && (!trusted() || (directMode && directRouteKey!=MovieLabPolicy.directSessionKey(browser.url.orEmpty().substringAfter('#'))) || (!loginOpen && visibleAllowed && android.os.SystemClock.elapsedRealtime()-lastLayout>3000))) close()
            player?.let { p -> emit(JSONObject().put("event","time").put("position",p.currentPosition).put("playing",p.isPlaying)) }
            if(attached) handler.postDelayed(this,150)
        }
    }
    fun attach() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(browser,"YQXStudyNative",setOf(origin)) { _, message, sourceOrigin, isMainFrame, proxy ->
            if(sourceOrigin.toString().trimEnd('/') != origin || !trusted()) return@addWebMessageListener
            val raw=message.data ?: return@addWebMessageListener
            if(raw.length>12000)return@addWebMessageListener
            val d=try{JSONObject(raw)}catch(_:Exception){return@addWebMessageListener}
            val action=d.optString("action")
            if(action!="load_direct"&&action!="layout"&&raw.length>2048)return@addWebMessageListener
            if((movieRoute()||animationRoute())&&(isMainFrame||action !in setOf("load_direct","layout","command","close","direct_cc")))return@addWebMessageListener
            if(directMode&&action in setOf("login","logout","cc"))return@addWebMessageListener
            if(d.optString("action").startsWith("admin_")){
                if(!isMainFrame||!adminRoute())return@addWebMessageListener
                when(d.optString("action")){
                    "admin_cc" -> adminSubtitles(d,proxy)
                    "admin_login" -> if(!loginOpen){adminLoginReply=proxy;loginOpen=true;activity.startActivityForResult(android.content.Intent(activity,BiliStudyLoginActivity::class.java),LOGIN_REQUEST)}
                }
                return@addWebMessageListener
            }
            if(isMainFrame&&adminRoute())return@addWebMessageListener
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
                "load_direct" -> {
                    if(isMainFrame||adminRoute())return@addWebMessageListener
                    val url=d.optString("url")
                    val kind=MovieLabPolicy.kind(url)
                    if(kind!="HLS"&&kind!="MP4")return@addWebMessageListener
                    val movie=movieRoute()
                    if(movie&&kind!="HLS")return@addWebMessageListener
                    close();reply=proxy;lastLayout=android.os.SystemClock.elapsedRealtime()
                    val offer=d.optLong("preparedOffer",0)
                    val prepared=if(movie&&offer>0)movieHandoff?.takePreparedPlayer(offer,url,"#"+browser.url.orEmpty().substringAfter('#'))else null
                    if(offer>0&&prepared==null){error("09 原生播放器交接失败：已验证会话不可用");return@addWebMessageListener}
                    loadDirect(url,kind,d.optBoolean("englishDub"),d.optBoolean("autoplay",true),prepared)
                }
                "layout" -> if(reply===proxy || (!directMode&&player!=null)){layout(d)}
                "login" -> if(reply!=null&&!loginOpen){player?.pause();loginOpen=true;activity.startActivityForResult(android.content.Intent(activity,BiliStudyLoginActivity::class.java),LOGIN_REQUEST)}
                "logout" -> if(reply!=null&&!loginOpen){
                    player?.pause();mediaAllowed=false;verified=false;castMediaUrl=""
                    task?.cancel();ccTask?.cancel();player?.stop();player?.clearMediaItems()
                    clearLocalBiliSession()
                    emit(JSONObject().put("event","login_return").put("message","已退出本机B站账号，切换游客模式"))
                }
                "command" -> if(player!=null&&(!directMode||reply===proxy)&&(d.optString("command")!="cast"||reply===proxy))command(d)
                "cc" -> if(player!=null)subtitles()
                "direct_cc" -> if(directMode&&directHls&&reply===proxy)readDirectSubtitles(d.optBoolean("en",true),d.optBoolean("zh",true))
                "close" -> if(!directMode||reply===proxy)close()
            }
        }
        attached=true;handler.post(tick)
    }
    // Direct, authorized HTTP media uses the same PlayerView and clock as Bilibili.
    // Do not share the Bilibili OkHttp client, credentials or request headers.
    private fun loadDirect(url:String,kind:String,englishDub:Boolean,autoplay:Boolean,prepared:ExoPlayer?=null){
        directMode=true;directRouteKey=MovieLabPolicy.directSessionKey(browser.url.orEmpty().substringAfter('#'));directUrl=url;directHls=kind=="HLS";mediaAllowed=true;castMediaUrl=if(DlnaCast.validMedia(url))url else ""
        val token=++generation
        val p=prepared?:ExoPlayer.Builder(activity).build();player=p
        val v=activity.layoutInflater.inflate(R.layout.study_native_player,root,false) as PlayerView
        v.player=p;v.visibility=View.INVISIBLE;view=v;root.addView(v,FrameLayout.LayoutParams(1,1))
        v.setFullscreenButtonClickListener{emit(JSONObject().put("event","fullscreen"))}
        installCastControl(v)
        v.setControllerVisibilityListener(PlayerView.ControllerVisibilityListener{visibility->
            if(token==generation&&landscapeControlsMode)emit(JSONObject().put("event","controller").put("visible",visibility==View.VISIBLE))
        })
        p.setTrackSelectionParameters(p.trackSelectionParameters.buildUpon().setPreferredAudioLanguage("en").setTrackTypeDisabled(C.TRACK_TYPE_TEXT,true).build())
        var readyReported=false
        val directListener=object:Player.Listener{
            override fun onTracksChanged(tracks:androidx.media3.common.Tracks){
                if(token!=generation)return
                val rows=JSONArray();for(group in tracks.groups)if(group.type==C.TRACK_TYPE_TEXT)for(i in 0 until group.length){val f=group.getTrackFormat(i);rows.put(JSONObject().put("language",f.language.orEmpty()).put("name",f.label.orEmpty()).put("mime",f.sampleMimeType.orEmpty()))}
                emit(JSONObject().put("event","direct_tracks").put("tracks",rows))
            }
            override fun onPlaybackStateChanged(state:Int){
                if(token!=generation||state!=Player.STATE_READY)return
                if(!listening&&!p.currentTracks.isTypeSelected(C.TRACK_TYPE_VIDEO)){
                    p.pause();error("媒体没有可播放的视频轨道");return
                }
                if(englishDub){
                    val english=p.currentTracks.groups.any{group->
                        group.type==C.TRACK_TYPE_AUDIO&&(0 until group.length).any{i->
                            group.isTrackSelected(i)&&group.getTrackFormat(i).language.orEmpty().matches(Regex("(?i)(en|eng)(-.*)?"))
                        }
                    }
                    if(!english){p.pause();error("无法确认英文音轨，保留原英配线路");return}
                }
                if(!readyReported){readyReported=true;emit(JSONObject().put("event","ready").put("duration",p.duration))}
            }
            override fun onVideoSizeChanged(size:androidx.media3.common.VideoSize){
                if(token==generation&&size.width>0&&size.height>0)emit(JSONObject().put("event","resolution").put("width",size.width).put("height",size.height))
            }
            override fun onPlayerError(e:PlaybackException){
                if(token==generation)error("直链播放失败："+e.errorCodeName)
            }
        }
        p.addListener(directListener)
        p.playWhenReady=autoplay
        if(prepared!=null){
            // The validated 09 player already owns its media source; no second setMediaItem/prepare.
            directListener.onTracksChanged(p.currentTracks)
            directListener.onVideoSizeChanged(p.videoSize)
            directListener.onPlaybackStateChanged(p.playbackState)
        }else{
            val mime=if(kind=="HLS")MimeTypes.APPLICATION_M3U8 else MimeTypes.VIDEO_MP4
            p.setMediaItem(MediaItem.Builder().setUri(url).setMimeType(mime).build())
            p.prepare()
        }
    }
    private fun readDirectSubtitles(en:Boolean,zh:Boolean){
        if(ccTask?.isActive==true||(!en&&!zh))return
        val token=generation;val url=directUrl
        val playerTracks=(player?.currentManifest as? HlsManifest)?.multivariantPlaylist?.subtitles.orEmpty().mapNotNull{r->
            val language=HlsSubtitleReader.language(r.format.language.orEmpty(),r.name)
            val uri=r.url?.toString();if(language.isEmpty()||uri.isNullOrBlank())null else language to uri
        }.groupBy({it.first},{it.second})
        ccTask=scope.launch{
            for(lang in listOf("en","zh")){
                if((lang=="en"&&!en)||(lang=="zh"&&!zh))continue
                if(token!=generation||!directMode)return@launch
                emit(JSONObject().put("event","direct_cc_begin").put("language",lang))
                val result=withContext(Dispatchers.IO){HlsSubtitleReader().read(url,lang=="en",lang=="zh",playerTracks)}
                if(token!=generation||!directMode)return@launch
                val rows=result.tracks.optJSONObject(0)?.optJSONArray("cues")?:JSONArray()
                var index=0
                while(index<rows.length()){
                    val chunk=JSONArray();val end=minOf(index+150,rows.length())
                    while(index<end){chunk.put(rows.getJSONObject(index));index++}
                    emit(JSONObject().put("event","direct_cc_chunk").put("language",lang).put("cues",chunk))
                    yield()
                    if(token!=generation||!directMode)return@launch
                }
                emit(JSONObject().put("event","direct_cc_end").put("language",lang).put("diagnostics",result.diagnostics))
            }
        }
    }
    private fun load(bvid:String,part:Int) {
        val token=++generation
        val p=ExoPlayer.Builder(activity).build()
        player=p
        val v=activity.layoutInflater.inflate(R.layout.study_native_player,root,false) as PlayerView
        v.player=p;v.visibility=View.INVISIBLE;view=v;root.addView(v,FrameLayout.LayoutParams(1,1))
        v.setFullscreenButtonClickListener { emit(JSONObject().put("event","fullscreen")) }
        installCastControl(v)
        v.setControllerVisibilityListener(PlayerView.ControllerVisibilityListener { visibility ->
            if (token==generation && landscapeControlsMode) emit(JSONObject().put("event","controller").put("visible",visibility==View.VISIBLE))
        })
        var readyReported=false
        p.addListener(object:Player.Listener {
            override fun onPlaybackStateChanged(state:Int) {
                if(token==generation&&state==Player.STATE_READY&&!readyReported){readyReported=true;emit(JSONObject().put("event","ready").put("duration",p.duration))}
            }
            override fun onVideoSizeChanged(size:androidx.media3.common.VideoSize){if(token==generation&&size.width>0&&size.height>0)emit(JSONObject().put("event","resolution").put("width",size.width).put("height",size.height))}
            override fun onPlayerError(e:PlaybackException){if(token==generation)error("视频播放失败："+e.errorCodeName)}
        })
        task=scope.launch{
            try {
                // No stored session: public guest playback only.
                // A network error / access denial is not proof of logout.
                if(BilibiliApi.loginCookies.isNotBlank()){
                    val nav=BilibiliApi.create().getNavInfo()
                    if(token!=generation)return@launch
                    when{
                        nav.code==0&&nav.data?.isLogin==true&&(nav.data?.mid?:0L)>0L -> verified=true
                        nav.code == -101 || (nav.code==0&&nav.data?.isLogin==false) -> clearLocalBiliSession()
                        else -> {
                            emit(JSONObject().put("event","login_required").put("message","无法核验B站登录；请检查网络、重新登录或主动退出本机B站账号"))
                            return@launch
                        }
                    }
                }
                if(token!=generation)return@launch
                emit(JSONObject().put("event",if(verified)"login_verified" else "guest_mode"))
                val info=repository.getVideoInfo(bvid).getOrThrow()
                val pages=info.pages.orEmpty()
                val page=pages.find{it.page==part}
                val selectedCid=page?.cid ?: if(part==1&&pages.isEmpty())info.cid else throw IllegalArgumentException("分P不存在")
                if(token!=generation)return@launch
                aid=info.aid;cid=selectedCid
                val factory=ProgressiveMediaSource.Factory(DefaultDataSource.Factory(activity,OkHttpDataSource.Factory(BilibiliApi.httpClient)))
                if(!verified){
                    // Restore the old HTML5 progressive request mode using the existing upstream API client.
                    // Only use the URL actually returned for this unauthenticated request.
                    val response=BilibiliApi.create().getPlayUrl(bvid=bvid,cid=selectedCid,qn=80,fnval=0,fnver=0,fourk=0,platform="html5")
                    if(token!=generation)return@launch
                    if(response.code!=0)throw IllegalStateException("平台未允许游客播放")
                    val data=response.data?:throw IllegalStateException("无游客视频流")
                    val segment=data.durl?.singleOrNull()?:throw IllegalStateException("无单段MP4视频流")
                    val uri=Uri.parse(segment.url)
                    if(uri.scheme!="https"||uri.host.isNullOrBlank()||uri.userInfo!=null)throw IllegalStateException("无有效HTTPS视频流")
                    p.setMediaSource(factory.createMediaSource(MediaItem.fromUri(uri)))
                    castMediaUrl=uri.toString().takeIf{DlnaCast.validMedia(it)}.orEmpty()
                    mediaAllowed=true
                    emit(JSONObject().put("event","source").put("mode","MP4").put("requested_qn",80).put("returned_qn",data.quality).put("qn",data.quality))
                    p.prepare();p.playWhenReady=false
                    return@launch
                }
                val result=repository.getPlayUrlDash(bvid,selectedCid).getOrThrow()
                if(token!=generation)return@launch
                val dash=result.dash
                // Upstream getPlayUrlDash requests QN80 by default; prefer the server-returned quality, not the advertised options.
                val target=result.quality.takeIf { it > 0 } ?: 80
                val videos=dash?.video.orEmpty()
                val video=videos.filter{it.id==target}.minByOrNull{it.bandwidth}
                    ?:videos.filter{it.id<target}.maxByOrNull{it.id}
                    ?:videos.minByOrNull{it.id}
                if(video!=null){
                    castMediaUrl="" // DASH audio and video are separate; never cast only the video track.
                    val vs=factory.createMediaSource(MediaItem.fromUri(video.getUrl()))
                    val audio=dash?.audio?.firstOrNull()?:dash?.flac?.audio
                    val media=audio?.let{MergingMediaSource(vs,factory.createMediaSource(MediaItem.fromUri(it.getUrl())))}?:vs
                    p.setMediaSource(media)
                    emit(JSONObject().put("event","source").put("mode","DASH").put("requested_qn",80).put("returned_qn",result.quality).put("qn",video.id))
                }else{
                    val url=result.durl?.firstOrNull()?.url?:throw IllegalStateException("无可用视频")
                    castMediaUrl=if(result.durl?.size==1&&DlnaCast.validMedia(url))url else ""
                    p.setMediaSource(factory.createMediaSource(MediaItem.fromUri(url)))
                    emit(JSONObject().put("event","source").put("mode","MP4").put("requested_qn",80).put("returned_qn",result.quality).put("qn",result.quality))
                }
                mediaAllowed=true
                p.prepare();p.playWhenReady=false
            }catch(e:CancellationException){throw e}catch(e:Exception){if(token==generation)error("视频加载失败："+e.javaClass.simpleName+"；请检查视频权限或网络")}
        }
    }
    private fun installCastControl(v:PlayerView){
        // Add the cast icon to the existing Media3 controls, not a persistent overlay.
        val settings=v.findViewById<View>(androidx.media3.ui.R.id.exo_settings)?:return
        val controls=settings.parent as? LinearLayout?:return
        val cast=android.widget.ImageButton(activity).apply{
            setImageResource(R.drawable.ic_study_cast)
            setColorFilter(Color.WHITE)
            setBackgroundColor(Color.TRANSPARENT)
            contentDescription="投屏"
            scaleType=android.widget.ImageView.ScaleType.CENTER_INSIDE
            setPadding(dp(8f),dp(8f),dp(8f),dp(8f))
            setOnClickListener{openCast()}
        }
        val lp=LinearLayout.LayoutParams(dp(40f),dp(40f)).apply{gravity=Gravity.CENTER_VERTICAL}
        controls.addView(cast,controls.indexOfChild(settings),lp)
        val listen=TextView(activity).apply{
            text="熏听";contentDescription="熏听：仅播放音频";setTextColor(Color.WHITE)
            textSize=12f;gravity=Gravity.CENTER;isClickable=true;isFocusable=true
            setOnClickListener{setListening(!listening)}
        }
        listeningButton=listen
        controls.addView(listen,controls.indexOfChild(settings),LinearLayout.LayoutParams(dp(46f),dp(40f)).apply{gravity=Gravity.CENTER_VERTICAL})
    }
    private fun setListening(enabled:Boolean){
        val p=player?:return
        if(!trusted()||!mediaAllowed||(enabled&&p.playbackState!=Player.STATE_READY))return
        if(enabled&&!p.currentTracks.isTypeSelected(C.TRACK_TYPE_AUDIO)){
            android.widget.Toast.makeText(activity,"当前没有可用音轨",android.widget.Toast.LENGTH_SHORT).show();return
        }
        listening=enabled
        // Keep the same media item, position, audio selection, speed and play/pause state.
        // TextureView can be made transparent immediately while Media3 switches renderers.
        view?.setKeepContentOnPlayerReset(false)
        view?.videoSurfaceView?.alpha=if(enabled)0f else 1f
        p.setTrackSelectionParameters(p.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_VIDEO,enabled).build())
        listeningButton?.apply{text=if(enabled)"看视频" else "熏听";contentDescription=if(enabled)"退出熏听，恢复视频" else "熏听：仅播放音频";isSelected=enabled}
        emit(JSONObject().put("event","listening").put("enabled",enabled))
    }
    private fun openCast(){
        val p=player?:return
        if(!trusted()||!mediaAllowed||p.playbackState!=Player.STATE_READY){
            android.widget.Toast.makeText(activity,"请先加载视频再投屏",android.widget.Toast.LENGTH_SHORT).show();return
        }
        // No raw direct casting of encrypted/DRM tracks.
        val protected=p.currentTracks.groups.any{group->
            (0 until group.length).any{i->group.isTrackSelected(i)&&group.getTrackFormat(i).drmInitData!=null}
        }
        val url=if(protected)"" else castMediaUrl
        val seconds=(p.currentPosition/1000).coerceIn(0L,86400L).toInt()
        val token=generation
        (activity as? MainActivity)?.openStudyCast(url,seconds,Runnable{
            if(token==generation&&player===p&&trusted())p.pause()
        })
    }
    private fun dp(value:Float):Int=(value*activity.resources.displayMetrics.density).roundToInt()
    private fun removeFloatingCaptions(){
        floatingCaptions?.let{(it.parent as? android.view.ViewGroup)?.removeView(it)}
        floatingCaptions=null;floatingEn=null;floatingZh=null;lastCaptionState=""
    }
    private fun ensureFloatingCaptions(v:PlayerView):LinearLayout?{
        floatingCaptions?.let{return it}
        val overlay=v.overlayFrameLayout?:return null
        val box=LinearLayout(activity).apply{
            orientation=LinearLayout.VERTICAL;gravity=Gravity.CENTER;isClickable=false;isFocusable=false
            setPadding(dp(8f),dp(3f),dp(8f),dp(3f))
        }
        fun line(bold:Boolean)=TextView(activity).apply{
            gravity=Gravity.CENTER;setTextColor(Color.WHITE);typeface=Typeface.create(Typeface.DEFAULT,if(bold)Typeface.BOLD else Typeface.NORMAL)
            setShadowLayer(dp(2f).toFloat(),0f,dp(1f).toFloat(),Color.BLACK);includeFontPadding=false
            isClickable=false;isFocusable=false;maxLines=5;ellipsize=android.text.TextUtils.TruncateAt.END
        }
        floatingEn=line(true);floatingZh=line(false)
        box.addView(floatingEn,LinearLayout.LayoutParams(-2,-2));box.addView(floatingZh,LinearLayout.LayoutParams(-2,-2))
        overlay.addView(box,FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL))
        floatingCaptions=box
        return box
    }
    private fun refreshFloatingCaptions(v:PlayerView,d:JSONObject,width:Int,height:Int){
        val box=ensureFloatingCaptions(v)?:return
        val en=d.optString("captionEn").take(800);val zh=d.optString("captionZh").take(800)
        if(en.isBlank()&&zh.isBlank()){box.visibility=View.GONE;return}
        val font=d.optInt("captionFont",2).coerceIn(0,3)
        val bottom=d.optInt("captionPosition",16).coerceIn(8,44)
        val alpha=d.optDouble("captionAlpha",.45).takeIf{it.isFinite()}?.coerceIn(0.0,.7)?:.45
        val color=if(d.optString("captionColor")=="yellow")Color.rgb(255,227,106) else Color.WHITE
        val controls=d.optBoolean("controlsVisible",true)
        val size=player?.videoSize
        val ratio=if(size!=null&&size.width>0&&size.height>0)size.width.toFloat()*size.pixelWidthHeightRatio/size.height else 0f
        val letterbox=if(ratio>0)maxOf(0,(height-width/ratio).roundToInt()/2) else 0
        // Keep subtitles inside the picture when there is vertical letterboxing.
        val margin=letterbox+dp(bottom.toFloat()+if(controls)44f else 0f)
        val state=listOf(en,zh,font,margin,alpha,color,width,height).joinToString("|")
        if(state==lastCaptionState&&box.visibility==View.VISIBLE)return
        lastCaptionState=state
        floatingEn?.apply{text=en;visibility=if(en.isBlank())View.GONE else View.VISIBLE;textSize=listOf(14f,17f,20f,24f)[font];setTextColor(color);maxWidth=maxOf(1,width-dp(20f))}
        floatingZh?.apply{text=zh;visibility=if(zh.isBlank())View.GONE else View.VISIBLE;textSize=listOf(13f,15f,18f,21f)[font];setTextColor(color);maxWidth=maxOf(1,width-dp(20f))}
        box.background=GradientDrawable().apply{setColor(Color.argb((alpha*255).roundToInt(),0,0,0));cornerRadius=dp(5f).toFloat()}
        box.layoutParams=FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply{bottomMargin=margin}
        box.visibility=View.VISIBLE
    }
    private fun layout(d:JSONObject){
        lastLayout=android.os.SystemClock.elapsedRealtime()
        val v=view?:return
        val viewport=d.optDouble("viewport",0.0)
        val x=d.optDouble("x",0.0);val y=d.optDouble("y",0.0);val w=d.optDouble("w",0.0);val h=d.optDouble("h",0.0)
        if(!d.optBoolean("show")||!mediaAllowed||!visibleAllowed||viewport<=0||listOf(x,y,w,h,viewport).any{!it.isFinite()}||w<=0||h<=0){v.visibility=View.INVISIBLE;return}
        val scale=browser.width/viewport
        val left=(x*scale).roundToInt();val top=(y*scale).roundToInt();val width=(w*scale).roundToInt();val height=(h*scale).roundToInt()
        if(left< -2||top< -2||width<1||height<1||left+width>root.width+2||top+height>root.height+2){v.visibility=View.INVISIBLE;return}
        val landscape=d.optBoolean("landscape",false)
        if(landscapeControlsMode!=landscape){
            landscapeControlsMode=landscape
            v.controllerShowTimeoutMs=if(landscape) 3000 else 5000
            nativeSettingsVisible=false
            // Fullscreen exit and settings are in the WebView side gutter.
            // Restore the original native controls when returning to portrait.
            if(landscape){
                v.setFullscreenButtonClickListener(null)
                v.findViewById<View>(androidx.media3.ui.R.id.exo_settings)?.visibility=View.GONE
            }else{
                removeFloatingCaptions()
                v.setFullscreenButtonClickListener{emit(JSONObject().put("event","fullscreen"))}
                v.findViewById<View>(androidx.media3.ui.R.id.exo_settings)?.visibility=View.VISIBLE
            }
            v.showController()
            if(landscape)emit(JSONObject().put("event","controller").put("visible",v.isControllerFullyVisible))
        }
        val old=v.layoutParams as FrameLayout.LayoutParams
        if(old.width!=width||old.height!=height||old.leftMargin!=left||old.topMargin!=top){
            val lp=FrameLayout.LayoutParams(width,height);lp.leftMargin=left;lp.topMargin=top;v.layoutParams=lp
        }
        if(landscape){
            if(!nativeSettingsVisible)v.findViewById<View>(androidx.media3.ui.R.id.exo_settings)?.visibility=View.GONE
            refreshFloatingCaptions(v,d,width,height)
        }
        v.visibility=View.VISIBLE
    }
    private fun command(d:JSONObject){
        if(!mediaAllowed)return
        val p=player?:return
        when(d.optString("command")){
            "seek" -> {val seconds=d.optDouble("value",-1.0);if(seconds.isFinite()&&seconds in 0.0..86400.0){val ms=(seconds*1000).toLong();if(p.duration>0&&ms<=p.duration)p.seekTo(ms)}}
            "showControls" -> if(landscapeControlsMode)view?.showController()
            "nativeSettings" -> if(landscapeControlsMode){view?.let{v->
                nativeSettingsVisible=true;v.showController()
                v.findViewById<View>(androidx.media3.ui.R.id.exo_settings)?.let{b->b.visibility=View.VISIBLE;b.performClick();b.postDelayed({nativeSettingsVisible=false;if(landscapeControlsMode)b.visibility=View.GONE},1200)}
            }}
            "cast" -> openCast()
            "listening" -> setListening(d.optBoolean("enabled",false))
            "pause" -> p.pause()
            "play" -> p.play()
            "setRate" -> {val speed=d.optDouble("value",1.0);if(speed.isFinite()&&speed in 0.5..2.0)p.setPlaybackSpeed(speed.toFloat())}
        }
    }
    private fun adminSubtitles(d:JSONObject,proxy:JavaScriptReplyProxy){
        if(adminTask?.isActive==true)return
        val id=d.optString("request_id")
        val bv=d.optString("bvid")
        val part=d.optInt("part",1)
        if(!Regex("[a-zA-Z0-9-]{1,64}").matches(id)||!Regex("BV[0-9A-Za-z]{10}").matches(bv)||part !in 1..1000)return
        fun send(event:String,data:JSONObject){if(adminRoute())try{proxy.postMessage(data.put("event",event).put("request_id",id).toString())}catch(_:Exception){}}
        adminTask=scope.launch{
            try{
                val info=repository.getVideoInfo(bv).getOrThrow()
                val page=info.pages.orEmpty().find{it.page==part}
                val selected=page?.cid?:if(part==1&&info.pages.isNullOrEmpty())info.cid else throw IllegalArgumentException("分P不存在")
                if(!adminRoute())return@launch
                val meta=JSONObject().put("title",info.title).put("cover",info.pic.replaceFirst("http:","https:")).put("duration",page?.duration?:0L)
                if(BilibiliApi.loginCookies.isBlank()){
                    send("admin_cc_result",meta.put("tracks",JSONArray()).put("warning","请先登录B站获取CC字幕，或手动导入"));return@launch
                }
                val nav=BilibiliApi.create().getNavInfo()
                if(nav.code!=0||nav.data?.isLogin!=true||(nav.data?.mid?:0L)<=0L){
                    send("admin_cc_result",meta.put("tracks",JSONArray()).put("warning","B站登录未核验成功，请重新登录"));return@launch
                }
                val available=repository.getSubtitleTracks(info.aid,selected).getOrThrow()
                val out=JSONArray()
                val warnings=mutableListOf<String>()
                for(lang in listOf("en","zh")){
                    val choices=available.filter{it.lan.equals(lang,true)||it.lan.startsWith("$lang-",true)||it.lan.startsWith("ai-$lang",true)}
                    val t=choices.firstOrNull{!it.lan.startsWith("ai-",true)}?:choices.firstOrNull()?:continue
                    try{
                        val body=repository.getSubtitleContent(t.subtitleUrl).getOrThrow()
                        val cues=JSONArray()
                        body.body.take(20000).forEach{cue->if(cue.from.isFinite()&&cue.to.isFinite()&&cue.from>=0&&cue.to>cue.from&&cue.content.isNotBlank())cues.put(JSONObject().put("start_ms",(cue.from*1000).toLong()).put("end_ms",(cue.to*1000).toLong()).put("text",cue.content))}
                        if(cues.length()>0)out.put(JSONObject().put("language",lang).put("cues",cues))
                    }catch(e:CancellationException){throw e}catch(_:Exception){warnings.add(lang+" 字幕未读取成功")}
                }
                send("admin_cc_result",meta.put("tracks",out).put("warning",warnings.joinToString("；")))
            }catch(e:CancellationException){throw e}catch(_:Exception){send("admin_cc_error",JSONObject().put("message","B站视频或字幕读取失败，请检查登录、资源权限与网络"))}
        }
    }
    private fun subtitles(){
        if(!verified){emit(JSONObject().put("event","cc_error").put("message","B站CC字幕需登录，可继续使用课程包双语字幕"));return}
        if(aid<=0||cid<=0||ccTask?.isActive==true)return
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
    fun loginResult(ok:Boolean){loginOpen=false;lastLayout=android.os.SystemClock.elapsedRealtime();val admin=adminLoginReply;adminLoginReply=null;if(admin!=null){if(adminRoute())try{admin.postMessage(JSONObject().put("event","admin_login_result").put("ok",ok).toString())}catch(_:Exception){};return};if(trusted())emit(JSONObject().put("event",if(ok)"login_return" else "login_cancelled").put("message",if(ok)"正在重新核验登录" else "未完成B站登录"))}
    companion object { const val LOGIN_REQUEST = 1701 }
    private fun clearLocalBiliSession(){
        BilibiliApi.loginCookies="";BilibiliApi.biliJct=""
        activity.getSharedPreferences("bili_prefs",android.content.Context.MODE_PRIVATE).edit().remove("sessdata").remove("bili_jct").remove("dede_userid").apply()
    }
    fun close(){listening=false;listeningButton=null;removeFloatingCaptions();nativeSettingsVisible=false;landscapeControlsMode=false;verified=false;mediaAllowed=false;directMode=false;directRouteKey="";directUrl="";directHls=false;castMediaUrl="";generation++;task?.cancel();ccTask?.cancel();view?.player=null;view?.let{root.removeView(it)};view=null;player?.release();player=null;reply=null;aid=0;cid=0;visibleAllowed=true}
    fun destroy(){adminTask?.cancel();adminLoginReply=null;attached=false;handler.removeCallbacks(tick);close();scope.cancel()}
}
