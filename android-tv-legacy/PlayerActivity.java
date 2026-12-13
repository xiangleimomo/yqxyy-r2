package com.yqxyy.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.SurfaceView;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.Player;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.VideoSize;
import androidx.media3.exoplayer.ExoPlayer;
import android.widget.*;
import org.json.*;
import java.util.*;
import java.util.concurrent.*;
import java.io.*;

/** Legacy-only UI: keep VideoView for courses, use Media3 HLS with a plain SurfaceView for films. */
public final class PlayerActivity extends Activity {
  private final Handler ui=new Handler(Looper.getMainLooper());
  private final ExecutorService io=Executors.newSingleThreadExecutor();
  private JSONArray playlist;
  private int index, generation, line, resumeMs, lastSaved=-1;
  private String series;
  private boolean movie,ready;
  private VideoView video;
  private ExoPlayer exo;
  private SurfaceView surface;
  private boolean usingExo, automaticEngine;
  private String firstEngineFailure="";
  private static final String UA="Mozilla/5.0 (Linux; Android 5.1; M17) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  private TextView title,status,play,listeningButton;
  private boolean listening;
  private View listeningMask;
  private LinearLayout controls;
  private FrameLayout root;
  private TvAccount account;
  private final List<JSONObject> sources=new ArrayList<>(), web=new ArrayList<>();
  private final List<SubtitleHelper.Cue> subtitleCues=new ArrayList<>();
  private TextView captionView;
  private final Runnable captionTick=new Runnable(){public void run(){updateCaptionOverlay();ui.postDelayed(this,250);}};
  private final Runnable tick=new Runnable(){public void run(){save();ui.postDelayed(this,15000);}};
  @Override public void onCreate(Bundle state){
    super.onCreate(state);
    getWindow().setFlags(1024|128,1024|128);
    root=new FrameLayout(this);root.setBackgroundColor(Color.BLACK);setContentView(root);
    title=TvUi.text(this,"正在准备播放",20,Color.WHITE,true);
    title.setPadding(24,14,24,14);title.setBackgroundColor(0xcc101827);
    status=TvUi.text(this,"正在读取影片",18,Color.WHITE,true);
    status.setGravity(Gravity.CENTER);status.setPadding(24,20,24,20);status.setBackgroundColor(0xdd101827);
    root.addView(title,new FrameLayout.LayoutParams(-1,-2,Gravity.TOP));
    root.addView(status,new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
    HorizontalScrollView rail=new HorizontalScrollView(this);rail.setBackgroundColor(0xdd101827);
    controls=TvUi.row(this);rail.addView(controls);root.addView(rail,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));
    series=getIntent().getStringExtra("seriesTitle");if(series==null)series="一起学英语";
    movie=getIntent().getBooleanExtra("isMovie",false);
    button("上一集",()->skip(-1));button("-10秒",()->seek(-10000));play=button("播放 / 暂停",this::toggle);
    button("+10秒",()->seek(10000));button("下一集",()->skip(1));button("线路",this::chooseLine);
    listeningButton=button("熏听",this::toggleListening);
    button("字幕",this::searchSubtitles);
    button("返回",this::finish);play.requestFocus();
    try {
      String file=getIntent().getStringExtra("playlistFile");
      if(file!=null&&file.matches("tv-playlist-[a-zA-Z0-9-]+[.]json")){
        File f=new File(getCacheDir(),file);
        try(InputStream in=new FileInputStream(f);ByteArrayOutputStream out=new ByteArrayOutputStream()){
          byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(out.size()+n>24*1024*1024)throw new IOException("Playlist too large");out.write(b,0,n);}
          playlist=new JSONArray(new String(out.toByteArray(),java.nio.charset.StandardCharsets.UTF_8));
        }finally{f.delete();}
      }else playlist=new JSONArray(getIntent().getStringExtra("playlist"));
      if(playlist.length()==0)throw new IOException("没有剧集");
      index=Math.max(0,Math.min(playlist.length()-1,getIntent().getIntExtra("index",0)));
      resumeMs=Math.max(0,getIntent().getIntExtra("resumeSeconds",0))*1000;
      try{account=new TvAccount(getApplicationContext());}catch(Exception ignored){}
      load();ui.postDelayed(tick,15000);ui.postDelayed(captionTick,250);
    }catch(Exception|LinkageError e){fail("播放初始化失败："+e.getClass().getSimpleName());}
  }
  private TextView button(String label,Runnable action){
    TextView v=TvUi.button(this,label,()->{try{action.run();}catch(Exception|LinkageError e){fail("操作失败："+e.getClass().getSimpleName());}});
    LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-2,TvUi.dp(this,48));p.setMargins(4,4,4,4);controls.addView(v,p);return v;
  }
  private void fail(String s){status.setText(s);status.setVisibility(View.VISIBLE);android.util.Log.w("YQXYY-TV-Legacy",s);}
  private void releaseVideo(){
    ready=false;
    if(listeningMask!=null){root.removeView(listeningMask);listeningMask=null;}
    VideoView old=video;video=null;
    if(old!=null){try{old.setOnErrorListener(null);old.setOnCompletionListener(null);old.stopPlayback();}catch(Exception|LinkageError ignored){}root.removeView(old);}
    ExoPlayer oldExo=exo;exo=null;
    if(oldExo!=null)try{oldExo.release();}catch(Exception|LinkageError ignored){}
    if(surface!=null){root.removeView(surface);surface=null;}
  }
  private int position(){return exo!=null?(int)Math.min(Integer.MAX_VALUE,Math.max(0,exo.getCurrentPosition())):video!=null?Math.max(0,video.getCurrentPosition()):0;}
  private long duration(){return exo!=null?exo.getDuration():video!=null?video.getDuration():0;}
  private boolean preferExo(){
    JSONObject ep=episode();String story=getIntent().getStringExtra("legacySeriesId");
    return (story==null||story.isEmpty())&&ep!=null&&ep.optInt("tmdbId",0)>0;
  }
  private Map<String,String> mediaHeaders(){
    Map<String,String> headers=new HashMap<>();
    headers.put("Accept","*/*");headers.put("Accept-Language","en-US,en;q=0.9,zh-CN;q=0.8");
    headers.put("Referer","https://yqxxyy.netlify.app/");headers.put("Origin","https://yqxxyy.netlify.app");
    return headers;
  }
  private JSONObject episode(){return playlist==null?null:playlist.optJSONObject(index);}
  private void load(){
    generation++;releaseVideo();lastSaved=-1;line=0;firstEngineFailure="";sources.clear();web.clear();subtitleCues.clear();
    if(captionView!=null)captionView.setVisibility(View.GONE);
    final JSONObject ep=episode();if(ep==null){fail("剧集数据缺失");return;}
    title.setText(series+(movie?"":"  第 "+ep.optInt("season",1)+" 季 · 第 "+ep.optInt("number",1)+" 集"));
    fail("正在读取播放线路…");final int token=++generation;
    io.execute(()->{
      DirectRule rule=DirectRule.load(getApplicationContext());
      ui.post(()->{if(isFinishing()||isDestroyed()||token!=generation)return;
        try{resolve(ep,rule);}catch(Exception|LinkageError e){fail("线路解析失败："+e.getClass().getSimpleName());}
      });
    });
  }
  private void resolve(JSONObject ep,DirectRule rule)throws Exception{
    int season=ep.optInt("season",1),number=ep.optInt("number",1),id=ep.optInt("tmdbId",0);
    String media=ep.optString("mediaType",movie?"movie":"tv");
    Set<String> seen=new HashSet<>();
    JSONArray a=ep.optJSONArray("sources");
    // Match the pre-legacy TV 0.2.3 source priority: configured automatic
    // URL first for TMDB films; Little Fox keeps its explicit course URLs.
    String auto=rule.url(media,id,season,number);
    if(!auto.isEmpty()&&seen.add(auto))sources.add(new JSONObject().put("label","自动线路").put("url",auto));
    if(a!=null)for(int i=0;i<a.length();i++){JSONObject s=a.optJSONObject(i);if(s==null)continue;
      String kind=s.optString("kind"),u=s.optString("url");
      if("direct".equals(kind)&&MediaUrls.validDirect(u)&&seen.add(u))sources.add(s);
      else if("embed".equals(kind)&&u.startsWith("https://")&&seen.add(u))web.add(s);
    }
    if(id>0)for(int i=0;i<rule.providers.length();i++){
      JSONObject p=rule.providers.optJSONObject(i);if(p==null)continue;
      String u=p.optString("tv".equals(media)?"tv_url":"movie_url").replace("{tmdbId}",Integer.toString(id)).replace("{seasonNumber}",Integer.toString(season)).replace("{episodeNumber}",Integer.toString(number));
      if(u.startsWith("https://")&&seen.add(u))web.add(new JSONObject().put("url",u).put("label",p.optString("name","网页线路")));
    }
    if(sources.isEmpty()){fail("暂无可用直链，可按“线路”尝试网页播放。");return;}
    startLine(0);
  }
  private void startLine(int n){firstEngineFailure="";startLine(n,preferExo(),true);}
  private void startLine(int n,boolean engineExo,boolean autoEngine){
    if(n<0||n>=sources.size())return;
    final int token=++generation;
    releaseVideo();line=n;usingExo=engineExo;automaticEngine=autoEngine;
    final String url=sources.get(n).optString("url");
    fail((engineExo?"Media3 HLS":"系统播放器")+" · 正在连接线路 "+(n+1)+"…");
    android.util.Log.i("YQXYY-TV-Legacy","Engine="+(engineExo?"Media3":"VideoView")+" host="+Uri.parse(url).getHost()+" line="+(n+1));
    try{
      if(engineExo){startExo(url,token);}else{
        VideoView v=new VideoView(this);video=v;
        root.addView(v,0,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));
        ensureCaptionView();v.setFocusable(false);v.setKeepScreenOn(true);applyListeningMask();
        v.setOnPreparedListener(mp->{if(token!=generation)return;ready=true;if(resumeMs>0){v.seekTo(resumeMs);resumeMs=0;}v.start();status.setVisibility(View.GONE);});
        v.setOnErrorListener((mp,what,extra)->{
          if(token!=generation)return true;
          onFailure((extra==-1004?"系统播放器网络/读取错误 ":"系统播放器错误 ")+what+"/"+extra);return true;
        });
        v.setOnCompletionListener(mp->{if(token==generation)onFinished();});
        Map<String,String> headers=mediaHeaders();
        headers.put("User-Agent",UA);headers.put("android-allow-cross-domain-redirect","1");
        v.setVideoURI(Uri.parse(url),headers);v.start();
      }
      ui.postDelayed(()->{if(token==generation&&!ready)onFailure("连接超时");},30000);
    }catch(Exception|LinkageError e){if(token==generation)onFailure("播放器初始化失败："+e.getClass().getSimpleName());}
  }
  private void startExo(String url,int token){
    surface=new SurfaceView(this);surface.setKeepScreenOn(true);surface.setFocusable(false);
    root.addView(surface,0,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));ensureCaptionView();
    // Restore the exact default Media3 initialization used in TV 0.2.3.
    // Do not force a browser User-Agent, Origin or Referer for native HLS.
    ExoPlayer player=new ExoPlayer.Builder(this).build();
    exo=player;
    player.setVideoSurfaceView(surface);
    player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_VIDEO,listening).build());
    applyListeningMask();
    player.addListener(new Player.Listener(){
      @Override public void onPlaybackStateChanged(int state){
        if(token!=generation)return;
        if(state==Player.STATE_READY){ready=true;status.setVisibility(View.GONE);if(listening&&!player.getCurrentTracks().isTypeSelected(C.TRACK_TYPE_AUDIO)){listening=false;listeningButton.setText("熏听");player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_VIDEO,false).build());applyListeningMask();Toast.makeText(PlayerActivity.this,"当前线路没有可用音轨，已恢复视频",Toast.LENGTH_SHORT).show();}}
        else if(state==Player.STATE_ENDED)onFinished();
      }
      @Override public void onVideoSizeChanged(VideoSize size){
        if(token!=generation||surface==null||size.width<=0||size.height<=0)return;
        int w=root.getWidth(),h=root.getHeight();if(w<=0||h<=0)return;
        float ratio=size.width*size.pixelWidthHeightRatio/size.height;
        int width=w,height=Math.round(w/ratio);
        if(height>h){height=h;width=Math.round(h*ratio);}
        surface.setLayoutParams(new FrameLayout.LayoutParams(Math.max(1,width),Math.max(1,height),Gravity.CENTER));
      }
      @Override public void onPlayerError(PlaybackException error){
        if(token!=generation)return;
        Throwable cause=error.getCause();String reason=error.getErrorCodeName();
        if(cause instanceof androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException)
          reason+=" HTTP "+((androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException)cause).responseCode;
        else if(cause!=null)reason+=" · "+cause.getClass().getSimpleName();
        final String message=reason;
        ui.post(()->{if(token==generation)onFailure(message);});
      }
    });
    MediaItem.Builder item=new MediaItem.Builder().setUri(Uri.parse(url));
    String path=Uri.parse(url).getPath();
    if(path!=null&&path.toLowerCase(java.util.Locale.ROOT).endsWith(".m3u8"))item.setMimeType(MimeTypes.APPLICATION_M3U8);
    player.setMediaItem(item.build());
    if(resumeMs>0){player.seekTo(resumeMs);resumeMs=0;}
    player.prepare();player.play();
  }
  private void onFinished(){save();if(!movie&&index+1<playlist.length())skip(1);else fail("播放结束");}
  private void onFailure(String reason){
    if(captionView!=null)captionView.setVisibility(View.GONE);
    final int failedLine=line;
    final boolean fallback=automaticEngine&&usingExo;
    final int token=++generation;
    releaseVideo();
    if(fallback){
      firstEngineFailure=reason;
      fail("Media3 失败："+reason+"。尝试同一地址的系统播放器…");
      ui.post(()->{if(token==generation&&!isFinishing()&&!isDestroyed())startLine(failedLine,false,true);});
    }else if(automaticEngine&&failedLine+1<sources.size()){
      ui.post(()->{if(token==generation&&!isFinishing()&&!isDestroyed())startLine(failedLine+1);});
    }else fail((firstEngineFailure.isEmpty()?"":"Media3："+firstEngineFailure+"\n")+(usingExo?"Media3 · ":"系统 · ")+reason+"。可按“线路”切换播放器或网页线路。");
  }
  private void toggleListening(){
    if((!ready&&!listening)||(video==null&&exo==null))return;
    if(!listening&&exo!=null&&!exo.getCurrentTracks().isTypeSelected(C.TRACK_TYPE_AUDIO)){
      Toast.makeText(this,"当前没有可用音轨",Toast.LENGTH_SHORT).show();return;
    }
    listening=!listening;
    if(exo!=null)exo.setTrackSelectionParameters(exo.getTrackSelectionParameters().buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_VIDEO,listening).build());
    applyListeningMask();
    listeningButton.setText(listening?"看视频":"熏听");
  }
  private void applyListeningMask(){
    // Keep the legacy VideoView surface alive: hiding/detaching it can stop playback.
    // A black sibling covers picture pixels but stays below captions and controls.
    if(!listening){if(listeningMask!=null){root.removeView(listeningMask);listeningMask=null;}return;}
    if(listeningMask==null){listeningMask=new View(this);listeningMask.setBackgroundColor(Color.BLACK);listeningMask.setClickable(false);root.addView(listeningMask,1,new FrameLayout.LayoutParams(-1,-1));}
  }
  private void ensureCaptionView(){
    if(captionView!=null)return;
    captionView=new TextView(this);
    captionView.setTextColor(Color.WHITE);
    captionView.setTextSize(22);
    captionView.setGravity(Gravity.CENTER);
    captionView.setPadding(18,8,18,8);
    captionView.setBackgroundColor(0x99000000);
    captionView.setVisibility(View.GONE);
    captionView.setClickable(false);
    FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
    lp.setMargins(TvUi.dp(this,28),0,TvUi.dp(this,28),TvUi.dp(this,84));
    root.addView(captionView,1,lp);
  }

  private void updateCaptionOverlay(){
    if(captionView==null)return;
    if((video==null&&exo==null)||!ready||subtitleCues.isEmpty()){
      captionView.setVisibility(View.GONE);return;
    }
    long now=position();
    StringBuilder active=new StringBuilder();
    for(SubtitleHelper.Cue cue:subtitleCues){
      if(cue.startMs<=now&&cue.endMs>now){
        if(active.length()>0)active.append('\n');
        active.append(cue.text);
      }
    }
    captionView.setText(active.toString());
    captionView.setVisibility(active.length()==0?View.GONE:View.VISIBLE);
  }

  private void searchSubtitles(){searchSubtitles("");}
  private void searchSubtitles(String imdbId){
    JSONObject ep=episode();if(ep==null)return;
    String media=ep.optString("mediaType",movie?"movie":"tv");
    String query=getIntent().getStringExtra("subtitleTitle");
    if(query==null||query.trim().isEmpty())query=series;
    final String titleQuery=query;
    final int year=getIntent().getIntExtra("seriesYear",0);
    final int season=ep.optInt("season",1),number=ep.optInt("number",1);
    Toast.makeText(this,"正在查找英文字幕…",Toast.LENGTH_SHORT).show();
    io.execute(()->{
      try{
        JSONObject result=SubtitleHelper.search(getApplicationContext(),titleQuery,year,media,season,number,imdbId);
        ui.post(()->showSubtitleResults(result,media,season,number));
      }catch(Exception error){
        ui.post(()->Toast.makeText(this,"字幕搜索失败："+error.getMessage(),Toast.LENGTH_LONG).show());
      }
    });
  }

  private void showSubtitleResults(JSONObject result,String media,int season,int number){
    if(isFinishing()||isDestroyed())return;
    JSONArray matches=result.optJSONArray("films");
    if(matches!=null&&matches.length()>0){
      String[] labels=new String[matches.length()];
      for(int i=0;i<labels.length;i++){
        JSONObject item=matches.optJSONObject(i);
        labels[i]=item==null?"未知影片":item.optString("name","未知影片")+
          (item.optString("year","").isEmpty()?"":" · "+item.optString("year"));
      }
      new AlertDialog.Builder(this).setTitle("确认字幕对应的影片")
        .setItems(labels,(dialog,which)->{
          JSONObject selected=matches.optJSONObject(which);
          if(selected!=null)searchSubtitles(selected.optString("id",""));
        }).setNegativeButton("取消",null).show();
      return;
    }
    JSONArray list=result.optJSONArray("list");
    if(list==null||list.length()==0){
      Toast.makeText(this,result.optString("message","暂未找到英文字幕"),Toast.LENGTH_LONG).show();return;
    }
    String[] labels=new String[list.length()];
    for(int i=0;i<labels.length;i++){
      JSONObject item=list.optJSONObject(i);
      labels[i]=item==null?"字幕版本":item.optString("label","English")+
        (item.optDouble("fps",0)>0?" · "+item.optDouble("fps")+" fps":"");
    }
    String dialogTitle="tv".equals(media)?"选择英文字幕 · 第"+season+"季 第"+number+"集":"选择英文字幕";
    new AlertDialog.Builder(this).setTitle(dialogTitle)
      .setItems(labels,(dialog,which)->{
        JSONObject selected=list.optJSONObject(which);
        if(selected!=null)downloadSubtitle(selected,media,season,number);
      }).setNegativeButton("取消",null).show();
  }

  private void downloadSubtitle(JSONObject selected,String media,int season,int number){
    Toast.makeText(this,"正在下载并加载字幕…",Toast.LENGTH_SHORT).show();
    io.execute(()->{
      try{
        JSONObject result=SubtitleHelper.download(getApplicationContext(),selected,media,season,number);
        List<SubtitleHelper.Cue> cues=SubtitleHelper.parseVtt(result.optString("text",""));
        if(cues.isEmpty())throw new IllegalStateException("字幕文件没有可识别的时间轴");
        ui.post(()->{
          if(isFinishing()||isDestroyed())return;
          subtitleCues.clear();subtitleCues.addAll(cues);
          ensureCaptionView();updateCaptionOverlay();
          Toast.makeText(this,"已加载字幕："+result.optString("label","English"),Toast.LENGTH_LONG).show();
        });
      }catch(Exception error){
        ui.post(()->Toast.makeText(this,"字幕下载失败："+error.getMessage(),Toast.LENGTH_LONG).show());
      }
    });
  }

  private void chooseLine(){
    List<String> labels=new ArrayList<>();
    for(JSONObject s:sources){String name=s.optString("label","直链");labels.add("Media3 · "+name);labels.add("系统 · "+name);}
    for(JSONObject s:web)labels.add("网页 · "+s.optString("label","网页线路"));
    if(labels.isEmpty()){fail("暂无线路");return;}
    new AlertDialog.Builder(this).setTitle("选择线路 / 播放器").setItems(labels.toArray(new String[0]),(d,n)->{
      if(n<sources.size()*2){save();firstEngineFailure="";resumeMs=ready?position():resumeMs;startLine(n/2,n%2==0,false);}
      else {save();if(video!=null&&ready)video.pause();if(exo!=null)exo.pause();Intent i=new Intent(this,WebPlayerActivity.class);i.putExtra("url",web.get(n-sources.size()*2).optString("url"));startActivity(i);}
    }).setNegativeButton("取消",null).show();
  }
  private void skip(int step){if(movie||playlist==null)return;int n=index+step;if(n<0||n>=playlist.length())return;save();index=n;resumeMs=0;load();}
  private void seek(int delta){if(!ready)return;int target=Math.max(0,position()+delta);if(exo!=null)exo.seekTo(target);else if(video!=null)video.seekTo(target);}
  private void toggle(){if(!ready)return;if(exo!=null){if(exo.isPlaying())exo.pause();else exo.play();}else if(video!=null){if(video.isPlaying())video.pause();else video.start();}}
  private void save(){
    if(account==null||!account.hasAccount()||(video==null&&exo==null)||!ready)return;
    try{
      int sec=position()/1000;if(sec<=0||sec==lastSaved)return;lastSaved=sec;
      JSONObject ep=episode();String id=ep.optString("id"),story=getIntent().getStringExtra("legacySeriesId");
      String key;
      JSONObject data=new JSONObject();
      if(story!=null&&!story.isEmpty()){key="anim-"+story;data.put("href","#/lesson/"+story+"/"+ep.optInt("number",1)).put("seriesId",story).put("episodeId",ep.optInt("number",1));}
      else{if(id.startsWith("legacy-movie-"))id=id.substring(13);if(id.isEmpty())return;key="film-"+id;data.put("href","#/movie/"+id);}
      data.put("seconds",sec).put("completed",duration()>0&&position()>=duration()-1000);
      String seriesKey=getIntent().getStringExtra("seriesKey");
      if(seriesKey!=null&&!seriesKey.isEmpty())data.put("seriesKey",seriesKey).put("seasonNumber",ep.optInt("season",1)).put("episodeId",ep.optInt("number",1));
      io.execute(()->{try{account.markWatched(key,data);if(seriesKey!=null&&!seriesKey.isEmpty()&&!seriesKey.equals(key))account.markWatched(seriesKey,data);}catch(Exception ignored){}});
    }catch(Exception ignored){}
  }
  @Override public boolean onKeyDown(int key,KeyEvent e){if(key==KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE){toggle();return true;}return super.onKeyDown(key,e);}
  @Override protected void onPause(){save();if(video!=null&&ready)try{video.pause();}catch(Exception ignored){}if(exo!=null)exo.pause();super.onPause();}
  @Override protected void onDestroy(){save();generation++;ui.removeCallbacksAndMessages(null);releaseVideo();io.shutdown();super.onDestroy();}
}
