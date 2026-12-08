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
 private android.webkit.WebView embedded;
 private FrameLayout playbackFrame;
 private LinearLayout nativeControls,nativeSpeed;
 private Button embedButton;
 private EditText input,direct;
 private TextView status,caption,clock,logs;
 private LinearLayout tracks,cueList;
 private ScrollView cueScroll;
 private Button resolve,dashResolve,loopButton,accountButton,subtitleButton;
 private TextView subtitleStatus;
 private String pendingSubtitleExport="",currentVideoKey="";
 private boolean subtitleBusy=false;
 private int accountState=-1; // -1 unknown, 0 anonymous, 1 confirmed signed in
 private String mp4Url="",mp4Raw="",mp4Dns="尚未检测",mp4Http="尚未请求";
 private TextView mp4Summary,mp4DialogInfo,qualityStatus;
 private Spinner qualityPicker;
 private static final int[] QUALITY_CHOICES={80,112,116,120,64,32,16};
 private int requestedQuality=80,returnedQuality=-1;
 private String actualSize="尚未解码",availableQuality="接口尚未返回";
 private boolean mp4Playing=false,dashPlaying=false;
 private int mp4Generation=-1;
 private final ExecutorService dnsIo=Executors.newSingleThreadExecutor();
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
  LinearLayout shell=column();shell.setPadding(dp(12),dp(4),dp(12),dp(4));shell.setBackgroundColor(Color.rgb(248,250,253));setContentView(shell);
  // Fixed diagnostic toolbar outside the scrolling content; never hidden by large text or player.
  logs=label("诊断日志（仅记录状态，不保存凭据或直链）",12);logs.setTextIsSelectable(true);
  LinearLayout diagnostic=row();addRowButton(diagnostic,button("查看完整诊断",this::showDiagnostics));addRowButton(diagnostic,button("复制诊断",this::copyLog));shell.addView(diagnostic,new LinearLayout.LayoutParams(-1,-2));
  ScrollView pageScroll=new ScrollView(this);pageScroll.setFillViewport(true);LinearLayout root=column();root.setPadding(0,dp(4),0,dp(12));pageScroll.addView(root,new ScrollView.LayoutParams(-1,-2));shell.addView(pageScroll,new LinearLayout.LayoutParams(-1,0,1));
  root.addView(label("B站英语精读 · 播放实验室",21));root.addView(label("独立安卓测试版 · 高清对照 · V0.9.3",12));
  input=field("BV号 / B站视频链接","BV1u1pq62EMv");root.addView(input);
  accountButton=button("B站账号：待检查（登录 / 管理）",this::accountMenu);root.addView(accountButton,new LinearLayout.LayoutParams(-1,dp(44)));
  LinearLayout actions=row();resolve=button("MP4 解析播放",()->resolve(false));dashResolve=button("DASH 对照",()->resolve(true));addRowButton(actions,resolve);addRowButton(actions,dashResolve);addRowButton(actions,button("本地视频",()->pick(10,"video/*")));root.addView(actions);
  embedButton=button("官方嵌入播放（无需解析直链）",this::openEmbedded);root.addView(embedButton,new LinearLayout.LayoutParams(-1,dp(48)));
  LinearLayout subActions=row();subtitleButton=button("独立解析字幕",this::resolveSubtitles);addRowButton(subActions,subtitleButton);addRowButton(subActions,button("复制字幕",this::copySubtitles));addRowButton(subActions,button("导出SRT",this::exportSubtitles));root.addView(subActions);
  subtitleStatus=label("字幕：可独立查询，无需先播放",13);root.addView(subtitleStatus);
  LinearLayout qr=row();TextView qlabel=label("请求画质",13);qr.addView(qlabel,new LinearLayout.LayoutParams(dp(78),-2));qualityPicker=new Spinner(this);qualityPicker.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"1080P（默认）","1080P高码率","1080P60","4K","720P","480P","360P"}));qualityPicker.setSelection(0);qr.addView(qualityPicker,new LinearLayout.LayoutParams(0,dp(44),1));root.addView(qr);qualityStatus=label("目标1080P · 实际画质待解析",12);qualityStatus.setMaxLines(3);root.addView(qualityStatus);
  direct=field("已获授权的 HTTPS MP4 或 MPD 地址","");root.addView(direct);
  LinearLayout options=row();addRowButton(options,button("加载地址",this::direct));addRowButton(options,button("导入字幕",()->pick(11,"*/*")));root.addView(options);
  LinearLayout comparison=row();addRowButton(comparison,button("查看MP4直链",this::showMp4));addRowButton(comparison,button("开放视频对照",this::openSample));root.addView(comparison);
  mp4Summary=label("MP4：尚未解析",12);mp4Summary.setMaxLines(3);root.addView(mp4Summary);
  status=label("等待测试",13);status.setMaxLines(3);status.setEllipsize(android.text.TextUtils.TruncateAt.END);status.setOnClickListener(v->showDiagnostics());root.addView(status);
  player=new ExoPlayer.Builder(this).build();view=new PlayerView(this);view.setPlayer(player);view.setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING);view.setKeepScreenOn(true);playbackFrame=new FrameLayout(this);playbackFrame.addView(view,new FrameLayout.LayoutParams(-1,-1));root.addView(playbackFrame,new LinearLayout.LayoutParams(-1,dp(220)));
  caption=label("",16);caption.setGravity(android.view.Gravity.CENTER);caption.setMinHeight(dp(44));root.addView(caption);
  LinearLayout controls=row();addRowButton(controls,button("上一句",()->seek(Math.max(0,(active>=0?active:selected)-1))));addRowButton(controls,button("重播",()->seek(Math.max(0,active>=0?active:selected))));addRowButton(controls,button("下一句",()->seek(Math.min(cues.size()-1,(active>=0?active:selected)+1))));loopButton=button("循环关",()->{if(cues.isEmpty())return;loop=!loop;loopButton.setText(loop?"循环开":"循环关");if(loop)seek(Math.max(0,active>=0?active:selected));});addRowButton(controls,loopButton);root.addView(controls);nativeControls=controls;
  LinearLayout r=row();Spinner speed=new Spinner(this);String[] rates={"0.5","0.75","1","1.25","1.5","2"};speed.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,rates));speed.setSelection(2);speed.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){public void onItemSelected(AdapterView<?> a,View v,int p,long id){player.setPlaybackSpeed(Float.parseFloat(rates[p]));}public void onNothingSelected(AdapterView<?> a){}});r.addView(speed,new LinearLayout.LayoutParams(dp(100),dp(44)));clock=label("00:00",13);r.addView(clock);root.addView(r);nativeSpeed=r;
  HorizontalScrollView hs=new HorizontalScrollView(this);tracks=row();hs.addView(tracks);root.addView(hs,new LinearLayout.LayoutParams(-1,-2));
  cueScroll=new ScrollView(this);cueList=column();cueScroll.addView(cueList);root.addView(cueScroll,new LinearLayout.LayoutParams(-1,dp(220)));
  player.addListener(new Player.Listener(){@Override public void onIsPlayingChanged(boolean playing){if(playing)msg("开始播放，请确认声音和画面");}@Override public void onPlayerError(PlaybackException e){if(!mediaRefused){logs.append("\n播放器错误链："+HttpDiagnostic.causeTypes(e)+" / "+HttpDiagnostic.category(e));if(mp4Generation==generation&& !mp4Url.isEmpty()){int code=HttpDiagnostic.status(e);mp4Http=code>0?"HTTP "+code:"播放失败："+e.getErrorCodeName();refreshMp4();}msg(playbackError(e));}}@Override public void onVideoSizeChanged(androidx.media3.common.VideoSize size){if(dashPlaying&&size.width>0&&size.height>0){logs.append("\nDASH实际解码分辨率："+size.width+"×"+size.height);}if(mp4Playing&&size.width>0&&size.height>0){actualSize=size.width+"×"+size.height;logs.append("\nMP4实际解码分辨率："+actualSize);if(requestedQuality>=80&&Math.max(size.width,size.height)<1920)logs.append("\n实际分辨率低于常规1080P长边目标；请核对源视频比例及权限。");refreshQuality();}}@Override public void onPlaybackStateChanged(int s){if(s==Player.STATE_READY)msg("媒体已就绪 "+stamp(player.getDuration()));}});
  handler.post(tick);setCues(new ArrayList<Cue>());
 }
 private void enableResolve(boolean enabled){resolve.setEnabled(enabled);dashResolve.setEnabled(enabled);qualityPicker.setEnabled(enabled);accountButton.setEnabled(enabled);if(subtitleButton!=null)subtitleButton.setEnabled(enabled&&!subtitleBusy);if(embedButton!=null)embedButton.setEnabled(enabled);}
 private void closeEmbedded(){
   if(embedded==null)return;android.webkit.WebView old=embedded;embedded=null;old.stopLoading();playbackFrame.removeView(old);old.destroy();view.setVisibility(View.VISIBLE);nativeControls.setVisibility(View.VISIBLE);nativeSpeed.setVisibility(View.VISIBLE);caption.setText("");
 }
 private void openEmbedded(){
   if(!resolve.isEnabled())return;
   String raw=input.getText().toString().trim();java.util.regex.Matcher match=java.util.regex.Pattern.compile("BV[0-9A-Za-z]{10}").matcher(raw);
   if(!match.find()){msg("请输入完整 BV 号或视频链接");return;}
   String bv=match.group();int part=1;try{if(raw.startsWith("https://")){String q=Uri.parse(raw).getQueryParameter("p");if(q!=null)part=Integer.parseInt(q);}}catch(Exception ignored){}
   final int p=Math.max(1,part);String key=bv+"#"+p;
   closeEmbedded();generation++;sessionGeneration++;subtitleGeneration++;playbackAttempt++;player.stop();player.clearMediaItems();clearMp4();dashPlaying=false;resetVerification();
   if(!key.equals(currentVideoKey)){tracks.removeAllViews();setCues(new ArrayList<Cue>());}else{tracks.removeAllViews();}currentVideoKey=key;
   loop=false;loopButton.setText("循环关");active=-1;caption.setText("");
   android.view.inputmethod.InputMethodManager keyboard=(android.view.inputmethod.InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);if(keyboard!=null)keyboard.hideSoftInputFromWindow(input.getWindowToken(),0);
   final String url="https://player.bilibili.com/player.html?bvid="+bv+"&p="+p+"&autoplay=0&danmaku=0";
   try{
     android.webkit.WebView web=new android.webkit.WebView(this);embedded=web;
     web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);web.getSettings().setAllowFileAccess(false);web.getSettings().setAllowContentAccess(false);web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);web.getSettings().setMediaPlaybackRequiresUserGesture(true);
     android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
     web.setWebViewClient(new android.webkit.WebViewClient(){
       @Override public boolean shouldOverrideUrlLoading(android.webkit.WebView w,android.webkit.WebResourceRequest req){if(!req.isForMainFrame())return false;Uri u=req.getUrl();return !("https".equals(u.getScheme())&&"player.bilibili.com".equals(u.getHost())&&u.getUserInfo()==null&&(u.getPort()==-1||u.getPort()==443));}
       @Override public void onPageFinished(android.webkit.WebView w,String u){if(embedded==w)msg("官方播放器页面已加载；请点击播放确认画面和声音。字幕可独立查询或导入。");}
       @Override public void onReceivedError(android.webkit.WebView w,android.webkit.WebResourceRequest req,android.webkit.WebResourceError err){if(embedded==w&&req.isForMainFrame())msg("官方播放器页面加载失败："+err.getErrorCode());}
       @Override public void onReceivedHttpError(android.webkit.WebView w,android.webkit.WebResourceRequest req,android.webkit.WebResourceResponse response){if(embedded==w&&req.isForMainFrame())msg("官方播放器 HTTP "+response.getStatusCode()+"；遵循平台限制。");}
       @Override public void onReceivedSslError(android.webkit.WebView w,android.webkit.SslErrorHandler h,android.net.http.SslError e){h.cancel();if(embedded==w)msg("官方播放器证书验证失败，已停止。");}
     });
     view.setVisibility(View.GONE);nativeControls.setVisibility(View.GONE);nativeSpeed.setVisibility(View.GONE);playbackFrame.addView(web,new FrameLayout.LayoutParams(-1,-1));
     subtitleStatus.setText("字幕：独立查询或导入；嵌入模式暂不支持字幕自动同步");
     msg("官方嵌入 "+bv+" P"+p+"；不查询媒体直链，不改变接口冷却期");
     web.loadUrl(url);
   }catch(Exception e){closeEmbedded();msg("官方播放器不可用："+e.getClass().getSimpleName());}
 }
 private void renderAccount(int state){accountState=state;accountButton.setText(state==1?"B站账号：已登录（管理）":state==0?"B站账号：未登录（登录 / 管理）":"B站账号：待确认（登录 / 管理）");}
 private void accountMenu(){if(!resolve.isEnabled())return;new android.app.AlertDialog.Builder(this).setTitle("B站账号 · 本机实验室").setMessage("只使用官方网页登录。账号密码由B站处理，会话保存在本应用WebView；不读取、复制、上传Cookie。画质以当前账号权限及接口实际返回为准。").setPositiveButton("官方网页登录",(d,w)->officialLogin()).setNeutralButton("检查状态",(d,w)->checkAccount()).setNegativeButton("本机退出",(d,w)->localLogout()).show();}
 private void checkAccount(){if(!resolve.isEnabled())return;enableResolve(false);final int current=++sessionGeneration;accountButton.setText("B站账号：检查中…");io.execute(()->{int state=-1;try{state=BiliSession.isLoggedIn(()->dead||current!=sessionGeneration)?1:0;}catch(Exception ignored){}final int result=state;runOnUiThread(()->{if(dead||current!=sessionGeneration)return;renderAccount(result);enableResolve(true);msg(result==1?"B站登录状态已确认":result==0?"当前未登录，可使用官方登录入口":"登录状态无法确认，请核对官方页面或网络；未读取账号凭据。");});});}
 private void officialLogin(){if(!resolve.isEnabled())return;player.pause();final android.app.Dialog dialog=new android.app.Dialog(this,android.R.style.Theme_Material_Light_NoActionBar);dialog.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);LinearLayout layout=column();TextView origin=label("官方B站登录 · https://passport.bilibili.com",12);origin.setPadding(dp(12),dp(10),dp(12),dp(8));layout.addView(origin);android.webkit.WebView login=new android.webkit.WebView(this);login.getSettings().setJavaScriptEnabled(true);login.getSettings().setDomStorageEnabled(true);login.getSettings().setAllowFileAccess(false);login.getSettings().setAllowContentAccess(false);login.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);login.getSettings().setSupportMultipleWindows(false);android.webkit.CookieManager cookies=android.webkit.CookieManager.getInstance();cookies.setAcceptCookie(true);cookies.setAcceptThirdPartyCookies(login,false);login.setWebViewClient(new android.webkit.WebViewClient(){@Override public boolean shouldOverrideUrlLoading(android.webkit.WebView v,android.webkit.WebResourceRequest req){return !officialPage(req.getUrl());}@Override public void onPageStarted(android.webkit.WebView v,String url,android.graphics.Bitmap favicon){Uri u=Uri.parse(url);if(!officialPage(u)){v.stopLoading();origin.setText("已阻止非官方页面");return;}origin.setText("官方页面 · https://"+u.getHost());}@Override public void onReceivedSslError(android.webkit.WebView v,android.webkit.SslErrorHandler handler,android.net.http.SslError error){handler.cancel();origin.setText("证书校验失败，已停止登录");}});layout.addView(login,new LinearLayout.LayoutParams(-1,0,1));layout.addView(button("登录完成 / 返回并检查",()->dialog.dismiss()));dialog.setContentView(layout);dialog.setOnDismissListener(d->{login.stopLoading();login.destroy();cookies.flush();if(!dead)checkAccount();});dialog.show();dialog.getWindow().setLayout(-1,-1);login.loadUrl("https://passport.bilibili.com/login");}
 private static boolean officialPage(Uri u){String host=u.getHost();return "https".equals(u.getScheme())&&u.getUserInfo()==null&&(u.getPort()==-1||u.getPort()==443)&&("passport.bilibili.com".equals(host)||"www.bilibili.com".equals(host)||"m.bilibili.com".equals(host)||"account.bilibili.com".equals(host)||"space.bilibili.com".equals(host));}
 private void localLogout(){new android.app.AlertDialog.Builder(this).setTitle("清除本机B站登录状态").setMessage("停止当前播放并清除本实验室的WebView Cookie和网站存储。不会退出其他APP或浏览器，也不代表注销所有B站设备。").setPositiveButton("确认清除",(d,w)->{enableResolve(false);generation++;sessionGeneration++;subtitleGeneration++;playbackAttempt++;closeEmbedded();player.stop();clearMp4();tracks.removeAllViews();setCues(new ArrayList<Cue>());BiliSession.dispose();android.webkit.WebStorage.getInstance().deleteAllData();android.webkit.CookieManager.getInstance().removeAllCookies(removed->{android.webkit.CookieManager.getInstance().flush();if(dead)return;renderAccount(-1);enableResolve(true);checkAccount();});}).setNegativeButton("取消",null).show();}
 private void refreshQuality(){if(qualityStatus!=null)qualityStatus.setText("MP4 请求："+VideoQuality.name(requestedQuality)+" / 返回："+VideoQuality.name(returnedQuality)+" / 实际："+actualSize+(VideoQuality.downgraded(requestedQuality,returnedQuality)?"\n服务端降级，未获得所选画质":""));if(mp4DialogInfo!=null)mp4DialogInfo.setText(mp4Info());}
 private String selectedMp4(){return !mp4Url.isEmpty()?mp4Url:mp4Raw;}
 private String mp4Info(){String u=selectedMp4();return u.isEmpty()?"尚未取得 MP4 直链":"请求画质："+VideoQuality.name(requestedQuality)+"\n接口返回："+VideoQuality.name(returnedQuality)+"\n实际解码："+actualSize+"\n接口列出的画质："+availableQuality+(VideoQuality.downgraded(requestedQuality,returnedQuality)?"\n服务端降级：未获得所选画质":"")+"\ndeadline："+Mp4Diagnostics.deadlineText(u,System.currentTimeMillis())+"\nDNS："+mp4Dns+"\nHTTP："+mp4Http+"\n地址校验："+(mp4Url.isEmpty()?"未通过，不发起媒体请求":"已通过")+"\n完整地址（临时，仅本机显示）：\n"+u+(!mp4Raw.isEmpty()&&!mp4Raw.equals(u)?"\n\n上游主地址：\n"+mp4Raw:"");}
 private void refreshMp4(){String u=selectedMp4();if(mp4Summary!=null)mp4Summary.setText(u.isEmpty()?"MP4：尚未解析":"MP4："+mp4Http+" / "+Mp4Diagnostics.deadlineText(u,System.currentTimeMillis())+"（点查看直链）");if(mp4DialogInfo!=null)mp4DialogInfo.setText(mp4Info());}
 private void clearMp4(){mp4Playing=false;returnedQuality=-1;actualSize="尚未解码";availableQuality="接口尚未返回";refreshQuality();mp4Generation=-1;mp4Url=mp4Raw="";mp4Dns="尚未检测";mp4Http="尚未请求";refreshMp4();}
 private void showMp4(){if(selectedMp4().isEmpty()){msg("请先点击 MP4 解析播放");return;}ScrollView scroll=new ScrollView(this);TextView t=label(mp4Info(),13);t.setPadding(dp(16),dp(8),dp(16),dp(8));t.setTextIsSelectable(true);scroll.addView(t);mp4DialogInfo=t;android.app.AlertDialog dialog=new android.app.AlertDialog.Builder(this).setTitle("HTML5 MP4 直链与诊断").setView(scroll).setPositiveButton("复制直链",(d,w)->copyMp4()).setNeutralButton("浏览器打开",(d,w)->openMp4Browser()).setNegativeButton("关闭",null).create();dialog.setOnDismissListener(d->mp4DialogInfo=null);dialog.show();}
 private void copyMp4(){String u=selectedMp4();if(u.isEmpty())return;android.content.ClipboardManager c=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);if(c!=null){android.content.ClipData clip=android.content.ClipData.newPlainText("临时媒体地址",u);android.os.PersistableBundle extras=new android.os.PersistableBundle();extras.putBoolean("android.content.extra.IS_SENSITIVE",true);clip.getDescription().setExtras(extras);c.setPrimaryClip(clip);Toast.makeText(this,"已复制临时直链，请勿公开分享",Toast.LENGTH_SHORT).show();}}
 private void openMp4Browser(){String u=mp4Url;if(u.isEmpty()){msg("地址未通过安全检查，不打开");return;}if(mediaRefused||mp4Http.startsWith("HTTP 403")||mp4Http.startsWith("HTTP 401")||mp4Http.startsWith("HTTP 412")||mp4Http.startsWith("HTTP 429")){msg("该地址已被服务器拒绝，请通过官方页面观看；不再次请求。");return;}if(Mp4Diagnostics.expired(u,System.currentTimeMillis())){msg("链接已过期，请勿继续使用");return;}new android.app.AlertDialog.Builder(this).setTitle("浏览器对照").setMessage("仅以普通浏览器打开当前获准访问的媒体地址，不附加凭据或修改请求头。").setPositiveButton("打开",(d,w)->{try{Intent intent=new Intent(Intent.ACTION_VIEW,Uri.parse(u));intent.addCategory(Intent.CATEGORY_BROWSABLE);startActivity(intent);}catch(Exception e){msg("没有可用的浏览器");}}).setNegativeButton("取消",null).show();}
 private void startMp4Dns(String u,int n){if(u.isEmpty()){mp4Dns="地址未通过检查，未查询";refreshMp4();return;}mp4Dns="正在解析";refreshMp4();dnsIo.execute(()->{String result;try{String host=new URI(u).getHost();LinkedHashSet<String> ips=new LinkedHashSet<>();for(InetAddress ip:InetAddress.getAllByName(host))ips.add(ip.getHostAddress());result=ips.isEmpty()?"无结果":String.join(" / ",ips);}catch(Exception e){result="失败："+e.getClass().getSimpleName();}final String value=result;runOnUiThread(()->{if(!dead&&mp4Generation==n){mp4Dns=value;logs.append("\nMP4 DNS："+value);refreshMp4();}});});}
 private void showDiagnostics(){ScrollView scroll=new ScrollView(this);TextView text=label(logs.getText().toString(),13);text.setTextIsSelectable(true);text.setPadding(dp(16),dp(8),dp(16),dp(16));scroll.addView(text);new android.app.AlertDialog.Builder(this).setTitle("完整诊断").setView(scroll).setPositiveButton("关闭",null).setNeutralButton("复制全部",(d,w)->copyLog()).show();}
 private void copyLog(){android.content.ClipboardManager c=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);if(c!=null){c.setPrimaryClip(android.content.ClipData.newPlainText("Bili Lab",logs.getText()));Toast.makeText(this,"诊断已复制",Toast.LENGTH_SHORT).show();}}
 private void pick(int code,String mime){Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(mime);startActivityForResult(i,code);}
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(result!=RESULT_OK||data==null||data.getData()==null)return;Uri u=data.getData();if(request==12){String dataText=pendingSubtitleExport;pendingSubtitleExport="";if(dataText.isEmpty())return;io.execute(()->{try(OutputStream out=getContentResolver().openOutputStream(u)){if(out==null)throw new IOException("无法写入");out.write(dataText.getBytes(java.nio.charset.StandardCharsets.UTF_8));runOnUiThread(()->{if(!dead)subtitleStatus.setText("字幕：SRT 已导出");});}catch(Exception e){runOnUiThread(()->{if(!dead)subtitleStatus.setText("字幕：导出失败 "+e.getClass().getSimpleName());});}});return;}if(request==10){currentVideoKey="";clearMp4();generation++;sessionGeneration++;subtitleGeneration++;enableResolve(true);tracks.removeAllViews();setCues(new ArrayList<Cue>());play(u,null);}else if(request==11){final int n=++subtitleGeneration;io.execute(()->{try(InputStream in=getContentResolver().openInputStream(u)){ArrayList<Cue> a=parse(read(in,4_000_000));runOnUiThread(()->{if(!dead&&n==subtitleGeneration)setCues(a);});}catch(Exception e){runOnUiThread(()->{if(!dead&&n==subtitleGeneration)msg("字幕导入失败："+e.getMessage());});}});}}
 private static String read(InputStream in,int limit)throws IOException{if(in==null)throw new IOException("无数据");ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(out.size()+n>limit)throw new IOException("文件过大");out.write(b,0,n);}return out.toString("UTF-8");}
 private static String https(String s){try{if(s.startsWith("//"))s="https:"+s;Uri u=Uri.parse(s);if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null)return "";return s;}catch(Exception e){return "";}}
 private static String get(String url)throws Exception{if(https(url).isEmpty())throw new IOException("不安全地址");HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();c.setConnectTimeout(8000);c.setReadTimeout(8000);c.setInstanceFollowRedirects(false);c.setRequestProperty("Accept","application/json");try{int s=c.getResponseCode();if(s!=200)throw new IOException("HTTP "+s);try(InputStream in=c.getInputStream()){return read(in,4_000_000);}}finally{c.disconnect();}}
 private JSONObject api(String path)throws Exception{final int current=sessionGeneration;JSONObject j=BiliSession.get(path,()->dead||current!=sessionGeneration);if(j.optInt("code",-1)!=0){int code=j.optInt("code");if(BiliAccessException.riskCode(code))BiliSession.noteRefusal();throw new IOException("B站 "+code+" "+j.optString("message"));}JSONObject data=j.optJSONObject("data");if(data==null)throw new IOException("B站返回成功但没有 data 对象");return data;}
 private void direct(){String u=https(direct.getText().toString().trim());if(u.isEmpty()){msg("请输入 HTTPS 媒体地址");return;}if(isBiliDirect(u)){msg("B站媒体流请通过正常解析入口处理。");return;}currentVideoKey="";clearMp4();generation++;sessionGeneration++;subtitleGeneration++;enableResolve(true);tracks.removeAllViews();setCues(new ArrayList<Cue>());play(Uri.parse(u),Uri.parse(u).getPath().endsWith(".mpd")?MimeTypes.APPLICATION_MPD:null);}
 private static String playbackError(PlaybackException e){for(Throwable t=e;t!=null;t=t.getCause()){if(t instanceof androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException){int code=((androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException)t).responseCode;return "媒体请求失败：HTTP "+code+(code==401||code==403||code==412?"，服务器限制访问，已停止请求。":"，请核对网络或重新解析。");}}return "播放失败："+e.getErrorCodeName()+" / "+HttpDiagnostic.category(e);}
 private void play(Uri uri,String mime){closeEmbedded();mp4Playing=false;dashPlaying=false;resetVerification();playbackAttempt++;mediaRefused=false;player.stop();MediaItem.Builder b=new MediaItem.Builder().setUri(uri);if(mime!=null)b.setMimeType(mime);player.setMediaItem(b.build());player.prepare();player.play();msg("正在加载候选媒体，尚未确认播放成功");}
 // Public-stream selection and merging pattern adapted from kid-player (MIT).
 // See THIRD_PARTY_NOTICES.txt for the upstream license.
 private static ArrayList<String> streamCandidates(JSONObject x){ArrayList<String> list=new ArrayList<>();if(x==null)return list;for(String key:new String[]{"baseUrl","base_url","url"}){String u=x.optString(key,"");if(!u.isEmpty())list.add(u);}for(String key:new String[]{"backupUrl","backup_url"}){JSONArray a=x.optJSONArray(key);if(a!=null)for(int i=0;i<a.length();i++){String u=a.optString(i,"");if(!u.isEmpty())list.add(u);}}return list;}
 private static String streamUrl(JSONObject x){return MediaUrlPolicy.choose(streamCandidates(x));}
 private static JSONObject videoChoice(JSONArray video,int maxQuality){JSONObject choice=null;int quality=-1;if(video!=null)for(int i=0;i<video.length();i++){JSONObject stream=video.optJSONObject(i);if(stream==null)continue;int q=stream.optInt("id",-1);if(stream.optString("codecs").startsWith("avc")&&q<=maxQuality&&q>quality&&!streamUrl(stream).isEmpty()){choice=stream;quality=q;}}return choice;}
 private static JSONObject audioChoice(JSONArray audio){if(audio!=null)for(int i=0;i<audio.length();i++){JSONObject stream=audio.optJSONObject(i);if(stream!=null&&stream.optString("codecs").startsWith("mp4a")&&!streamUrl(stream).isEmpty())return stream;}return null;}
 private void playBili(String video,String audio,String bv,boolean mp4Mode){closeEmbedded();
   mp4Playing=mp4Mode;dashPlaying=!mp4Mode;
   resetVerification();final int attempt=++playbackAttempt;mediaRefused=false;player.stop();
   androidx.media3.datasource.DefaultHttpDataSource.Factory http=new androidx.media3.datasource.DefaultHttpDataSource.Factory().setUserAgent("BiliEnglishLab/0.9.3 Android").setConnectTimeoutMs(12000).setReadTimeoutMs(30000).setAllowCrossProtocolRedirects(false);
   // Actual source page of this publicly selected video, not a login credential.
   Map<String,String> headers=new LinkedHashMap<>();headers.put("Referer","https://www.bilibili.com/video/"+bv);headers.put("Accept","video/mp4,audio/mp4,application/octet-stream,*/*;q=0.8");http.setDefaultRequestProperties(headers);
   http.setTransferListener(new androidx.media3.datasource.TransferListener(){
     @Override public void onTransferInitializing(androidx.media3.datasource.DataSource source,androidx.media3.datasource.DataSpec spec,boolean network){}
     @Override public void onTransferStart(androidx.media3.datasource.DataSource source,androidx.media3.datasource.DataSpec spec,boolean network){int code=source instanceof androidx.media3.datasource.HttpDataSource?((androidx.media3.datasource.HttpDataSource)source).getResponseCode():-1;String responseHeaders=HttpDiagnostic.headers(source.getResponseHeaders());handler.post(()->{if(dead||attempt!=playbackAttempt||mediaRefused)return;String track=mp4Mode?"MP4":(spec.uri.toString().equals(video)?"视频轨":"音频轨");logs.append("\n"+track+" HTTP "+code+" / "+HttpDiagnostic.host(spec.uri.toString())+" / offset="+spec.position+responseHeaders);if(mp4Mode){mp4Http="HTTP "+code+"（已连接）";refreshMp4();}});}
     @Override public void onBytesTransferred(androidx.media3.datasource.DataSource source,androidx.media3.datasource.DataSpec spec,boolean network,int count){}
     @Override public void onTransferEnd(androidx.media3.datasource.DataSource source,androidx.media3.datasource.DataSpec spec,boolean network){}
   });
   logs.append("\n请求头：真实来源页 Referer / 本机 APP User-Agent / 媒体 Accept；Range 由 Media3 管理");
   androidx.media3.exoplayer.source.ProgressiveMediaSource.Factory factory=new androidx.media3.exoplayer.source.ProgressiveMediaSource.Factory(http);
   factory.setLoadErrorHandlingPolicy(new androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy(){
     @Override public long getRetryDelayMsFor(androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy.LoadErrorInfo info){return HttpDiagnostic.isDenial(HttpDiagnostic.status(info.exception))?androidx.media3.common.C.TIME_UNSET:super.getRetryDelayMsFor(info);}
   });
   androidx.media3.exoplayer.source.ProgressiveMediaSource picture=factory.createMediaSource(MediaItem.fromUri(video));
   attachTrackDiagnostic(picture,mp4Mode?"MP4":(audio.isEmpty()?"单文件":"视频轨"),attempt);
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
       logs.append("\n"+track+" 请求失败："+HttpDiagnostic.details(error,info.uri.toString())+" / 本次已读="+info.bytesLoaded+" bytes / offset="+info.dataSpec.position);
       if(track.equals("MP4")&&!mediaRefused){mp4Http=code>0?"HTTP "+code:"网络读取失败："+HttpDiagnostic.causeTypes(error);refreshMp4();}
       if(HttpDiagnostic.isDenial(code)&&!mediaRefused){mediaRefused=true;BiliSession.noteRefusal();msg(track+" HTTP "+code+"：CDN拒绝访问，已停止本次播放，不切换节点重试。");player.stop();}
     }
   });
 }
 private static final String OPEN_SAMPLE="https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";
 private void openSample(){new android.app.AlertDialog.Builder(this).setTitle("开放授权视频对照").setMessage("Big Buck Bunny © 2008 Blender Foundation / www.bigbuckbunny.org，CC BY 3.0。用于验证本机播放器，不经过B站接口。").setPositiveButton("原生播放",(d,w)->{direct.setText(OPEN_SAMPLE);direct();}).setNeutralButton("浏览器打开",(d,w)->{direct.setText(OPEN_SAMPLE);openDirectBrowser();}).setNegativeButton("取消",null).show();}
 private void openDirectBrowser(){String u=https(direct.getText().toString().trim());if(u.isEmpty()){msg("请先填入已获授权的HTTPS媒体地址");return;}if(isBiliDirect(u)){msg("B站媒体流未确认外部播放授权，请使用官方视频页或开放授权样例对照。");return;}try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(u)));}catch(Exception e){msg("没有可用的浏览器");}}
 private static boolean isBiliDirect(String u){String h=Uri.parse(u).getHost();if(h==null)return true;h=h.toLowerCase(Locale.ROOT);return h.equals("bilivideo.com")||h.endsWith(".bilivideo.com")||h.equals("bilivideo.cn")||h.endsWith(".bilivideo.cn")||h.equals("solseed.cn")||h.endsWith(".solseed.cn");}
 private static String describeTracks(JSONArray a){if(a==null)return "0 条";StringBuilder out=new StringBuilder().append(a.length()).append(" 条");for(int i=0;i<Math.min(a.length(),12);i++){JSONObject x=a.optJSONObject(i);if(x==null)continue;ArrayList<String> all=streamCandidates(x);out.append("\n  id=").append(x.optInt("id")).append(" ").append(x.optString("codecs","未标明编码")).append(" 候选=").append(all.size());for(int j=0;j<Math.min(all.size(),8);j++)out.append("\n    ").append(MediaUrlPolicy.describe(all.get(j)));String chosen=MediaUrlPolicy.choose(all);if(!chosen.isEmpty())out.append("\n    选中 ").append(MediaUrlPolicy.describe(chosen));}return out.toString();}
 private static String describeMp4Tracks(JSONArray a){if(a==null)return "0 条";StringBuilder b=new StringBuilder().append(a.length()).append(" 条");for(int i=0;i<a.length();i++){JSONObject item=a.optJSONObject(i);ArrayList<String> all=streamCandidates(item);b.append("\n  id=").append(item==null?"未知":item.optInt("id")).append(" 候选=").append(all.size());for(String u:all)b.append("\n    ").append(MediaUrlPolicy.describeMp4(u));}return b.toString();}
 private void resolve(boolean dashMode){String raw=input.getText().toString().trim();java.util.regex.Matcher m=java.util.regex.Pattern.compile("BV[0-9A-Za-z]{10}").matcher(raw);if(!m.find()){msg("请输入完整BV号");return;}String bv=m.group();int part=1;try{if(raw.startsWith("https://")){Uri u=Uri.parse(raw);if(u.getQueryParameter("p")!=null)part=Integer.parseInt(u.getQueryParameter("p"));}}catch(Exception ignored){}final int p=Math.max(1,part),n=++generation,qn=QUALITY_CHOICES[Math.max(0,qualityPicker.getSelectedItemPosition())];closeEmbedded();currentVideoKey=bv+"#"+p;mp4Playing=false;dashPlaying=false;if(!dashMode)requestedQuality=qn;sessionGeneration++;subtitleGeneration++;playbackAttempt++;mediaRefused=false;player.stop();enableResolve(false);tracks.removeAllViews();setCues(new ArrayList<Cue>());if(!dashMode)clearMp4();logs.setText("V0.9.3 "+(dashMode?"DASH 独立对照":"HTML5 MP4 优先")+" / "+bv+" P"+p);
 android.view.inputmethod.InputMethodManager keyboard=(android.view.inputmethod.InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);if(keyboard!=null)keyboard.hideSoftInputFromWindow(input.getWindowToken(),0);input.clearFocus();
 msg("正在检查B站官方网页会话并查询视频信息…");
 io.execute(()->{String video="",audio="",rawMp4="",stage="登录状态",failure="未取得兼容媒体候选",qualityList="接口未列出";int actualQ=-1,loginState=-1;JSONArray subtitles=new JSONArray();ArrayList<String> notes=new ArrayList<>();try{
 final int sessionId=sessionGeneration;loginState=BiliSession.isLoggedIn(()->dead||sessionId!=sessionGeneration)?1:0;notes.add(loginState==1?"会话：官方接口确认已登录":"会话：匿名（未登录）");stage="视频信息";JSONObject meta=api("/x/web-interface/view?bvid="+bv);notes.add("视频信息：HTTP 200 / code=0 / "+meta.optString("title",bv));JSONObject rights=meta.optJSONObject("rights");
 stage="权限检查";if(meta.optInt("state",0)!=0||meta.optBoolean("is_upower_exclusive")||meta.optInt("is_upower_exclusive")!=0||(rights!=null&&(rights.optInt("pay")!=0||rights.optInt("ugc_pay")!=0)))throw new IOException("视频受限或付费，停止");
 JSONObject page=meta.getJSONArray("pages").getJSONObject(p-1);long cid=page.getLong("cid"),aid=meta.optLong("aid",0);if(cid<=0)throw new IOException("CID 无效");String ids="bvid="+bv+"&cid="+cid;notes.add("分P：AV "+aid+" / CID "+cid);

 if(dashMode){
 stage="DASH 接口";notes.add("DASH 请求画质："+VideoQuality.name(qn));JSONObject d=api("/x/player/playurl?"+ids+"&qn="+qn+"&fnval=16&fnver=0&fourk=0");
 if(d.optInt("is_preview")!=0||d.optBoolean("is_preview"))throw new IOException("受限预览，停止");
 notes.add("DASH 接口：HTTP 200 / code=0 / format="+d.optString("format")+" / quality="+d.optInt("quality"));
 JSONObject dash=d.optJSONObject("dash");if(dash!=null){JSONArray vs=dash.optJSONArray("video"),as=dash.optJSONArray("audio");notes.add("视频轨："+describeTracks(vs));notes.add("音频轨："+describeTracks(as));int allowedQ=d.optInt("quality",qn);int cap=allowedQ>0?Math.min(qn,allowedQ):qn;JSONObject v=videoChoice(vs,cap),a=audioChoice(as);if(v!=null&&a!=null){video=streamUrl(v);audio=streamUrl(a);notes.add("轨道筛选：H.264 / AAC，选中 "+VideoQuality.name(v.optInt("id",-1))+" / "+v.optInt("width")+"×"+v.optInt("height"));}else failure="DASH 无兼容视频和音频组合";}else failure="DASH 字段不存在";
 }else{
 stage="HTML5 MP4 接口";
 // Ordinary format negotiation, adapted from the single-file design of bilibili-parse and bili-cdn.
 // No fabricated cookies, IPs, client signatures or alternate request after refusal.
 notes.add("MP4 请求画质："+VideoQuality.name(qn));JSONObject d=api("/x/player/playurl?"+ids+"&qn="+qn+"&fnval=0&fnver=0&type=mp4&platform=html5&otype=json");
 if(d.optInt("is_preview")!=0||d.optBoolean("is_preview"))throw new IOException("受限预览，停止");
 String format=d.optString("format");actualQ=d.optInt("quality",-1);JSONArray qualities=d.optJSONArray("accept_quality");JSONArray descriptions=d.optJSONArray("accept_description");ArrayList<String> qlabels=new ArrayList<>();if(qualities!=null)for(int i=0;i<qualities.length();i++){int q=qualities.optInt(i,-1);if(q>0)qlabels.add(VideoQuality.name(q)+(descriptions!=null&&i<descriptions.length()?" ("+descriptions.optString(i)+")":""));}if(!qlabels.isEmpty())qualityList=String.join(" / ",qlabels);notes.add("HTML5 MP4 接口：HTTP 200 / code=0 / format="+format+" / quality="+actualQ);notes.add("接口列出的画质（不保证当前权限可获取）："+qualityList);if(VideoQuality.downgraded(qn,actualQ))notes.add("画质降级：请求 "+VideoQuality.name(qn)+"，返回 "+VideoQuality.name(actualQ)+"。不自动重新请求其他档位。");
 JSONArray a=d.optJSONArray("durl");notes.add("单文件候选："+describeMp4Tracks(a));
 if(a!=null&&a.length()==1){JSONObject item=a.optJSONObject(0);ArrayList<String> candidates=streamCandidates(item);rawMp4=candidates.isEmpty()?"":candidates.get(0);if(Mp4Diagnostics.looksMp4(format,rawMp4)){video=MediaUrlPolicy.chooseMp4(candidates);if(video.isEmpty())failure="已取得单文件地址，但未通过媒体地址安全检查";}else failure="已返回单文件，但无法确认MP4格式，不播放";}
 else if(a==null||a.length()==0){String rootUrl=d.optString("url","");if(!rootUrl.isEmpty()){rawMp4=rootUrl;if(Mp4Diagnostics.looksMp4(format,rootUrl)){video=MediaUrlPolicy.chooseMp4(Collections.singletonList(rootUrl));if(video.isEmpty())failure="已取得地址，但未通过安全检查";}else failure="无法确认MP4格式";}else failure="未返回MP4单文件地址";}
 else failure="返回多个分段，不将其误认为单文件MP4";
 if(!rawMp4.isEmpty())notes.add("MP4完整地址已保存至本机查看窗口，不写入日志");
 if(!video.isEmpty()&&Mp4Diagnostics.expired(video,System.currentTimeMillis())){failure="MP4 deadline 已过期，未请求媒体";video="";}
 }
 try{JSONObject st=api("/x/player/v2?"+ids).optJSONObject("subtitle");if(st!=null&&st.optJSONArray("subtitles")!=null)subtitles=st.getJSONArray("subtitles");notes.add("字幕接口：HTTP 200 / code=0 / "+subtitles.length()+" 条");}catch(Exception e){notes.add("字幕接口："+e.getClass().getSimpleName()+" "+e.getMessage());}
 }catch(Exception e){failure=stage+" 失败："+e.getClass().getSimpleName()+" "+e.getMessage();notes.add(failure);}
 final String v=video,audioUrl=audio,returned=rawMp4,reason=failure,ql=qualityList;final int aq=actualQ,loginResult=loginState;final JSONArray a=subtitles;runOnUiThread(()->{if(dead||n!=generation)return;renderAccount(loginResult);enableResolve(true);for(String note:notes)logs.append("\n"+note);
 if(!dashMode){returnedQuality=aq;availableQuality=ql;actualSize="尚未解码";refreshQuality();mp4Generation=n;mp4Raw=returned;mp4Url=v;mp4Http=v.isEmpty()?"未请求："+reason:"等待媒体响应";refreshMp4();if(!selectedMp4().isEmpty()){logs.append("\nMP4 deadline："+Mp4Diagnostics.deadlineText(selectedMp4(),System.currentTimeMillis()));startMp4Dns(v,n);}}
 if(!v.isEmpty())playBili(v,audioUrl,bv,!dashMode);else msg(reason+(returned.isEmpty()?"":"；可查看完整地址"));
 for(int k=0;k<a.length();k++){JSONObject st=a.optJSONObject(k);if(st==null)continue;String su=subtitleUrl(st.optString("subtitle_url",st.optString("subtitleUrl")));if(!su.isEmpty())tracks.addView(button(st.optString("lan_doc",st.optString("lan")),()->loadSubtitle(su,n)));}if(tracks.getChildCount()==0)logs.append("\n未取得独立字幕轨道。");});});
 }
 private void loadSubtitle(String url,int n){final int sn=++subtitleGeneration;subtitleStatus.setText("字幕：正在读取…");io.execute(()->{try{String safe=subtitleUrl(url);if(safe.isEmpty())throw new IOException("字幕地址不符合安全规则");ArrayList<Cue>a=parse(get(safe));if(a.isEmpty())throw new IOException("字幕轨道没有可用文字");runOnUiThread(()->{if(!dead&&n==generation&&sn==subtitleGeneration){setCues(a);subtitleStatus.setText("字幕：已获取 "+a.size()+" 句，可复制或导出");}});}catch(Exception e){runOnUiThread(()->{if(!dead&&n==generation&&sn==subtitleGeneration){subtitleStatus.setText("字幕读取失败："+e.getClass().getSimpleName());logs.append("\n字幕读取失败："+e.getClass().getSimpleName());}});}});}
 private static String subtitleUrl(String raw){String safe=https(raw);try{URI u=new URI(safe);String h=u.getHost();if(h==null||u.getFragment()!=null||(u.getPort()!=-1&&u.getPort()!=443))return "";h=h.toLowerCase(Locale.ROOT);return h.equals("hdslb.com")||h.endsWith(".hdslb.com")||h.equals("bilibili.com")||h.endsWith(".bilibili.com")?safe:"";}catch(Exception e){return "";}}
 private void resolveSubtitles(){
   if(subtitleBusy||!resolve.isEnabled())return;
   String raw=input.getText().toString().trim();java.util.regex.Matcher match=java.util.regex.Pattern.compile("BV[0-9A-Za-z]{10}").matcher(raw);
   if(!match.find()){subtitleStatus.setText("字幕：请输入完整 BV 号或视频链接");return;}
   final String bv=match.group();int part=1;try{if(raw.startsWith("https://")){String q=Uri.parse(raw).getQueryParameter("p");if(q!=null)part=Integer.parseInt(q);}}catch(Exception ignored){}
   final int p=Math.max(1,part);String key=bv+"#"+p;
   if(!key.equals(currentVideoKey)){closeEmbedded();generation++;playbackAttempt++;player.stop();player.clearMediaItems();clearMp4();dashPlaying=false;currentVideoKey=key;}
   final int n=generation,sn=++subtitleGeneration,sessionId=++sessionGeneration;
   subtitleBusy=true;enableResolve(false);tracks.removeAllViews();setCues(new ArrayList<Cue>());
   subtitleStatus.setText("字幕：独立查询 "+bv+" P"+p+"…");
   io.execute(()->{JSONArray found=new JSONArray();String failure="";int login=-1;long cid=0;try{
      JSONObject meta=api("/x/web-interface/view?bvid="+bv);JSONObject rights=meta.optJSONObject("rights");
      if(meta.optInt("state",0)!=0||meta.optBoolean("is_upower_exclusive")||meta.optInt("is_upower_exclusive")!=0||(rights!=null&&(rights.optInt("pay")!=0||rights.optInt("ugc_pay")!=0)))throw new IOException("视频受限或付费，停止");
      JSONArray pages=meta.getJSONArray("pages");if(p>pages.length())throw new IOException("分P不存在");cid=pages.getJSONObject(p-1).getLong("cid");if(cid<=0)throw new IOException("CID 无效");
      JSONObject data=api("/x/player/v2?bvid="+bv+"&cid="+cid);JSONObject sub=data.optJSONObject("subtitle");if(sub!=null&&sub.optJSONArray("subtitles")!=null)found=sub.getJSONArray("subtitles");
      try{login=BiliSession.isLoggedIn(()->dead||sessionId!=sessionGeneration)?1:0;}catch(Exception ignored){}
   }catch(Exception e){failure=e.getClass().getSimpleName()+": "+(e.getMessage()==null?"查询失败":e.getMessage());}
   final JSONArray result=found;final String error=failure;final int loginState=login;final long resolvedCid=cid;
   runOnUiThread(()->{if(dead)return;subtitleBusy=false;enableResolve(true);if(n!=generation||sn!=subtitleGeneration||sessionId!=sessionGeneration)return;
      if(loginState>=0)renderAccount(loginState);
      logs.append("\n独立字幕查询 "+bv+" / P"+p+" / CID "+resolvedCid+" / "+(error.isEmpty()?"接口返回 "+result.length()+" 条":error));
      if(!error.isEmpty()){subtitleStatus.setText("字幕查询失败："+error);return;}
      String preferred="";int priority=-1;int usable=0;
      for(int k=0;k<result.length();k++){JSONObject st=result.optJSONObject(k);if(st==null)continue;String u=subtitleUrl(st.optString("subtitle_url",st.optString("subtitleUrl")));if(u.isEmpty())continue;String lan=st.optString("lan",""),name=st.optString("lan_doc",lan);tracks.addView(button(name,()->loadSubtitle(u,n)));usable++;int rank=lan.toLowerCase(Locale.ROOT).contains("en")?2:lan.toLowerCase(Locale.ROOT).contains("zh")?1:0;if(rank>priority){priority=rank;preferred=u;}}
      subtitleStatus.setText(usable==0?"字幕：未返回可用轨道（可能无字幕或需登录）":"字幕：发现 "+usable+" 条轨道，点击语言切换");
      if(!preferred.isEmpty())loadSubtitle(preferred,n);
   });});
 }
 private void copySubtitles(){if(cues.isEmpty()){subtitleStatus.setText("字幕：暂无可复制内容");return;}StringBuilder text=new StringBuilder();for(Cue c:cues)text.append(c.text).append("\n");android.content.ClipboardManager clipboard=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);if(clipboard!=null){clipboard.setPrimaryClip(android.content.ClipData.newPlainText("字幕文字",text.toString()));subtitleStatus.setText("字幕：已复制 "+cues.size()+" 句");}}
 private static String srtTime(long ms){return String.format(Locale.ROOT,"%02d:%02d:%02d,%03d",ms/3600000,(ms/60000)%60,(ms/1000)%60,ms%1000);}
 private void exportSubtitles(){if(cues.isEmpty()){subtitleStatus.setText("字幕：暂无可导出内容");return;}StringBuilder s=new StringBuilder();for(int i=0;i<cues.size();i++){Cue c=cues.get(i);s.append(i+1).append('\n').append(srtTime(c.start)).append(" --> ").append(srtTime(c.end)).append('\n').append(c.text).append("\n\n");}pendingSubtitleExport=s.toString();Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType("application/x-subrip");intent.putExtra(Intent.EXTRA_TITLE,"bili-subtitles.srt");try{startActivityForResult(intent,12);}catch(Exception e){pendingSubtitleExport="";subtitleStatus.setText("字幕：无法打开保存窗口");}}
 private static String xml(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&apos;");}
 private static String reps(JSONArray a,String kind){StringBuilder b=new StringBuilder();if(a==null)return "";for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(x==null)continue;String c=x.optString("codecs");if(kind.equals("video")?!c.startsWith("avc"):!c.startsWith("mp4a"))continue;String u=https(x.optString("baseUrl",x.optString("base_url")));JSONObject s=x.optJSONObject("SegmentBase");if(s==null)s=x.optJSONObject("segment_base");if(s==null||u.isEmpty())continue;String init=s.optString("Initialization",s.optString("initialization")),idx=s.optString("indexRange",s.optString("index_range"));if(!init.matches("\\d+-\\d+")||!idx.matches("\\d+-\\d+"))continue;b.append("<Representation id=\"").append(kind).append(i).append("\" bandwidth=\"").append(Math.max(1,x.optLong("bandwidth",1))).append("\" mimeType=\"").append(kind).append("/mp4\" codecs=\"").append(xml(c)).append("\"><BaseURL>").append(xml(u)).append("</BaseURL><SegmentBase indexRange=\"").append(idx).append("\"><Initialization range=\"").append(init).append("\"/></SegmentBase></Representation>");}return b.toString();}
 private static String mpd(JSONObject d,double fallback){double dur=d.optDouble("duration",fallback);String v=reps(d.optJSONArray("video"),"video"),a=reps(d.optJSONArray("audio"),"audio");if(!Double.isFinite(dur)||dur<=0||v.isEmpty()||a.isEmpty())return null;return "<?xml version=\"1.0\"?><MPD xmlns=\"urn:mpeg:dash:schema:mpd:2011\" type=\"static\" profiles=\"urn:mpeg:dash:profile:isoff-on-demand:2011\" mediaPresentationDuration=\"PT"+dur+"S\" minBufferTime=\"PT2S\"><Period><AdaptationSet contentType=\"video\" segmentAlignment=\"true\">"+v+"</AdaptationSet><AdaptationSet contentType=\"audio\" segmentAlignment=\"true\">"+a+"</AdaptationSet></Period></MPD>";}
 private static long time(String s){String[] p=s.trim().replace(',','.').split(":");double n=0;for(String x:p)n=n*60+Double.parseDouble(x);return Math.round(n*1000);}
 private static ArrayList<Cue> parse(String text)throws Exception{ArrayList<Cue> a=new ArrayList<>();String t=text.replace("\uFEFF","").trim();if(t.startsWith("[")||t.startsWith("{")){JSONArray j;if(t.startsWith("["))j=new JSONArray(t);else{JSONObject o=new JSONObject(t);j=o.optJSONArray("body");if(j==null)j=o.getJSONArray("cues");}for(int i=0;i<j.length();i++){JSONObject x=j.getJSONObject(i);long s=Math.round(1000*x.optDouble("start",x.optDouble("from",-1))),e=Math.round(1000*x.optDouble("end",x.optDouble("to",-1)));String v=x.optString("en",x.optString("content",x.optString("text",""))),zh=x.optString("zh","");if(!zh.isEmpty())v+="\n"+zh;if(s>=0&&e>s&&!v.isEmpty())a.add(new Cue(s,e,v));}}else{for(String block:t.replace("\r","").split("\\n\\s*\\n")){String[] l=block.split("\\n");for(int i=0;i<l.length;i++){if(!l[i].contains("-->"))continue;try{String[] q=l[i].split("-->");long s=time(q[0]),e=time(q[1].trim().split("\\s+")[0]);String v=String.join("\n",Arrays.copyOfRange(l,i+1,l.length));if(s>=0&&e>s&&!v.isEmpty())a.add(new Cue(s,e,v));}catch(Exception ignored){}break;}}}a.sort(Comparator.comparingLong(c->c.start));return a;}
 private void setCues(ArrayList<Cue> a){cues.clear();cues.addAll(a);selected=active=-1;loop=false;loopButton.setText("循环关");cueList.removeAllViews();caption.setText("");if(a.isEmpty())cueList.addView(label("尚无字幕；可独立解析或导入 JSON、SRT、VTT 文件",14));for(int i=0;i<a.size();i++){Cue c=a.get(i);final int k=i;TextView t=label(stamp(c.start)+"   "+c.text,15);t.setPadding(dp(8),dp(10),dp(8),dp(10));t.setOnClickListener(v->seek(k));cueList.addView(t);}logs.append("\n字幕："+a.size()+"句");}
 private static String stamp(long ms){if(ms<0)return "--:--";long s=ms/1000;return String.format(Locale.ROOT,"%02d:%02d",s/60,s%60);}
 private void seek(int i){if(embedded!=null){subtitleStatus.setText("嵌入播放器暂无字幕跳转接口，请使用官方进度条");return;}if(i<0||i>=cues.size()||player.getDuration()<=0)return;selected=i;player.seekTo(cues.get(i).start);player.play();}
 private void resetVerification(){playbackVerified=false;verifyStart=-1;verifyLast=-1;verifyAdvance=0;}
 private void verifyPlayback(long t){if(playbackVerified||!player.isPlaying()){verifyLast=-1;return;}if(verifyStart<0)verifyStart=t;if(verifyLast>=0){long d=t-verifyLast;if(d>0&&d<600)verifyAdvance+=d;}verifyLast=t;androidx.media3.exoplayer.DecoderCounters v=player.getVideoDecoderCounters(),a=player.getAudioDecoderCounters();if(verifyAdvance>=5000&&v!=null&&a!=null&&v.renderedOutputBufferCount>0&&a.renderedOutputBufferCount>0){playbackVerified=true;msg("实际播放验证通过：连续累计进度 "+verifyAdvance+" ms，视频帧 "+v.renderedOutputBufferCount+"，音频缓冲 "+a.renderedOutputBufferCount);}}
 private void sync(){if(player==null||embedded!=null)return;long t=player.getCurrentPosition();verifyPlayback(t);if(loop&&selected>=0&&selected<cues.size()&&player.isPlaying()&&t>=cues.get(selected).end){player.seekTo(cues.get(selected).start);t=cues.get(selected).start;}clock.setText(stamp(t)+" / "+stamp(player.getDuration()));int n=-1;for(int i=0;i<cues.size();i++){Cue c=cues.get(i);if(c.start<=t&&t<c.end){n=i;break;}}if(n!=active){if(active>=0&&active<cueList.getChildCount())cueList.getChildAt(active).setBackgroundColor(Color.TRANSPARENT);active=n;caption.setText(n>=0?cues.get(n).text:"");if(n>=0){View v=cueList.getChildAt(n);v.setBackgroundColor(Color.rgb(221,235,255));cueScroll.smoothScrollTo(0,v.getTop());}}}
 @Override protected void onStop(){super.onStop();if(player!=null)player.pause();if(embedded!=null)embedded.onPause();}
 @Override protected void onResume(){super.onResume();if(embedded!=null)embedded.onResume();}
 @Override protected void onDestroy(){dead=true;closeEmbedded();handler.removeCallbacks(tick);io.shutdownNow();dnsIo.shutdownNow();BiliSession.dispose();if(player!=null)player.release();super.onDestroy();}
}
