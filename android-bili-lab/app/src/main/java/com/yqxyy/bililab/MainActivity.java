package com.yqxyy.bililab;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.graphics.Color;
import android.view.View;
import android.view.ViewGroup;
import android.widget.*;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.Player;
import androidx.media3.common.PlaybackException;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.ui.PlayerView;
import org.json.*;
import java.net.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import android.os.Handler;
import android.os.Looper;

@androidx.annotation.OptIn(markerClass = androidx.media3.common.util.UnstableApi.class)
public class MainActivity extends Activity {
 private ExoPlayer player;
 private PlayerView view;
 private EditText input,direct;
 private TextView status,caption,clock,logs;
 private LinearLayout tracks,cueList;
 private ScrollView cueScroll;
 private Button resolve,loopButton;
 private final Handler handler=new Handler(Looper.getMainLooper());
 private final ExecutorService io=Executors.newSingleThreadExecutor();
 private final ArrayList<Cue> cues=new ArrayList<>();
 private int active=-1,selected=-1,generation=0,subtitleGeneration=0;
 private boolean loop=false; private volatile boolean dead=false; private volatile int sessionGeneration=0;
 private boolean playbackVerified=false; private boolean mediaRefused=false; private int playbackAttempt=0; private long verifyStart=-1; private long verifyLast=-1; private long verifyAdvance=0;
 private final int blue=Color.rgb(20,83,150);
 private static final class Cue {long start,end;String text;Cue(long s,long e,String t){start=s;end=e;text=t;}}
 private final Runnable tick=new Runnable(){public void run(){if(dead)return;sync();handler.postDelayed(this,100);}};
 private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
 private TextView label(String s,int size){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(Color.rgb(24,36,54));return t;}
 private LinearLayout column(){LinearLayout x=new LinearLayout(this);x.setOrientation(LinearLayout.VERTICAL);return x;}
 private LinearLayout row(){LinearLayout x=new LinearLayout(this);x.setOrientation(LinearLayout.HORIZONTAL);return x;}
 private Button button(String s,Runnable r){Button b=new Button(this);b.setAllCaps(false);b.setText(s);b.setOnClickListener(v->r.run());return b;}
 private void addRowButton(LinearLayout r,Button b){r.addView(b,new LinearLayout.LayoutParams(0,dp(48),1));}
 private EditText field(String hint,String value){EditText x=new EditText(this);x.setSingleLine();x.setTextSize(14);x.setHint(hint);x.setText(value);return x;}
 private void msg(String s){status.setText(s);logs.append("\n"+s);}
 @Override public void onCreate(Bundle b){super.onCreate(b);BiliSession.configure(this);getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  LinearLayout root=column();root.setPadding(dp(12),dp(8),dp(12),dp(8));root.setBackgroundColor(Color.rgb(248,250,253));setContentView(root);
  root.addView(label("B站英语精读 · 播放实验室",21));root.addView(label("独立安卓测试版 · 分轨HTTP诊断 · V0.7",12));
  input=field("BV号 / B站视频链接","BV1u1pq62EMv");root.addView(input);
  LinearLayout actions=row();resolve=button("解析并播放",this::resolve);addRowButton(actions,resolve);addRowButton(actions,button("本地视频",()->pick(10,"video/*")));root.addView(actions);
  direct=field("已获授权的 HTTPS MP4 或 MPD 地址","");root.addView(direct);
  LinearLayout options=row();addRowButton(options,button("加载地址",this::direct));addRowButton(options,button("导入字幕",()->pick(11,"*/*")));root.addView(options);
  LinearLayout comparison=row();addRowButton(comparison,button("开放视频对照",this::openSample));addRowButton(comparison,button("浏览器对照",this::openDirectBrowser));root.addView(comparison);
  status=label("等待测试",13);root.addView(status);
  player=new ExoPlayer.Builder(this).build();view=new PlayerView(this);view.setPlayer(player);view.setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING);view.setKeepScreenOn(true);root.addView(view,new LinearLayout.LayoutParams(-1,dp(195)));
  caption=label("",16);caption.setGravity(android.view.Gravity.CENTER);caption.setMinHeight(dp(44));root.addView(caption);
  LinearLayout controls=row();addRowButton(controls,button("上一句",()->seek(Math.max(0,(active>=0?active:selected)-1))));addRowButton(controls,button("重播",()->seek(Math.max(0,active>=0?active:selected))));addRowButton(controls,button("下一句",()->seek(Math.min(cues.size()-1,(active>=0?active:selected)+1))));loopButton=button("循环关",()->{if(cues.isEmpty())return;loop=!loop;loopButton.setText(loop?"循环开":"循环关");if(loop)seek(Math.max(0,active>=0?active:selected));});addRowButton(controls,loopButton);root.addView(controls);
  LinearLayout r=row();Spinner speed=new Spinner(this);String[] rates={"0.5","0.75","1","1.25","1.5","2"};speed.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,rates));speed.setSelection(2);speed.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){public void onItemSelected(AdapterView<?> a,View v,int p,long id){player.setPlaybackSpeed(Float.parseFloat(rates[p]));}public void onNothingSelected(AdapterView<?> a){}});r.addView(speed,new LinearLayout.LayoutParams(dp(100),dp(44)));clock=label("00:00",13);r.addView(clock);root.addView(r);
  HorizontalScrollView hs=new HorizontalScrollView(this);tracks=row();hs.addView(tracks);root.addView(hs,new LinearLayout.LayoutParams(-1,-2));
  cueScroll=new ScrollView(this);cueList=column();cueScroll.addView(cueList);root.addView(cueScroll,new LinearLayout.LayoutParams(-1,0,1));
  logs=label("诊断日志（仅记录状态，不保存凭据或直链）",11);logs.setTextIsSelectable(true);LinearLayout diagnostic=row();addRowButton(diagnostic,button("查看完整诊断",()->new android.app.AlertDialog.Builder(this).setTitle("完整诊断").setMessage(logs.getText()).setPositiveButton("关闭",null).setNeutralButton("复制",(d,w)->copyLog()).show()));addRowButton(diagnostic,button("复制诊断",this::copyLog));root.addView(diagnostic);ScrollView ls=new ScrollView(this);ls.addView(logs);root.addView(ls,new LinearLayout.LayoutParams(-1,dp(72)));
  player.addListener(new Player.Listener(){@Override public void onIsPlayingChanged(boolean playing){if(playing)msg("开始播放，请确认声音和画面");}@Override public void onPlayerError(PlaybackException e){if(!mediaRefused)msg(playbackError(e));}@Override public void onPlaybackStateChanged(int s){if(s==Player.STATE_READY)msg("媒体已就绪 "+stamp(player.getDuration()));}});
  handler.post(tick);setCues(new ArrayList<Cue>());
 }
 private void copyLog(){android.content.ClipboardManager c=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);if(c!=null){c.setPrimaryClip(android.content.ClipData.newPlainText("Bili Lab",logs.getText()));Toast.makeText(this,"诊断已复制",Toast.LENGTH_SHORT).show();}}
 private void pick(int code,String mime){Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(mime);startActivityForResult(i,code);}
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(result!=RESULT_OK||data==null||data.getData()==null)return;Uri u=data.getData();if(request==10){generation++;sessionGeneration++;subtitleGeneration++;resolve.setEnabled(true);tracks.removeAllViews();setCues(new ArrayList<Cue>());play(u,null);}else if(request==11){final int n=++subtitleGeneration;io.execute(()->{try(InputStream in=getContentResolver().openInputStream(u)){ArrayList<Cue> a=parse(read(in,4_000_000));runOnUiThread(()->{if(!dead&&n==subtitleGeneration)setCues(a);});}catch(Exception e){runOnUiThread(()->{if(!dead&&n==subtitleGeneration)msg("字幕导入失败："+e.getMessage());});}});}}
 private static String read(InputStream in,int limit)throws IOException{if(in==null)throw new IOException("无数据");ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(out.size()+n>limit)throw new IOException("文件过大");out.write(b,0,n);}return out.toString("UTF-8");}
 private static String https(String s){try{if(s.startsWith("//"))s="https:"+s;Uri u=Uri.parse(s);if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null)return "";return s;}catch(Exception e){return "";}}
 private static String get(String url)throws Exception{if(https(url).isEmpty())throw new IOException("不安全地址");HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();c.setConnectTimeout(8000);c.setReadTimeout(8000);c.setInstanceFollowRedirects(false);c.setRequestProperty("Accept","application/json");try{int s=c.getResponseCode();if(s!=200)throw new IOException("HTTP "+s);try(InputStream in=c.getInputStream()){return read(in,4_000_000);}}finally{c.disconnect();}}
 private JSONObject api(String path)throws Exception{final int current=sessionGeneration;JSONObject j=BiliSession.get(path,()->dead||current!=sessionGeneration);if(j.optInt("code",-1)!=0){int code=j.optInt("code");if(BiliAccessException.riskCode(code))BiliSession.noteRefusal();throw new IOException("B站 "+code+" "+j.optString("message"));}JSONObject data=j.optJSONObject("data");if(data==null)throw new IOException("B站返回成功但没有 data 对象");return data;}
 private void direct(){String u=https(direct.getText().toString().trim());if(u.isEmpty()){msg("请输入 HTTPS 媒体地址");return;}if(isBiliDirect(u)){msg("B站媒体流请通过正常解析入口处理。");return;}generation++;sessionGeneration++;subtitleGeneration++;resolve.setEnabled(true);tracks.removeAllViews();setCues(new ArrayList<Cue>());play(Uri.parse(u),Uri.parse(u).getPath().endsWith(".mpd")?MimeTypes.APPLICATION_MPD:null);}
 private static String playbackError(PlaybackException e){for(Throwable t=e;t!=null;t=t.getCause()){if(t instanceof androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException){int code=((androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException)t).responseCode;return "媒体请求失败：HTTP "+code+(code==401||code==403||code==412?"，服务器限制访问，已停止请求。":"，请核对网络或重新解析。");}}return "播放失败："+e.getErrorCodeName()+" "+e.getMessage();}
 private void play(Uri uri,String mime){resetVerification();playbackAttempt++;mediaRefused=false;player.stop();MediaItem.Builder b=new MediaItem.Builder().setUri(uri);if(mime!=null)b.setMimeType(mime);player.setMediaItem(b.build());player.prepare();player.play();msg("正在加载候选媒体，尚未确认播放成功");}
 // Public-stream selection and merging pattern adapted from kid-player (MIT).
 // See THIRD_PARTY_NOTICES.txt for the upstream license.
 private static ArrayList<String> streamCandidates(JSONObject x){ArrayList<String> list=new ArrayList<>();if(x==null)return list;for(String key:new String[]{"baseUrl","base_url","url"}){String u=x.optString(key,"");if(!u.isEmpty())list.add(u);}for(String key:new String[]{"backupUrl","backup_url"}){JSONArray a=x.optJSONArray(key);if(a!=null)for(int i=0;i<a.length();i++){String u=a.optString(i,"");if(!u.isEmpty())list.add(u);}}return list;}
 private static String streamUrl(JSONObject x){return MediaUrlPolicy.choose(streamCandidates(x));}
 private static JSONObject videoChoice(JSONArray video){JSONObject choice=null;int quality=-1;if(video!=null)for(int i=0;i<video.length();i++){JSONObject stream=video.optJSONObject(i);if(stream==null)continue;int q=stream.optInt("id",-1);if(stream.optString("codecs").startsWith("avc")&&q<=32&&q>quality&&!streamUrl(stream).isEmpty()){choice=stream;quality=q;}}return choice;}
 private static JSONObject audioChoice(JSONArray audio){if(audio!=null)for(int i=0;i<audio.length();i++){JSONObject stream=audio.optJSONObject(i);if(stream!=null&&stream.optString("codecs").startsWith("mp4a")&&!streamUrl(stream).isEmpty())return stream;}return null;}
 private void playBili(String video,String audio,String bv){
   resetVerification();final int attempt=++playbackAttempt;mediaRefused=false;player.stop();
   androidx.media3.datasource.DefaultHttpDataSource.Factory http=new androidx.media3.datasource.DefaultHttpDataSource.Factory().setUserAgent("BiliEnglishLab/0.7 Android").setConnectTimeoutMs(12000).setReadTimeoutMs(15000).setAllowCrossProtocolRedirects(false);
   // Actual source page of this publicly selected video, not a login credential.
   Map<String,String> headers=new LinkedHashMap<>();headers.put("Referer","https://www.bilibili.com/video/"+bv);headers.put("Accept","video/mp4,audio/mp4,application/octet-stream,*/*;q=0.8");http.setDefaultRequestProperties(headers);
   logs.append("\n请求头：真实来源页 Referer / 本机 APP User-Agent / 媒体 Accept；Range 由 Media3 管理");
   androidx.media3.exoplayer.source.ProgressiveMediaSource.Factory factory=new androidx.media3.exoplayer.source.ProgressiveMediaSource.Factory(http);
   factory.setLoadErrorHandlingPolicy(new androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy(){
     @Override public long getRetryDelayMsFor(androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy.LoadErrorInfo info){return HttpDiagnostic.isDenial(HttpDiagnostic.status(info.exception))?androidx.media3.common.C.TIME_UNSET:super.getRetryDelayMsFor(info);}
   });
   androidx.media3.exoplayer.source.ProgressiveMediaSource picture=factory.createMediaSource(MediaItem.fromUri(video));
   attachTrackDiagnostic(picture,audio.isEmpty()?"单文件":"视频轨",attempt);
   if(audio.isEmpty())player.setMediaSource(picture);
   else{androidx.media3.exoplayer.source.ProgressiveMediaSource sound=factory.createMediaSource(MediaItem.fromUri(audio));attachTrackDiagnostic(sound,"音频轨",attempt);player.setMediaSource(new androidx.media3.exoplayer.source.MergingMediaSource(picture,sound));}
   msg(audio.isEmpty()?"已取得公开单文件候选媒体，正在加载":"已取得 H.264 + AAC 独立轨道，正在合并播放");
   player.prepare();player.play();
 }
 private void attachTrackDiagnostic(androidx.media3.exoplayer.source.MediaSource source,String track,int attempt){
   source.addEventListener(handler,new androidx.media3.exoplayer.source.MediaSourceEventListener(){
     @Override public void onLoadStarted(int windowIndex,androidx.media3.exoplayer.source.MediaSource.MediaPeriodId period,androidx.media3.exoplayer.source.LoadEventInfo info,androidx.media3.exoplayer.source.MediaLoadData data){
       if(!dead&&attempt==playbackAttempt&&!mediaRefused)logs.append("\n"+track+" 请求："+HttpDiagnostic.host(info.dataSpec.uri.toString())+" / offset="+info.dataSpec.position+" / length="+info.dataSpec.length);
     }
     @Override public void onLoadCompleted(int windowIndex,androidx.media3.exoplayer.source.MediaSource.MediaPeriodId period,androidx.media3.exoplayer.source.LoadEventInfo info,androidx.media3.exoplayer.source.MediaLoadData data){
       if(!dead&&attempt==playbackAttempt&&!mediaRefused)logs.append("\n"+track+" 读取成功："+info.bytesLoaded+" bytes / "+HttpDiagnostic.host(info.uri.toString()));
     }
     @Override public void onLoadError(int windowIndex,androidx.media3.exoplayer.source.MediaSource.MediaPeriodId period,androidx.media3.exoplayer.source.LoadEventInfo info,androidx.media3.exoplayer.source.MediaLoadData data,IOException error,boolean canceled){
       if(dead||attempt!=playbackAttempt)return;
       int code=HttpDiagnostic.status(error);
       logs.append("\n"+track+" 请求失败："+HttpDiagnostic.details(error,info.uri.toString()));
       if(HttpDiagnostic.isDenial(code)&&!mediaRefused){mediaRefused=true;msg(track+" HTTP "+code+"：CDN拒绝访问，已停止本次播放，不切换节点重试。");player.stop();}
     }
   });
 }
 private static final String OPEN_SAMPLE="https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";
 private void openSample(){new android.app.AlertDialog.Builder(this).setTitle("开放授权视频对照").setMessage("Big Buck Bunny © 2008 Blender Foundation / www.bigbuckbunny.org，CC BY 3.0。用于验证本机播放器，不经过B站接口。").setPositiveButton("原生播放",(d,w)->{direct.setText(OPEN_SAMPLE);direct();}).setNeutralButton("浏览器打开",(d,w)->{direct.setText(OPEN_SAMPLE);openDirectBrowser();}).setNegativeButton("取消",null).show();}
 private void openDirectBrowser(){String u=https(direct.getText().toString().trim());if(u.isEmpty()){msg("请先填入已获授权的HTTPS媒体地址");return;}if(isBiliDirect(u)){msg("B站媒体流未确认外部播放授权，请使用官方视频页或开放授权样例对照。");return;}try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(u)));}catch(Exception e){msg("没有可用的浏览器");}}
 private static boolean isBiliDirect(String u){String h=Uri.parse(u).getHost();if(h==null)return true;h=h.toLowerCase(Locale.ROOT);return h.equals("bilivideo.com")||h.endsWith(".bilivideo.com")||h.equals("bilivideo.cn")||h.endsWith(".bilivideo.cn")||h.equals("solseed.cn")||h.endsWith(".solseed.cn");}
 private static String describeTracks(JSONArray a){if(a==null)return "0 条";StringBuilder out=new StringBuilder().append(a.length()).append(" 条");for(int i=0;i<Math.min(a.length(),12);i++){JSONObject x=a.optJSONObject(i);if(x==null)continue;ArrayList<String> all=streamCandidates(x);out.append("\n  id=").append(x.optInt("id")).append(" ").append(x.optString("codecs","未标明编码")).append(" 候选=").append(all.size());for(int j=0;j<Math.min(all.size(),8);j++)out.append("\n    ").append(MediaUrlPolicy.describe(all.get(j)));String chosen=MediaUrlPolicy.choose(all);if(!chosen.isEmpty())out.append("\n    选中 ").append(MediaUrlPolicy.describe(chosen));}return out.toString();}
 private void resolve(){String raw=input.getText().toString().trim();java.util.regex.Matcher m=java.util.regex.Pattern.compile("BV[0-9A-Za-z]{10}").matcher(raw);if(!m.find()){msg("请输入完整BV号");return;}String bv=m.group();int part=1;try{if(raw.startsWith("https://")){Uri u=Uri.parse(raw);if(u.getQueryParameter("p")!=null)part=Integer.parseInt(u.getQueryParameter("p"));}}catch(Exception ignored){}final int p=Math.max(1,part),n=++generation;sessionGeneration++;subtitleGeneration++;player.stop();resolve.setEnabled(false);tracks.removeAllViews();setCues(new ArrayList<Cue>());logs.setText("V0.7 匿名会话 / "+bv+" P"+p);
 android.view.inputmethod.InputMethodManager keyboard=(android.view.inputmethod.InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);if(keyboard!=null)keyboard.hideSoftInputFromWindow(input.getWindowToken(),0);input.clearFocus();
 msg("正在建立正常匿名 B站网页会话并查询视频信息…");
 io.execute(()->{String video="",audio="",title=bv,stage="视频信息";JSONArray subtitles=new JSONArray();ArrayList<String> notes=new ArrayList<>();try{
 JSONObject meta=api("/x/web-interface/view?bvid="+bv);title=meta.optString("title",bv);notes.add("视频信息：成功 / "+title);JSONObject rights=meta.optJSONObject("rights");
 stage="权限检查";if(meta.optInt("state",0)!=0||meta.optBoolean("is_upower_exclusive")||meta.optInt("is_upower_exclusive")!=0||(rights!=null&&(rights.optInt("pay")!=0||rights.optInt("ugc_pay")!=0)))throw new IOException("视频受限或付费，停止");
 JSONObject page=meta.getJSONArray("pages").getJSONObject(p-1);String ids="bvid="+bv+"&cid="+page.getLong("cid");notes.add("分P：CID "+page.getLong("cid"));
 notes.add("匿名会话：视频信息已成功返回，未使用登录凭据");stage="DASH 接口";JSONObject d=api("/x/player/playurl?"+ids+"&qn=32&fnval=16&fnver=0&fourk=0");
 if(d.optInt("is_preview")!=0||d.optBoolean("is_preview"))throw new IOException("受限预览，停止");
 notes.add("DASH 接口：B站 code=0 / format="+d.optString("format")+" / quality="+d.optInt("quality"));
 JSONObject dash=d.optJSONObject("dash");if(dash!=null){JSONArray vs=dash.optJSONArray("video"),as=dash.optJSONArray("audio");notes.add("视频轨："+describeTracks(vs));notes.add("音频轨："+describeTracks(as));JSONObject v=videoChoice(vs),a=audioChoice(as);if(v!=null&&a!=null){video=streamUrl(v);audio=streamUrl(a);notes.add("轨道筛选：兼容 H.264 / AAC；视频 "+MediaUrlPolicy.describe(video)+"；音频 "+MediaUrlPolicy.describe(audio));}else notes.add("轨道筛选：无兼容 H.264/AAC 或地址不在允许域名内");}else notes.add("DASH 字段：不存在");
 if(video.isEmpty()){JSONArray a=d.optJSONArray("durl");notes.add("单文件轨："+describeTracks(a));if(a!=null&&a.length()==1)video=streamUrl(a.optJSONObject(0));}
 if(video.isEmpty()){stage="MP4 接口";JSONObject fallback=api("/x/player/playurl?"+ids+"&qn=32&fnval=1&fnver=0&fourk=0");if(fallback.optInt("is_preview")!=0||fallback.optBoolean("is_preview"))throw new IOException("受限预览，停止");JSONArray a=fallback.optJSONArray("durl");notes.add("MP4 接口：B站 code=0 / format="+fallback.optString("format")+" / "+describeTracks(a));if(a!=null&&a.length()==1)video=streamUrl(a.optJSONObject(0));}
 try{JSONObject st=api("/x/player/v2?"+ids).optJSONObject("subtitle");if(st!=null&&st.optJSONArray("subtitles")!=null)subtitles=st.getJSONArray("subtitles");notes.add("字幕接口：成功 / "+subtitles.length()+" 条");}catch(Exception e){notes.add("字幕接口："+e.getClass().getSimpleName()+" "+e.getMessage());}
 }catch(Exception e){notes.add(stage+" 失败："+e.getClass().getSimpleName()+" "+e.getMessage());}
 final String v=video,audioUrl=audio,t=title;final JSONArray a=subtitles;runOnUiThread(()->{if(dead||n!=generation)return;resolve.setEnabled(true);for(String note:notes)logs.append("\n"+note);if(!v.isEmpty())playBili(v,audioUrl,bv);else{String reason="未找到通过安全检查的兼容媒体候选";for(String note:notes)if(note.contains("失败：")&&!note.startsWith("字幕"))reason=note;msg("未获得可用媒体："+reason+"\n点击查看完整诊断");}for(int k=0;k<a.length();k++){JSONObject st=a.optJSONObject(k);if(st==null)continue;String su=https(st.optString("subtitle_url"));if(!su.isEmpty())tracks.addView(button(st.optString("lan_doc",st.optString("lan")),()->loadSubtitle(su,n)));}if(tracks.getChildCount()==0)logs.append("\n未取得独立字幕轨道。");});});
 }
 private void loadSubtitle(String url,int n){final int sn=++subtitleGeneration;io.execute(()->{try{ArrayList<Cue>a=parse(get(url));runOnUiThread(()->{if(!dead&&n==generation&&sn==subtitleGeneration)setCues(a);});}catch(Exception e){runOnUiThread(()->{if(!dead&&n==generation&&sn==subtitleGeneration)msg("字幕读取失败："+e.getMessage());});}});}
 private static String xml(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&apos;");}
 private static String reps(JSONArray a,String kind){StringBuilder b=new StringBuilder();if(a==null)return "";for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(x==null)continue;String c=x.optString("codecs");if(kind.equals("video")?!c.startsWith("avc"):!c.startsWith("mp4a"))continue;String u=https(x.optString("baseUrl",x.optString("base_url")));JSONObject s=x.optJSONObject("SegmentBase");if(s==null)s=x.optJSONObject("segment_base");if(s==null||u.isEmpty())continue;String init=s.optString("Initialization",s.optString("initialization")),idx=s.optString("indexRange",s.optString("index_range"));if(!init.matches("\\d+-\\d+")||!idx.matches("\\d+-\\d+"))continue;b.append("<Representation id=\"").append(kind).append(i).append("\" bandwidth=\"").append(Math.max(1,x.optLong("bandwidth",1))).append("\" mimeType=\"").append(kind).append("/mp4\" codecs=\"").append(xml(c)).append("\"><BaseURL>").append(xml(u)).append("</BaseURL><SegmentBase indexRange=\"").append(idx).append("\"><Initialization range=\"").append(init).append("\"/></SegmentBase></Representation>");}return b.toString();}
 private static String mpd(JSONObject d,double fallback){double dur=d.optDouble("duration",fallback);String v=reps(d.optJSONArray("video"),"video"),a=reps(d.optJSONArray("audio"),"audio");if(!Double.isFinite(dur)||dur<=0||v.isEmpty()||a.isEmpty())return null;return "<?xml version=\"1.0\"?><MPD xmlns=\"urn:mpeg:dash:schema:mpd:2011\" type=\"static\" profiles=\"urn:mpeg:dash:profile:isoff-on-demand:2011\" mediaPresentationDuration=\"PT"+dur+"S\" minBufferTime=\"PT2S\"><Period><AdaptationSet contentType=\"video\" segmentAlignment=\"true\">"+v+"</AdaptationSet><AdaptationSet contentType=\"audio\" segmentAlignment=\"true\">"+a+"</AdaptationSet></Period></MPD>";}
 private static long time(String s){String[] p=s.trim().replace(',','.').split(":");double n=0;for(String x:p)n=n*60+Double.parseDouble(x);return Math.round(n*1000);}
 private static ArrayList<Cue> parse(String text)throws Exception{ArrayList<Cue> a=new ArrayList<>();String t=text.replace("\uFEFF","").trim();if(t.startsWith("[")||t.startsWith("{")){JSONArray j;if(t.startsWith("["))j=new JSONArray(t);else{JSONObject o=new JSONObject(t);j=o.optJSONArray("body");if(j==null)j=o.getJSONArray("cues");}for(int i=0;i<j.length();i++){JSONObject x=j.getJSONObject(i);long s=Math.round(1000*x.optDouble("start",x.optDouble("from",-1))),e=Math.round(1000*x.optDouble("end",x.optDouble("to",-1)));String v=x.optString("en",x.optString("content",x.optString("text",""))),zh=x.optString("zh","");if(!zh.isEmpty())v+="\n"+zh;if(s>=0&&e>s&&!v.isEmpty())a.add(new Cue(s,e,v));}}else{for(String block:t.replace("\r","").split("\\n\\s*\\n")){String[] l=block.split("\\n");for(int i=0;i<l.length;i++){if(!l[i].contains("-->"))continue;try{String[] q=l[i].split("-->");long s=time(q[0]),e=time(q[1].trim().split("\\s+")[0]);String v=String.join("\n",Arrays.copyOfRange(l,i+1,l.length));if(s>=0&&e>s&&!v.isEmpty())a.add(new Cue(s,e,v));}catch(Exception ignored){}break;}}}a.sort(Comparator.comparingLong(c->c.start));return a;}
 private void setCues(ArrayList<Cue> a){cues.clear();cues.addAll(a);selected=active=-1;loop=false;loopButton.setText("循环关");cueList.removeAllViews();caption.setText("");if(a.isEmpty())cueList.addView(label("尚无字幕；可导入 JSON、SRT、VTT 文件",14));for(int i=0;i<a.size();i++){Cue c=a.get(i);final int k=i;TextView t=label(stamp(c.start)+"   "+c.text,15);t.setPadding(dp(8),dp(10),dp(8),dp(10));t.setOnClickListener(v->seek(k));cueList.addView(t);}logs.append("\n字幕："+a.size()+"句");}
 private static String stamp(long ms){if(ms<0)return "--:--";long s=ms/1000;return String.format(Locale.ROOT,"%02d:%02d",s/60,s%60);}
 private void seek(int i){if(i<0||i>=cues.size()||player.getDuration()<=0)return;selected=i;player.seekTo(cues.get(i).start);player.play();}
 private void resetVerification(){playbackVerified=false;verifyStart=-1;verifyLast=-1;verifyAdvance=0;}
 private void verifyPlayback(long t){if(playbackVerified||!player.isPlaying()){verifyLast=-1;return;}if(verifyStart<0)verifyStart=t;if(verifyLast>=0){long d=t-verifyLast;if(d>0&&d<600)verifyAdvance+=d;}verifyLast=t;androidx.media3.exoplayer.DecoderCounters v=player.getVideoDecoderCounters(),a=player.getAudioDecoderCounters();if(verifyAdvance>=5000&&v!=null&&a!=null&&v.renderedOutputBufferCount>0&&a.renderedOutputBufferCount>0){playbackVerified=true;msg("实际播放验证通过：连续累计进度 "+verifyAdvance+" ms，视频帧 "+v.renderedOutputBufferCount+"，音频缓冲 "+a.renderedOutputBufferCount);}}
 private void sync(){if(player==null)return;long t=player.getCurrentPosition();verifyPlayback(t);if(loop&&selected>=0&&selected<cues.size()&&player.isPlaying()&&t>=cues.get(selected).end){player.seekTo(cues.get(selected).start);t=cues.get(selected).start;}clock.setText(stamp(t)+" / "+stamp(player.getDuration()));int n=-1;for(int i=0;i<cues.size();i++){Cue c=cues.get(i);if(c.start<=t&&t<c.end){n=i;break;}}if(n!=active){if(active>=0&&active<cueList.getChildCount())cueList.getChildAt(active).setBackgroundColor(Color.TRANSPARENT);active=n;caption.setText(n>=0?cues.get(n).text:"");if(n>=0){View v=cueList.getChildAt(n);v.setBackgroundColor(Color.rgb(221,235,255));cueScroll.smoothScrollTo(0,v.getTop());}}}
 @Override protected void onStop(){super.onStop();if(player!=null)player.pause();}
 @Override protected void onDestroy(){dead=true;handler.removeCallbacks(tick);io.shutdownNow();BiliSession.dispose();if(player!=null)player.release();super.onDestroy();}
}
