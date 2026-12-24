package com.yqxyy.english

import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.net.Uri
import android.webkit.CookieManager
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceError
import android.webkit.WebChromeClient
import android.widget.LinearLayout
import android.widget.TextView
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MediaType.Companion.toMediaType
import org.json.JSONObject
import org.json.JSONArray
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.*

/** Experimental first-party website session. No password form, injected script,
 * copied browser cookies, third-party OAuth credentials or privileged client identity.
 * Website compatibility is not guaranteed; refusals stop rather than retrying as other clients. */
internal class QuarkWebDrive(private val activity: Activity, private val scope: CoroutineScope) {
    data class Entry(val id:String,val name:String,val size:Long,val directory:Boolean)
    data class Playback(val url:HttpUrl,val client:OkHttpClient)
    private val cookies = CookieManager.getInstance()
    private var dialog:AlertDialog?=null
    private var loginView:WebView?=null
    private var scanJob:Job?=null
    private var selectedFolder:String?=null
    private var verified=false
    private val bindings=mutableMapOf<String,Entry>()
    fun isVerified()=verified
    private var userAgent:String?=null
    // Only the WebView owns persistent cookies. Local matching metadata is scoped
    // to a salted fingerprint of the verified session and never contains raw credentials or media URLs.
    private val prefs=activity.getSharedPreferences("quark_personal_index",android.content.Context.MODE_PRIVATE)
    private var profileKey:String?=null
    private var indexedFolder:String?=null
    private var indexedAt=0L
    private var index=emptyList<Entry>()
    private fun invalidateIndex(){indexedFolder=null;indexedAt=0;index=emptyList()}
    private fun clearProfile(){
        selectedFolder=null;bindings.clear();profileKey=null;invalidateIndex()
        prefs.edit().remove("profile").remove("folder").remove("bindings").apply()
    }
    private fun currentProfile():String? {
        val session=cookies.getCookie("https://drive.quark.cn/1/clouddrive/file/sort")
        if(session.isNullOrBlank())return null
        val salt=prefs.getString("salt",null)?:java.util.UUID.randomUUID().toString().also{
            prefs.edit().putString("salt",it).apply()
        }
        return QuarkSessionPolicy.fingerprint(salt,session)
    }
    private fun restoreProfile(){
        val key=currentProfile()
        selectedFolder=null;bindings.clear();invalidateIndex();profileKey=key
        if(key==null||prefs.getString("profile",null)!=key){
            prefs.edit().remove("profile").remove("folder").remove("bindings").apply()
            return
        }
        val folder=prefs.getString("folder",null)
        if(!QuarkSessionPolicy.validId(folder))return
        selectedFolder=folder
        val json=try{JSONObject(prefs.getString("bindings","{}")?:"{}")}catch(_:Exception){JSONObject()}
        for(id in json.keys()){
            if(bindings.size>=500)break
            val item=json.optJSONObject(id)?:continue
            val fid=item.optString("fid");val name=item.optString("name");val size=item.optLong("size",-1)
            if(QuarkSessionPolicy.validId(fid)&&name.isNotBlank()&&name.length<=512&&size>0)
                bindings[id]=Entry(fid,name,size,false)
        }
    }
    private fun remember(){
        val key=currentProfile()
        if(key==null || profileKey!=key){clearProfile();return}
        val folder=selectedFolder?:return
        val json=JSONObject()
        bindings.entries.take(500).forEach{(id,e)->
            if(e.size>0)json.put(id,JSONObject().put("fid",e.id).put("name",e.name).put("size",e.size))
        }
        prefs.edit().putString("profile",key).putString("folder",folder).putString("bindings",json.toString()).apply()
    }
    fun resumeOrLogin(onCancel:()->Unit,onVerified:()->Unit){
        close()
        userAgent=android.webkit.WebSettings.getDefaultUserAgent(activity)
        scanJob=scope.launch{
            try{
                if(currentProfile()==null)error("No stored first-party session")
                withContext(Dispatchers.IO){list("0",1)}
                restoreProfile()
                verified=true
                onVerified()
            }catch(e:CancellationException){throw e}catch(_:Exception){
                verified=false
                login(onCancel,onVerified)
            }
        }
    }


    internal fun quark(host:String)=host=="quark.cn"||host.endsWith(".quark.cn")
    private fun official(url:Uri)=url.scheme=="https"&&url.host?.let(::quark)==true&&url.userInfo==null
    internal fun mediaHost(host:String)=quark(host)||host=="quarkcdn.net"||host.endsWith(".quarkcdn.net")||
        host=="uc.cn"||host.endsWith(".uc.cn")||host=="ucweb.com"||host.endsWith(".ucweb.com")||
        host.endsWith(".aliyuncs.com")
    private fun disposeLogin(){
        loginView?.let { it.stopLoading(); it.destroy() }
        loginView=null
    }
    fun close(){scanJob?.cancel();dialog?.dismiss();dialog=null;disposeLogin()}

    fun login(onCancel:()->Unit,onVerified:()->Unit) {
        close();verified=false;clearProfile()
        val root=LinearLayout(activity).apply{orientation=LinearLayout.VERTICAL}
        val status=TextView(activity).apply{
            text="请在夸克官方网站完成登录，再点下方验证。"
            setPadding(16,12,16,12)
        }
        val web=WebView(activity).apply{
            setBackgroundColor(Color.WHITE)
            settings.javaScriptEnabled=true
            settings.domStorageEnabled=true
            settings.allowFileAccess=false
            settings.allowContentAccess=false
            settings.javaScriptCanOpenWindowsAutomatically=false
            settings.setSupportMultipleWindows(false)
            settings.mixedContentMode=android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            webChromeClient=WebChromeClient()
        }
        loginView=web;userAgent=web.settings.userAgentString
        cookies.setAcceptThirdPartyCookies(web,false)
        root.addView(status)
        root.addView(web,LinearLayout.LayoutParams(-1,(activity.resources.displayMetrics.heightPixels*0.57).toInt()))
        web.webViewClient=object:WebViewClient(){
            override fun shouldOverrideUrlLoading(view:WebView,request:WebResourceRequest):Boolean {
                return !official(request.url)
            }
            override fun onReceivedError(view:WebView,request:WebResourceRequest,error:WebResourceError){
                if(request.isForMainFrame)status.text="官网加载失败，请关闭后重试，或改用 WebDAV。"
            }
        }
        val d=AlertDialog.Builder(activity).setTitle("夸克官网登录（实验）")
            .setView(root).setNegativeButton("取消"){_,_->onCancel()}
            .setPositiveButton("完成登录，验证网盘",null).create()
        d.setOnCancelListener{onCancel()}
        d.setOnDismissListener{disposeLogin()}
        d.setOnShowListener{
            d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
                cookies.flush()
                status.text="正在验证是否可以读取个人网盘…"
                d.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled=false
                scanJob=scope.launch {
                    try{
                        withContext(Dispatchers.IO){list("0",1)}
                        if(!d.isShowing)return@launch
                        profileKey=currentProfile();verified=true;d.dismiss();onVerified()
                    }catch(e:CancellationException){throw e}catch(_:Exception){
                        if(d.isShowing){
                            status.text="未验证成功。请先完成官网登录；如果仍失败，可能是网站不开放此会话的目录读取。"
                            d.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled=true
                        }
                    }
                }
            }
        }
        dialog=d;d.show();web.loadUrl("https://pan.quark.cn/")
    }

    private fun http(media: Boolean=false):OkHttpClient=OkHttpClient.Builder()
        .followRedirects(false).followSslRedirects(false)
        .connectTimeout(12,TimeUnit.SECONDS).readTimeout(20,TimeUnit.SECONDS)
        .addInterceptor{chain->
            val req=chain.request();val url=req.url
            require(url.scheme=="https"&&url.username.isBlank()&&url.password.isBlank()&&
                (if(media)mediaHost(url.host) else url.host=="drive.quark.cn"))
            val builder=req.newBuilder()
            userAgent?.let{builder.header("User-Agent",it)}
            // Only use cookies belonging to the destination URL in this app's WebView profile.
            // Never forward Quark cookies to object-storage or CDN hosts.
            if(quark(url.host))cookies.getCookie(url.toString())?.takeIf{it.isNotBlank()}?.let{builder.header("Cookie",it)}
            chain.proceed(builder.build()).also { response ->
                if(quark(url.host))response.headers("Set-Cookie").forEach { cookies.setCookie(url.toString(),it) }
            }
        }.build()

    private fun api(path:String,params:Map<String,String>,body:JSONObject?=null):JSONObject {
        val url=("https://drive.quark.cn/1/clouddrive/"+path).toHttpUrl().newBuilder()
            .addQueryParameter("pr","ucpro").addQueryParameter("fr","pc")
            .apply{params.forEach{(k,v)->addQueryParameter(k,v)}}.build()
        val request=Request.Builder().url(url).header("Referer","https://pan.quark.cn/").header("Accept","application/json")
            .apply{if(body!=null)post(body.toString().toRequestBody("application/json".toMediaType()))}.build()
        http().newCall(request).execute().use{res->
            require(res.isSuccessful){"Quark request refused"}
            val stream=res.body?.source()?:error("Missing response")
            require(!stream.request(2_000_001))
            val json=JSONObject(stream.readUtf8())
            require(json.optInt("code",-1)==0&&json.optInt("status",-1)==200){"Quark authorization or interface rejected"}
            return json
        }
    }
    private fun list(folder:String,page:Int):List<Entry> {
        val j=api("file/sort",mapOf("pdir_fid" to folder,"_page" to page.toString(),"_size" to "100","_fetch_total" to "1"))
        val array=j.optJSONObject("data")?.optJSONArray("list")?:error("No directory response")
        return (0 until array.length()).mapNotNull { i->
            val x=array.optJSONObject(i)?:return@mapNotNull null
            val fid=x.optString("fid");val name=x.optString("file_name")
            if(fid.isBlank()||name.isBlank())null else Entry(fid,name,x.optLong("size",-1),x.optBoolean("dir",false)||(x.has("file")&&!x.optBoolean("file",true)))
        }
    }
    private fun all(folder:String):List<Entry>{
        val rows=mutableListOf<Entry>()
        for(page in 1..30){
            val data=list(folder,page)
            rows+=data
            if(data.size<100)return rows.distinctBy{it.id}
        }
        error("Too many folder entries")
    }
    private fun collect(folder:String):List<Entry>{
        val queue=ArrayDeque<String>();queue.add(folder)
        val seen=mutableSetOf<String>();val files=mutableListOf<Entry>()
        val deadline=System.nanoTime()+TimeUnit.MINUTES.toNanos(2)
        while(queue.isNotEmpty()){
            require(System.nanoTime()<deadline&&seen.size<100&&files.size<3000)
            val next=queue.removeFirst();if(!seen.add(next))continue
            for(e in all(next)){
                if(e.directory){if(e.id !in seen && e.id !in queue)queue.add(e.id)}
                else if(QuarkPersonalDrive.isVideo(e.name))files.add(e)
                require(queue.size<=100&&files.size<=3000)
            }
        }
        return files.distinctBy{it.id}
    }
    fun select(target:QuarkPersonalDrive.Target,onCancel:()->Unit,onError:()->Unit,onPlay:(Playback)->Unit) {
        fun match(folder:String){
            scanJob=scope.launch{
                try{
                    val fresh=QuarkSessionPolicy.cacheFresh(indexedFolder,folder,indexedAt,android.os.SystemClock.elapsedRealtime())
                    val files=if(fresh)index else withContext(Dispatchers.IO){collect(folder)}.also{
                        indexedFolder=folder;indexedAt=android.os.SystemClock.elapsedRealtime();index=it
                    }
                    val saved=bindings[target.id]
                    val cached=files.firstOrNull{it==saved&&it.size>0}
                    if(cached!=null){
                        try{
                            val result=withContext(Dispatchers.IO){resolve(cached)}
                            remember();onPlay(result);return@launch
                        }catch(e:CancellationException){throw e}catch(_:Exception){
                            bindings.remove(target.id);invalidateIndex();remember();onError();return@launch
                        }
                    }
                    if(files.isEmpty()){invalidateIndex();onError();return@launch}
                    val ranked=files.filter{QuarkPersonalDrive.score(target,it.name)>0}
                        .sortedByDescending{QuarkPersonalDrive.score(target,it.name)}
                    val rows=ranked.ifEmpty{files}.take(120)
                    if(ranked.isEmpty()&&fresh){invalidateIndex();match(folder);return@launch}
                    if(rows.isEmpty()){onError();return@launch}
                    var picked=0
                    dialog=AlertDialog.Builder(activity).setTitle("确认同版本视频")
                        .setSingleChoiceItems(rows.map{it.name}.toTypedArray(),0){_,i->picked=i}
                        .setPositiveButton("播放"){_,_->
                            scanJob=scope.launch{
                                try{val result=withContext(Dispatchers.IO){resolve(rows[picked])};selectedFolder=folder;bindings[target.id]=rows[picked];remember();onPlay(result)}
                                catch(e:CancellationException){throw e}catch(_:Exception){onError()}
                            }
                        }.setNegativeButton("取消"){_,_->onCancel()}.setOnCancelListener{onCancel()}.show()
                }catch(e:CancellationException){throw e}catch(_:Exception){onError()}
            }
        }
        fun browse(folder:String){
            scanJob=scope.launch{
                try{
                    val dirs=withContext(Dispatchers.IO){all(folder).filter{it.directory}}
                    val labels=(listOf("使用当前目录（包含子目录）")+dirs.map{it.name}).toTypedArray()
                    dialog=AlertDialog.Builder(activity).setTitle("选择学习资源目录")
                        .setItems(labels){_,i->if(i==0)match(folder) else browse(dirs[i-1].id)}
                        .setNegativeButton("取消"){_,_->onCancel()}.setOnCancelListener{onCancel()}.show()
                }catch(e:CancellationException){throw e}catch(_:Exception){onError()}
            }
        }
        if(profileKey!=currentProfile())restoreProfile()
        selectedFolder?.let{match(it);return}
        browse("0")
    }
    private fun resolve(entry:Entry):Playback {
        val response=api("file/download",emptyMap(),JSONObject().put("fids",JSONArray().put(entry.id)))
        val url=response.optJSONArray("data")?.optJSONObject(0)?.optString("download_url")?.toHttpUrlOrNull()
            ?:error("No authorized download URL")
        require(mediaHost(url.host)&&url.scheme=="https"&&url.username.isBlank()&&url.password.isBlank())
        val client=http(true)
        client.newCall(Request.Builder().url(url).header("Range","bytes=0-0").get().build()).execute().use{
            require(it.code==206&&it.header("Content-Range").orEmpty().startsWith("bytes 0-0/"))
        }
        return Playback(url,client)
    }
}
