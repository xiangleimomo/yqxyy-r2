package com.yqxyy.english;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.ScrollView;
import android.widget.Toast;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.Player;
import androidx.media3.common.PlaybackException;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.ui.PlayerView;
import java.util.Collections;
import java.util.List;
import org.json.JSONObject;

/** Uses only the normal requests visible in the existing WebView, during the
 * user's authorized media trial. No intercepted response modification, cookies,
 * copied request headers, access-control bypass or persistent URL logging. */
@androidx.media3.common.util.UnstableApi
public final class MovieNativeLab {
    private static final String SAMPLE_HLS="https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";
    private static final String SAMPLE_MP4="https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";
    private final Activity activity;
    private final WebView browser;
    private final FrameLayout root;
    private final Button button;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final MovieLabCandidates candidates=new MovieLabCandidates();
    public static final int EXPORT_REQUEST=1745;
    private final MovieLabLog log;
    private final java.util.Map<String,Integer> counts=new java.util.LinkedHashMap<>();
    private volatile long sessionNumber;
    private int observedEvents,webErrors;
    private boolean noCandidateLogged;
    private long sessionStarted;
    private static String safeField(String value){
        return value!=null&&value.length()<=180&&value.matches("[a-zA-Z0-9_./#|-]+")?value:"unknown";
    }
    private void event(String detail){log.add("session="+sessionNumber+" "+detail);}
    private String stats(){synchronized(counts){return "requests="+observedEvents+" categories="+counts.toString()+" candidates="+candidates.snapshot(candidates.current()).size();}}
    private String headerFlags(java.util.Map<String,String> headers){
        if(headers==null)return "unknown";
        StringBuilder result=new StringBuilder();
        for(String name:new String[]{"Referer","Origin","Cookie","Authorization","User-Agent","Range","Accept"}){
            boolean present=false;for(String actual:headers.keySet())if(name.equalsIgnoreCase(actual)){present=true;break;}
            if(result.length()>0)result.append(',');
            result.append(name).append('=').append(present?"present":"not_observed");
        }return result.toString();
    }
    public void webFailure(String raw,int code,boolean http){
        if(candidates.current().isEmpty()||webErrors++>=80)return;
        event((http?"WEB_HTTP ":"WEB_ERROR ")+code+" host="+MovieLabPolicy.host(raw)+" category="+MovieLabPolicy.category(raw));
    }
    private void finishRecord(){
        if(!candidates.current().isEmpty())event("SESSION_SUMMARY "+stats());
    }
    private void manual(String result){
        event("USER_RESULT "+result+" "+stats());
        Toast.makeText(activity,"已记录："+result,Toast.LENGTH_SHORT).show();
    }
    private void viewLog(){
        TextView text=new TextView(activity);text.setText(log.tail());text.setTextIsSelectable(true);text.setTextSize(12);
        ScrollView scroll=new ScrollView(activity);scroll.addView(text);
        new AlertDialog.Builder(activity).setTitle("历史测试日志（最近记录）").setView(scroll)
            .setPositiveButton("导出全部TXT",(d,i)->exportLog()).setNeutralButton("清空",(d,i)->new AlertDialog.Builder(activity).setMessage("清除全部实验日志？").setPositiveButton("清空",(x,y)->{log.clear();event("LOG_RESET");}).setNegativeButton("取消",null).show()).setNegativeButton("关闭",null).show();
    }
    private void exportLog(){
        finishRecord();
        android.content.Intent intent=new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(android.content.Intent.CATEGORY_OPENABLE);intent.setType("text/plain");
        intent.putExtra(android.content.Intent.EXTRA_TITLE,"MovieLab-diagnostics-"+System.currentTimeMillis()+".txt");
        try{activity.startActivityForResult(intent,EXPORT_REQUEST);}catch(Exception e){Toast.makeText(activity,"无法打开文件保存器",Toast.LENGTH_SHORT).show();}
    }
    public void exportResult(android.content.Intent data){
        if(data==null||data.getData()==null)return;
        try(java.io.OutputStream out=activity.getContentResolver().openOutputStream(data.getData())){
            if(out==null)throw new java.io.IOException();log.export(out);
            Toast.makeText(activity,"测试日志已导出",Toast.LENGTH_SHORT).show();
        }catch(Exception e){Toast.makeText(activity,"日志导出失败",Toast.LENGTH_SHORT).show();}
    }
    private final String origin;
    private boolean running,destroyed,bridgeAttached;
    private int pollGeneration;
    private long serial,activeToken;
    private AlertDialog info;
    private TextView report;
    private LinearLayout rows;
    private List<String> rendered=Collections.emptyList();
    private String renderedSession="";
    private Dialog trial;
    private ExoPlayer player;
    private final Runnable tick=this::poll;

    public MovieNativeLab(Activity a,WebView w,FrameLayout r){
        activity=a;browser=w;root=r;log=new MovieLabLog(a.getFilesDir());
        log.add("APP_START version="+BuildConfig.VERSION_NAME+" sdk="+android.os.Build.VERSION.SDK_INT+" webview="+(android.os.Build.VERSION.SDK_INT>=26&&WebView.getCurrentWebViewPackage()!=null?WebView.getCurrentWebViewPackage().versionName:"unknown"));
        android.net.Uri u=android.net.Uri.parse(BuildConfig.APP_URL);
        origin=u.getScheme()+"://"+u.getAuthority();
        button=new Button(a);button.setText("媒体直链");button.setAllCaps(false);button.setVisibility(View.GONE);
        FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.END);
        lp.topMargin=dp(54);lp.rightMargin=dp(8);root.addView(button,lp);
        button.setOnClickListener(v->showInfo());
        button.setOnLongClickListener(v->{viewLog();return true;});
        // Only the trusted, top-level bundled app can start or clear a session.
        if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
            WebViewCompat.addWebMessageListener(browser,"YQXMovieLabSession",Collections.singleton(origin),
                (view,message,sourceOrigin,isMainFrame,reply)->{
                    if(destroyed||!running||!isMainFrame||!trusted()||
                        !origin.equals(sourceOrigin.toString().replaceAll("/$","")))return;
                    String raw=message.getData();
                    if(raw==null||raw.length()>2048)return;
                    try{
                        JSONObject d=new JSONObject(raw);
                        if("state".equals(d.optString("action"))){String state=d.optString("state");if(!candidates.current().isEmpty()&&key(d).equals(candidates.current())&&java.util.Arrays.asList("frame_loaded","frame_error","playing","play","unavailable","error").contains(state))event("EMBED_EVENT "+state);}
                        else if("clear".equals(d.optString("action"))){pollGeneration++;applySession("");}
                        else if("begin".equals(d.optString("action"))){
                            String next=key(d);
                            if(!next.isEmpty()){pollGeneration++;applySession(next);}
                        }
                    }catch(Exception ignored){}
                });
            bridgeAttached=true;
        }
    }
    private int dp(int n){return Math.round(n*activity.getResources().getDisplayMetrics().density);}
    private boolean trusted(){
        try {android.net.Uri u=android.net.Uri.parse(browser.getUrl()==null?"":browser.getUrl());return origin.equals(u.getScheme()+"://"+u.getAuthority());}
        catch(Exception e){return false;}
    }
    private static String key(JSONObject d){
        String route=d.optString("route"),host=d.optString("host");
        long revision=d.optLong("revision",-1);
        if(route.length()>512||host.isEmpty()||host.length()>253||revision<0||route.contains("|")||host.contains("|"))return "";
        return route+"|"+revision+"|"+host;
    }
    public void resume(){if(destroyed)return;running=true;main.removeCallbacks(tick);main.post(tick);}
    public void pause(){running=false;main.removeCallbacks(tick);reset();}
    public void reset(){pollGeneration++;applySession("");closeTrial();dismissInfo();}
    public void destroy(){
        pause();destroyed=true;
        if(bridgeAttached)WebViewCompat.removeWebMessageListener(browser,"YQXMovieLabSession");
        main.removeCallbacksAndMessages(null);root.removeView(button);
    }
    private void applySession(String next){
        if(!candidates.current().equals(next))finishRecord();
        if(candidates.begin(next)){
            synchronized(counts){counts.clear();observedEvents=0;}
            webErrors=0;noCandidateLogged=false;sessionStarted=android.os.SystemClock.elapsedRealtime();
            if(!next.isEmpty()){sessionNumber++;event("SESSION_START "+safeField(next));}
            closeTrial();
            if(next.isEmpty())dismissInfo();
        }
        button.setVisibility(next.isEmpty()?View.GONE:View.VISIBLE);
        button.setText("媒体直链 ("+candidates.snapshot(next).size()+")");
        refreshInfo();
    }
    private void poll(){
        if(!running||destroyed)return;
        main.postDelayed(tick,500);
        if(trial!=null)return; // own iframe may temporarily be blank during native playback
        if(!trusted()){if(!candidates.current().isEmpty())applySession("");return;}
        if(browser.getVisibility()!=View.VISIBLE)return;
        if(!candidates.current().isEmpty()&&!noCandidateLogged&&android.os.SystemClock.elapsedRealtime()-sessionStarted>=30000){noCandidateLogged=true;event("CHECK_30S "+stats());}
        final int epoch=pollGeneration;
        browser.evaluateJavascript("(function(){var f=document.querySelector('.movie-watch-frame iframe'),m=window.MovieClassroom;if(!f||!m||!Number.isSafeInteger(m.generation))return null;var host='';try{host=new URL(f.src).hostname}catch(e){}return {route:location.hash,revision:m.generation,host:host};})()", value->{
            if(!running||destroyed||epoch!=pollGeneration||trial!=null)return;
            String next="";
            try{next=key(new JSONObject(value));}catch(Exception ignored){}
            applySession(next);
        });
    }
    public void observe(WebResourceRequest request){
        String session=candidates.current();
        if(session.isEmpty()||!"GET".equalsIgnoreCase(request.getMethod()))return;
        String raw=request.getUrl().toString();
        String category=MovieLabPolicy.category(raw),host=MovieLabPolicy.host(raw);
        boolean first=false;
        synchronized(counts){if(!session.equals(candidates.current()))return;observedEvents++;String key=category+"@"+host;
            if(counts.containsKey(key))counts.put(key,counts.get(key)+1);
            else if(counts.size()<80){counts.put(key,1);first=true;}}
        if(first&&!"STATIC".equals(category))event("WEB_OBSERVED "+category+" host="+host+" headers="+headerFlags(request.getRequestHeaders()));
        if(candidates.add(session,raw)){
            event("CANDIDATE #"+candidates.snapshot(session).size()+" "+category+" host="+host+" headers="+headerFlags(request.getRequestHeaders()));
            main.post(()->{
                if(!destroyed&&session.equals(candidates.current())){
                    button.setText("媒体直链 ("+candidates.snapshot(session).size()+")");
                    refreshInfo();
                }
            });
        }
    }
    private void dismissInfo(){
        AlertDialog d=info;info=null;report=null;rows=null;rendered=Collections.emptyList();renderedSession="";
        if(d!=null)d.dismiss();
    }
    private void refreshInfo(){
        if(report==null||rows==null)return;
        final String session=candidates.current();
        List<String> snapshot=candidates.snapshot(session);
        report.setText((snapshot.isEmpty()?"尚未检测到媒体候选。如果嵌入已播放，请记录“有画面无地址”。":"已发现 "+snapshot.size()+" 条候选地址；可能包含广告或其他媒体。")+"\n"+stats());
        if(session.equals(renderedSession)&&snapshot.equals(rendered))return;
        renderedSession=session;rendered=snapshot;rows.removeAllViews();
        for(String raw:snapshot){
            final String kind=MovieLabPolicy.kind(raw);
            TextView text=new TextView(activity);text.setText(kind+"\n"+raw);text.setTextIsSelectable(true);
            text.setTextSize(12);text.setPadding(0,dp(10),0,dp(4));rows.addView(text);
            LinearLayout actions=new LinearLayout(activity);
            Button copy=new Button(activity);copy.setText("复制地址");copy.setAllCaps(false);
            Button play=new Button(activity);play.setText("原生试播");play.setAllCaps(false);
            actions.addView(copy,new LinearLayout.LayoutParams(0,-2,1));actions.addView(play,new LinearLayout.LayoutParams(0,-2,1));rows.addView(actions);
            copy.setOnClickListener(v->{
                if(!candidates.contains(session,raw))return;
                ClipboardManager cb=(ClipboardManager)activity.getSystemService(Context.CLIPBOARD_SERVICE);
                if(cb!=null){cb.setPrimaryClip(ClipData.newPlainText("媒体地址",raw));Toast.makeText(activity,"已复制当前会话媒体地址",Toast.LENGTH_SHORT).show();}
            });
            play.setOnClickListener(v->{if(candidates.contains(session,raw))startTrial(session,raw);});
        }
    }
    private void showInfo(){
        if(candidates.current().isEmpty()||destroyed||trial!=null)return;
        dismissInfo();
        LinearLayout box=new LinearLayout(activity);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(16),dp(8),dp(16),dp(8));
        report=new TextView(activity);box.addView(report);
        rows=new LinearLayout(activity);rows.setOrientation(LinearLayout.VERTICAL);box.addView(rows);
        TextView note=new TextView(activity);note.setText("完整地址只在当前会话本机显示。仅测试获准使用的媒体，不复制 Cookie 或授权请求头。返回嵌入播放器时原线路重新加载。");note.setTextSize(12);box.addView(note);
        LinearLayout manualRow=new LinearLayout(activity);box.addView(manualRow);
        for(String value:new String[]{"嵌入正常","嵌入失败","有画面无地址"}){Button b=new Button(activity);b.setText(value);manualRow.addView(b,new LinearLayout.LayoutParams(0,-2,1));b.setOnClickListener(v->manual(value));}
        Button logs=new Button(activity);logs.setText("历史日志 / 导出TXT");box.addView(logs);logs.setOnClickListener(v->viewLog());
        Button hls=new Button(activity);hls.setText("公开 HLS 样片试播");box.addView(hls);
        Button mp4=new Button(activity);mp4.setText("公开 MP4 样片试播");box.addView(mp4);
        EditText input=new EditText(activity);input.setSingleLine(true);input.setHint("可选：已获准使用的媒体地址");input.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_URI);box.addView(input);
        Button custom=new Button(activity);custom.setText("试播输入地址");box.addView(custom);
        ScrollView scroll=new ScrollView(activity);scroll.addView(box);
        final AlertDialog d=new AlertDialog.Builder(activity).setTitle("光影课堂 · 动态媒体地址").setView(scroll).setNegativeButton("关闭",null).create();
        info=d;d.setOnDismissListener(x->{if(info==d){info=null;report=null;rows=null;rendered=Collections.emptyList();renderedSession="";}});
        hls.setOnClickListener(v->startTrial(candidates.current(),SAMPLE_HLS));
        mp4.setOnClickListener(v->startTrial(candidates.current(),SAMPLE_MP4));
        custom.setOnClickListener(v->{String raw=input.getText().toString().trim();if(MovieLabPolicy.kind(raw)==null){input.setError("仅支持有效 HTTPS .m3u8 / .mpd / .mp4");return;}startTrial(candidates.current(),raw);});
        refreshInfo();d.show();
    }
    private void startTrial(String expected,String raw){
        String kind=MovieLabPolicy.kind(raw);
        if(kind==null||expected.isEmpty()||!expected.equals(candidates.current())||!running||destroyed||!trusted())return;
        dismissInfo();closeTrial();
        final long token=++serial;activeToken=token;
        event("NATIVE_START trial="+token+" kind="+kind+" host="+MovieLabPolicy.host(raw));
        final Dialog dialog=new Dialog(activity);trial=dialog;
        LinearLayout box=new LinearLayout(activity);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(8),dp(8),dp(8),dp(8));
        TextView status=new TextView(activity);status.setText("原生 "+kind+" · 正在加载，原嵌入页暂不改变");box.addView(status);
        PlayerView view=new PlayerView(activity);view.setUseController(false);box.addView(view,new LinearLayout.LayoutParams(-1,0,1));
        Button back=new Button(activity);back.setText("返回原嵌入播放器");box.addView(back);
        dialog.setContentView(box);dialog.setOnDismissListener(d->{if(trial==dialog){event("NATIVE_RETURN trial="+token);trial=null;activeToken=0;release();restoreEmbed(token);}});
        back.setOnClickListener(v->dialog.dismiss());
        ExoPlayer p=new ExoPlayer.Builder(activity).build();player=p;view.setPlayer(p);
        p.addAnalyticsListener(new androidx.media3.exoplayer.analytics.AnalyticsListener(){
            @Override public void onLoadError(EventTime time,androidx.media3.exoplayer.source.LoadEventInfo load,androidx.media3.exoplayer.source.MediaLoadData media,java.io.IOException error,boolean canceled){
                if(player!=p)return;
                String stage=media.dataType==androidx.media3.common.C.DATA_TYPE_MANIFEST?"MANIFEST":media.dataType==androidx.media3.common.C.DATA_TYPE_MEDIA_INITIALIZATION?"INITIALIZATION":media.dataType==androidx.media3.common.C.DATA_TYPE_MEDIA?"MEDIA":"TYPE_"+media.dataType;
                String code=error.getClass().getSimpleName();
                if(error instanceof androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException)code+=" HTTP="+((androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException)error).responseCode;
                event("NATIVE_LOAD_ERROR trial="+token+" stage="+stage+" host="+MovieLabPolicy.host(load.uri.toString())+" category="+MovieLabPolicy.category(load.uri.toString())+" error="+code+" canceled="+canceled);
            }
        });
        p.addListener(new Player.Listener(){
            boolean switching,started,failed,firstFrame;
            @Override public void onPlaybackStateChanged(int state){
                if(player!=p||failed)return;
                event("NATIVE_STATE trial="+token+" state="+state);
                if(state==Player.STATE_READY&&!switching&&!started){
                    if(!p.getCurrentTracks().isTypeSupported(androidx.media3.common.C.TRACK_TYPE_VIDEO)){
                        event("NATIVE_NO_VIDEO trial="+token);failed=true;p.stop();status.setText("原生未检测到可播放的视频轨道；原嵌入页保持不变。");return;
                    }
                    switching=true;
                    suspendEmbed(expected,token,ok->{
                        if(player!=p||activeToken!=token){restoreEmbed(token);return;}
                        if(!ok){event("NATIVE_HANDOFF_FAILED trial="+token);failed=true;p.stop();status.setText("嵌入线路已变化或无法暂停；请返回后重新检测。");return;}
                        event("NATIVE_HANDOFF_OK trial="+token);started=true;view.setUseController(true);status.setText("原生已就绪，正在启动播放");p.play();
                    });
                }else if(state==Player.STATE_BUFFERING)status.setText("原生缓冲中");
                else if(state==Player.STATE_ENDED)status.setText("原生播放结束");
            }
            @Override public void onRenderedFirstFrame(){if(player==p&&!failed){event("NATIVE_FIRST_FRAME trial="+token);firstFrame=true;status.setText(p.isPlaying()?"原生正在播放 · "+kind:"原生已输出画面 · "+kind);}}
            @Override public void onIsPlayingChanged(boolean playing){if(player==p&&playing&&!failed){event("NATIVE_PLAYING trial="+token+" firstFrame="+firstFrame);status.setText(firstFrame?"原生正在播放 · "+kind:"原生已启动，等待视频画面");}}
            @Override public void onPlayerError(PlaybackException error){
                if(player!=p)return;failed=true;String reason=error.getErrorCodeName();Throwable c=error.getCause();
                for(int i=0;c!=null&&i<8;i++,c=c.getCause())if(c instanceof androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException){reason+=" / HTTP "+((androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException)c).responseCode;break;}
                event("NATIVE_ERROR trial="+token+" "+reason);restoreEmbed(token);status.setText("原生播放失败： "+reason+"；可返回原嵌入播放器。");
            }
        });
        dialog.show();if(dialog.getWindow()!=null)dialog.getWindow().setLayout(-1,-1);
        p.setMediaItem(new MediaItem.Builder().setUri(raw).setMimeType("HLS".equals(kind)?MimeTypes.APPLICATION_M3U8:"DASH".equals(kind)?MimeTypes.APPLICATION_MPD:MimeTypes.VIDEO_MP4).build());
        p.setPlayWhenReady(false);p.prepare();
        main.postDelayed(()->{if(player==p&&p.getPlaybackState()==Player.STATE_BUFFERING){event("NATIVE_TIMEOUT trial="+token);p.stop();restoreEmbed(token);status.setText("原生加载超时；可返回原嵌入播放器。");}},25000);
    }
    private void suspendEmbed(String expected,long token,java.util.function.Consumer<Boolean> callback){
        if(!trusted()||!expected.equals(candidates.current())){callback.accept(false);return;}
        // Control our own iframe element only, never inspect its foreign document.
        String js="(function(){var m=window.MovieClassroom,f=m&&m.frame;if(!f||!f.isConnected)return false;var k;try{k=location.hash+'|'+m.generation+'|'+new URL(f.src).hostname}catch(e){return false}if(k!=="
            +JSONObject.quote(expected)+")return false;var src=f.getAttribute('src');if(!src||src==='about:blank')return false;f.__yqxMovieLabHold={id:"+token+",src:src};f.src='about:blank';return true;})()";
        browser.evaluateJavascript(js,value->callback.accept("true".equals(value)));
    }
    private void restoreEmbed(long token){
        if(token==0||destroyed||!trusted())return;
        browser.evaluateJavascript("(function(){var m=window.MovieClassroom,f=m&&m.frame,h=f&&f.__yqxMovieLabHold;if(!h||h.id!=="+token+")return false;delete f.__yqxMovieLabHold;if(f.getAttribute('src')==='about:blank')f.src=h.src;return true;})()",null);
    }
    private void release(){if(player!=null){player.release();player=null;}}
    private void closeTrial(){long token=activeToken;activeToken=0;Dialog d=trial;trial=null;if(d!=null)d.dismiss();release();restoreEmbed(token);}
}
