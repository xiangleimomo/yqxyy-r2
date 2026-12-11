package com.yqxyy.english;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.media3.common.*;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy;
import org.json.JSONObject;
import java.util.*;

/**
 * App-owned player for the user's authorized media integrations.
 * Native preflight only; the existing video-study screen uses the same ExoPlayer engine.
 * The normal embed stays active until the study player reports ready.
 * No cookies, credentials, altered headers, proxies, DRM handling, or retry
 * around rejected access. All candidate URLs are ephemeral and unlogged.
 */
@androidx.media3.common.util.UnstableApi
public final class MovieNativeHandoff {
    private final Activity activity;
    private final WebView web;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final String origin;
    private final LinkedHashSet<String> candidates=new LinkedHashSet<>();
    private final HashSet<String> attempted=new HashSet<>();
    private volatile String session="";
    private volatile boolean accepting;
    private boolean destroyed, attached, dub, tv, committed, suppressed, offered;
    private long openedAt, offerSerial, activeOffer, expectedDuration, expectedPosition;
    private int probes;
    private ExoPlayer player, preparedPlayer;
    private String preparedUrl, lastFailure="NO_MEDIA";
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
                    }else if("result".equals(action)&&next.equals(session)&&offered&&d.optLong("offer",-1)==activeOffer){
                        if(!d.optBoolean("ok"))lastFailure="STUDY_ATTACH_FAILED";
                        finishOffer(activeOffer,d.optBoolean("ok"));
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
        if(!route.matches("#/movie/[A-Za-z0-9_.%-]{1,160}(?:/vs-[a-z0-9_-]{1,97})?")||!host.matches("[A-Za-z0-9.-]{1,253}")||revision<0)return "";
        if(!host.equals("embedbandit.com")&&!host.equals("vidrock.net")&&!(d.optBoolean("englishDub")&&host.equals("flixcloud.cc")))return "";
        return route+"|"+revision+"|"+host;
    }
    private boolean reusePrepared(){return session.endsWith("|vidrock.net");}
    private void diagnostic(String state,String detail){
        if(!reusePrepared()||!trusted())return;
        // Only fixed status codes; never log or display stream URLs, headers or tokens.
        android.util.Log.d("YQXMovieHandoff","VidRock "+state+" "+detail);
        web.evaluateJavascript("(function(){var m=window.MovieClassroom;if(m&&typeof m.onNativeHandoffStatus==='function')m.onNativeHandoffStatus("
            +JSONObject.quote(session)+","+JSONObject.quote(state)+","+JSONObject.quote(detail)+");})()",null);
    }
    private void releasePrepared(){ExoPlayer p=preparedPlayer;preparedPlayer=null;preparedUrl=null;if(p!=null)p.release();}
    ExoPlayer takePreparedPlayer(long offer,String url,String route){
        if(!offered||!trusted()||!MovieLabPolicy.canClaimPrepared(session,route,activeOffer,offer,preparedUrl,url))return null;
        ExoPlayer p=preparedPlayer;
        if(p==null||p.getPlayerError()!=null||p.getPlaybackState()!=Player.STATE_READY){releasePrepared();lastFailure="PREPARED_NOT_READY";return null;}
        preparedPlayer=null;preparedUrl=null;
        diagnostic("attached","REUSED_PLAYER");
        return p;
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
        if(!accepting||probes>=6||android.os.SystemClock.elapsedRealtime()-openedAt>45000){if(accepting)diagnostic("failed",lastFailure);accepting=false;return;}
        if(player!=null||offered||web.getVisibility()!=View.VISIBLE){ui.postDelayed(scan,1000);return;}
        // Give the iframe time to start its legitimate playback before probing.
        if(android.os.SystemClock.elapsedRealtime()-openedAt<2500){ui.postDelayed(scan,700);return;}
        String raw=null;
        synchronized(candidates){
            ArrayList<String> remaining=new ArrayList<>(candidates);remaining.removeAll(attempted);
            remaining.sort(Comparator.comparingInt(MovieNativeHandoff::rank));
            if(!remaining.isEmpty()){raw=remaining.get(0);attempted.add(raw);}
        }
        if(raw==null){ui.postDelayed(scan,800);return;}
        probes++;diagnostic("preflight","CHECKING_MEDIA");prepare(raw,session);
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
                    if(!eligible(p)){lastFailure="MEDIA_VALIDATION_REJECTED";next(p);return;}
                    long duration=p.getDuration();
                    player=null;
                    p.removeListener(this);
                    // 09 used to keep the verified ExoPlayer. Transfer ownership
                    // to NativeStudyPlayer instead of opening the same media twice.
                    if(reusePrepared()){preparedPlayer=p;preparedUrl=raw;}else p.release();
                    offered=true;final long offer=++offerSerial;activeOffer=offer;
                    diagnostic("ready","PREFLIGHT_OK");
                    String js="(function(){var m=window.MovieClassroom;if(!m||typeof m.acceptWebHandoff!=='function')return false;return m.acceptWebHandoff("
                        +JSONObject.quote(expected)+","+JSONObject.quote(raw)+","+offer+","+(duration/1000.0)+","+(expectedPosition/1000.0)+");})()";
                    web.evaluateJavascript(js,value->{if(offered&&activeOffer==offer&&!"true".equals(value)){lastFailure="STUDY_OFFER_REJECTED";finishOffer(offer,false);}});
                    ui.postDelayed(()->{if(offered&&activeOffer==offer){lastFailure="STUDY_ATTACH_TIMEOUT";finishOffer(offer,false);}},19000);
                }
            }
            @Override public void onPlayerError(PlaybackException error){
                if(player!=p)return;
                // Never modify the rejected request or retry it with credentials.
                lastFailure="PREFLIGHT_ERROR";diagnostic("preflight",lastFailure);next(p);
            }
        });
        p.setMediaItem(new MediaItem.Builder().setUri(raw).setMimeType(MimeTypes.APPLICATION_M3U8).build());
        p.setPlayWhenReady(false);p.prepare();
        ui.postDelayed(()->{if(player==p&&!committed){lastFailure="PREFLIGHT_TIMEOUT";next(p);}},10000);
    }
    private void next(ExoPlayer p){
        if(player!=p)return;player=null;p.release();ui.removeCallbacks(scan);ui.postDelayed(scan,250);
    }
    private void finishOffer(long offer,boolean ok){
        if(!offered||activeOffer!=offer)return;
        offered=false;activeOffer=0;releasePrepared();
        if(ok){committed=true;accepting=false;ui.removeCallbacks(scan);synchronized(candidates){candidates.clear();attempted.clear();}}
        else{ui.removeCallbacks(scan);ui.postDelayed(scan,250);}
    }
    private void release(){ExoPlayer p=player;player=null;if(p!=null)p.release();}
    void reset(){
        accepting=false;session="";ui.removeCallbacks(scan);suppressed=true;
        offered=false;activeOffer=0;release();releasePrepared();lastFailure="NO_MEDIA";synchronized(candidates){candidates.clear();attempted.clear();}
        committed=false;suppressed=false;expectedDuration=0;expectedPosition=0;probes=0;
    }
    void pause(){if(player!=null)player.pause();}
    void resume(){}
    void destroy(){reset();destroyed=true;ui.removeCallbacksAndMessages(null);if(attached)WebViewCompat.removeWebMessageListener(web,"YQXMovieHandoff");}
}
