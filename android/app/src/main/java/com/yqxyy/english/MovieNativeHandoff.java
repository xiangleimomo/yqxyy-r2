package com.yqxyy.english;

import android.app.Activity;
import android.app.Dialog;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.media3.common.*;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy;
import androidx.media3.ui.PlayerView;
import org.json.JSONObject;
import java.util.*;

/**
 * App-owned player for the user's authorized media integrations.
 * The normal embed stays active until a candidate has passed native checks.
 * No cookies, credentials, altered headers, proxies, DRM handling, or retry
 * around rejected access. All candidate URLs are ephemeral and unlogged.
 */
@androidx.media3.common.util.UnstableApi
final class MovieNativeHandoff {
    private final Activity activity;
    private final WebView web;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final String origin;
    private final LinkedHashSet<String> candidates=new LinkedHashSet<>();
    private final HashSet<String> attempted=new HashSet<>();
    private volatile String session="";
    private volatile boolean accepting;
    private boolean destroyed, attached, dub, tv, committed, suppressed;
    private long openedAt, token, expectedDuration, expectedPosition;
    private int probes;
    private ExoPlayer player;
    private Dialog dialog;
    private final Runnable scan=this::scan;

    MovieNativeHandoff(Activity a,WebView w){
        activity=a;web=w;
        android.net.Uri u=android.net.Uri.parse(BuildConfig.APP_URL);
        origin=u.getScheme()+"://"+u.getAuthority();
        if(!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))return;
        WebViewCompat.addWebMessageListener(web,"YQXMovieHandoff",Collections.singleton(origin),
            (view,message,sourceOrigin,isMainFrame,reply)->{
                if(destroyed||!isMainFrame||!trusted()||!origin.equals(sourceOrigin.toString().replaceAll("/$","")))return;
                String raw=message.getData();if(raw==null||raw.length()>2048)return;
                try{
                    JSONObject d=new JSONObject(raw);
                    String action=d.optString("action");
                    if("clear".equals(action)){reset();return;}
                    String next=key(d);if(next.isEmpty())return;
                    if("begin".equals(action)){
                        reset();session=next;dub=d.optBoolean("englishDub");tv=d.optBoolean("tv");
                        accepting=true;openedAt=android.os.SystemClock.elapsedRealtime();ui.postDelayed(scan,1000);
                    }else if("progress".equals(action)&&next.equals(session)){
                        double duration=d.optDouble("duration",0),position=d.optDouble("position",0);
                        if(Double.isFinite(duration)&&duration>0&&duration<86400)expectedDuration=(long)(duration*1000);
                        if(Double.isFinite(position)&&position>=0&&position<86400)expectedPosition=(long)(position*1000);
                    }
                }catch(Exception ignored){}
            });
        attached=true;
    }
    private boolean trusted(){
        try{android.net.Uri u=android.net.Uri.parse(web.getUrl());return origin.equals(u.getScheme()+"://"+u.getAuthority());}
        catch(Exception e){return false;}
    }
    private static String key(JSONObject d){
        String route=d.optString("route"),host=d.optString("host");long revision=d.optLong("revision",-1);
        if(!route.matches("#/movie/[A-Za-z0-9_.%-]{1,160}")||!host.matches("[A-Za-z0-9.-]{1,253}")||revision<0)return "";
        if(!host.equals("vixsrc.to")&&!host.equals("vidrock.net")&&!(d.optBoolean("englishDub")&&host.equals("flixcloud.cc")))return "";
        return route+"|"+revision+"|"+host;
    }
    void observe(WebResourceRequest request){
        String current=session;
        if(!accepting||current.isEmpty()||!"GET".equalsIgnoreCase(request.getMethod()))return;
        String raw=request.getUrl().toString();
        if(!"HLS".equals(MovieLabPolicy.kind(raw))||PlayerAdGuard.isKnownAdHost(request.getUrl().getHost()))return;
        synchronized(candidates){
            if(accepting&&session.equals(current)&&candidates.size()<24)candidates.add(raw);
        }
    }
    private void scan(){
        if(destroyed||suppressed||committed||session.isEmpty()||!trusted())return;
        if(!accepting||probes>=6||android.os.SystemClock.elapsedRealtime()-openedAt>45000){accepting=false;return;}
        if(player!=null||web.getVisibility()!=View.VISIBLE){ui.postDelayed(scan,1000);return;}
        // Give the iframe time to start its legitimate playback before probing.
        if(android.os.SystemClock.elapsedRealtime()-openedAt<2500){ui.postDelayed(scan,700);return;}
        String raw=null;
        synchronized(candidates){
            ArrayList<String> remaining=new ArrayList<>(candidates);remaining.removeAll(attempted);
            remaining.sort(Comparator.comparingInt(MovieNativeHandoff::rank));
            if(!remaining.isEmpty()){raw=remaining.get(0);attempted.add(raw);}
        }
        if(raw==null){ui.postDelayed(scan,800);return;}
        probes++;prepare(raw,session);
    }
    private static int rank(String raw){
        try{String p=new java.net.URI(raw).getPath().toLowerCase(Locale.ROOT);
            return p.contains("master")?0:p.contains("index")?1:2;
        }catch(Exception e){return 3;}
    }
    private boolean eligible(ExoPlayer p){
        long duration=p.getDuration();
        // Reject short clips, live/unknown duration, and audio-only candidates.
        if(duration==C.TIME_UNSET||duration<(tv?45000:180000)||duration>12*3600000L||p.isCurrentMediaItemLive()||!p.getCurrentTracks().isTypeSelected(C.TRACK_TYPE_VIDEO))return false;
        if(expectedDuration>0&&Math.abs(duration-expectedDuration)>Math.max(15000,expectedDuration/20))return false;
        boolean english=false,explicitOther=false,selectedAudio=false;
        for(Tracks.Group group:p.getCurrentTracks().getGroups())if(group.getType()==C.TRACK_TYPE_AUDIO){
            for(int i=0;i<group.length;i++)if(group.isTrackSelected(i)){
                selectedAudio=true;String l=group.getTrackFormat(i).language;
                if(l!=null&&!l.isEmpty()&&!l.equalsIgnoreCase("und")){
                    if(l.equalsIgnoreCase("en")||l.equalsIgnoreCase("eng")||l.toLowerCase(Locale.ROOT).startsWith("en-"))english=true;
                    else explicitOther=true;
                }
            }
        }
        // The English-dub source may not expose language metadata: in that
        // case keep the original, known-edition embed instead of guessing.
        return selectedAudio&&(!dub||english)&&(!explicitOther||english);
    }
    private void prepare(String raw,String expected){
        ExoPlayer p=new ExoPlayer.Builder(activity)
            .setMediaSourceFactory(new DefaultMediaSourceFactory(activity).setLoadErrorHandlingPolicy(new DefaultLoadErrorHandlingPolicy(0)))
            .build();
        player=p;
        p.setTrackSelectionParameters(p.getTrackSelectionParameters().buildUpon().setPreferredAudioLanguage("en").setPreferredTextLanguage("en").build());
        p.addListener(new Player.Listener(){
            @Override public void onPlaybackStateChanged(int state){
                if(player!=p||!expected.equals(session)||suppressed)return;
                if(state==Player.STATE_READY&&!committed){
                    if(!eligible(p)){next(p);return;}
                    committed=true;accepting=false;
                    final long t=++token;
                    String js="(function(){var m=window.MovieClassroom,f=m&&m.frame;if(!f||!f.isConnected)return false;var k;try{k=location.hash+'|'+m.generation+'|'+new URL(f.src).hostname}catch(e){return false}if(k!=="+JSONObject.quote(expected)+")return false;f.__yqxHandoffHold={id:"+t+",src:f.getAttribute('src')};f.src='about:blank';return true;})()";
                    web.evaluateJavascript(js,value->{
                        if(player!=p||!expected.equals(session)||!trusted()||!"true".equals(value)){restore(t);if(player==p){committed=false;accepting=true;next(p);}return;}
                        show(p,t);
                    });
                }
            }
            @Override public void onPlayerError(PlaybackException error){
                if(player!=p)return;
                if(committed){endDialog();return;}
                // Never modify the rejected request or retry it with credentials.
                next(p);
            }
        });
        p.setMediaItem(new MediaItem.Builder().setUri(raw).setMimeType(MimeTypes.APPLICATION_M3U8).build());
        p.setPlayWhenReady(false);p.prepare();
        ui.postDelayed(()->{if(player==p&&!committed)next(p);},10000);
    }
    private void next(ExoPlayer p){
        if(player!=p)return;player=null;p.release();ui.removeCallbacks(scan);ui.postDelayed(scan,250);
    }
    private void show(ExoPlayer p,long t){
        Dialog d=new Dialog(activity);dialog=d;
        LinearLayout layout=new LinearLayout(activity);layout.setOrientation(LinearLayout.VERTICAL);
        TextView status=new TextView(activity);status.setText("光影课堂 · 自有播放器");layout.addView(status);
        PlayerView view=new PlayerView(activity);view.setPlayer(p);view.setUseController(true);
        layout.addView(view,new LinearLayout.LayoutParams(-1,0,1));
        Button back=new Button(activity);back.setText("返回嵌入播放器 / 切换线路");layout.addView(back);
        back.setOnClickListener(v->d.dismiss());
        d.setContentView(layout);
        d.setOnDismissListener(x->{if(dialog==d){dialog=null;suppressed=true;release();restore(t);}});
        d.show();if(d.getWindow()!=null)d.getWindow().setLayout(-1,-1);
        if(expectedPosition>0&&expectedPosition<p.getDuration()-1000)p.seekTo(expectedPosition);
        p.play();
        ui.postDelayed(()->{if(player==p&&p.getPlaybackState()==Player.STATE_BUFFERING)endDialog();},15000);
    }
    private void restore(long t){
        if(destroyed||!trusted()||t==0)return;
        web.evaluateJavascript("(function(){var m=window.MovieClassroom,f=m&&m.frame,h=f&&f.__yqxHandoffHold;if(!h||h.id!=="+t+")return;delete f.__yqxHandoffHold;if(f.getAttribute('src')==='about:blank')f.src=h.src;})()",null);
    }
    private void release(){ExoPlayer p=player;player=null;if(p!=null)p.release();}
    private void endDialog(){Dialog d=dialog;if(d!=null)d.dismiss();else{suppressed=true;release();restore(token);}}
    void reset(){
        accepting=false;session="";ui.removeCallbacks(scan);suppressed=true;
        endDialog();synchronized(candidates){candidates.clear();attempted.clear();}
        committed=false;suppressed=false;expectedDuration=0;expectedPosition=0;probes=0;
    }
    void pause(){if(player!=null)player.pause();}
    void resume(){}
    void destroy(){reset();destroyed=true;ui.removeCallbacksAndMessages(null);if(attached)WebViewCompat.removeWebMessageListener(web,"YQXMovieHandoff");}
}
