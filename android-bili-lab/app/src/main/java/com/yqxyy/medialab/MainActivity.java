package com.yqxyy.medialab;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.http.SslError;
import android.net.Uri;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import androidx.media3.datasource.HttpDataSource;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.os.PersistableBundle;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.*;
import android.widget.*;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.ui.PlayerView;
import java.util.LinkedHashSet;
import java.util.ArrayList;
import java.util.List;
import android.os.Handler;
import android.os.Looper;

public final class MainActivity extends Activity {
    private WebView web;
    private FrameLayout playbackFrame;
    private PlayerView playerView;
    private ExoPlayer player;
    private EditText address;
    private TextView status;
    private LinearLayout results;
    private final LinkedHashSet<String> seen = new LinkedHashSet<>();
    private volatile int generation;
    private boolean closed;
    private CheckBox autoMode;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean automatic, handoffPending, nativeActive, webRetained;
    private String originalPage, pendingRaw;
    private int handoffId;
    private String fixtureMedia;
    private TextView lineStatus;
    private volatile boolean classroomSession;
    private final LineSession lines=new LineSession();
    private final Runnable linePoll=this::inspectClassroomLine;
    private int lineRequests;
    private Spinner providerPicker;
    private TextView selectedLine;
    private String activeLine="";
    private volatile boolean externalDiagnostic;
    private static final String EMBED_PAGE="https://medialab.invalid/authorized-embed";
    private String selectedEmbed;
    private boolean embedMode;
    private String savedAddress(int i){return getPreferences(MODE_PRIVATE).getString("address."+ProviderRoster.IDS[i],ProviderRoster.defaultPage(i));}
    private void saveLineAddress(){
        int i=providerPicker.getSelectedItemPosition();if(i<0)return;
        String raw=address.getText().toString().trim();
        String resolved=LineAddress.resolve(raw,ProviderRoster.TMDB);
        if(resolved==null){report("请输入获准使用的 HTTPS 页面或媒体地址。","LINE_ADDRESS_INVALID");return;}
        new AlertDialog.Builder(this).setTitle("保存授权测试地址").setMessage("请确认你有权嵌入该页面或独立播放该媒体。保存后选择线路可一键加载。")
            .setPositiveButton("确认并保存",(d,w)->{getPreferences(MODE_PRIVATE).edit().putString("address."+ProviderRoster.IDS[i],raw).apply();if(providerPicker.getSelectedItemPosition()==i)updateSelection();appendLog("LINE_ADDRESS_SAVED provider="+ProviderRoster.IDS[i]);})
            .setNegativeButton("取消",null).show();
    }
    private void startSavedLine(){
        int i=providerPicker.getSelectedItemPosition();if(i<0)return;
        String saved=savedAddress(i);
        if(saved.isEmpty()){report("此线路未配置获准使用的地址。","LINE_NOT_CONFIGURED provider="+ProviderRoster.IDS[i]);return;}
        address.setText(saved);startPage();
    }
    private void loadAuthorizedEmbed(){web.loadDataWithBaseURL(EMBED_PAGE,LineAddress.embedHtml(selectedEmbed),"text/html","UTF-8",EMBED_PAGE);}

    private void resetForLine(){
        generation++;cancelAuto();abandonHandoff();handler.removeCallbacks(linePoll);
        classroomSession=false;externalDiagnostic=false;originalPage=null;fixtureMedia=null;lines.reset();lineRequests=0;
        activeLine="";embedMode=false;selectedEmbed=null;seen.clear();attempted.clear();results.removeAllViews();web.stopLoading();web.loadUrl("about:blank");showBrowser();
        address.setText("");lineStatus.setText("线路会话：尚未开始");
    }
    private void recordOutcome(String result){
        if(activeLine.isEmpty()){Toast.makeText(this,"请先打开本线路测试页面",Toast.LENGTH_SHORT).show();return;}
        appendLog("LINE_MANUAL_RESULT session="+generation+" provider="+activeLine+" tmdb="+ProviderRoster.TMDB+" result="+result);
        getPreferences(MODE_PRIVATE).edit().putString("result."+activeLine,result).apply();
        updateSelection();
        Toast.makeText(this,"已记录测试结果",Toast.LENGTH_SHORT).show();
    }
    private void updateSelection(){
        int i=providerPicker.getSelectedItemPosition();if(i<0)return;
        String prior=getPreferences(MODE_PRIVATE).getString("result."+ProviderRoster.IDS[i],"未测试");
        selectedLine.setText((i+1)+" / "+ProviderRoster.IDS.length+" · "+ProviderRoster.NAMES[i]+" · "+prior+"\n"+(ProviderRoster.isDirectPreset(i)?"独立嵌入格式 · 实播待验证":"聚合页线路 · 独立嵌入能力待验证"));
    }
    private long unavailableLogged=-1;
    private static final String READ_FIXTURE_SOURCE="(function(){if(location.origin!=='https://medialab.invalid')return null;var f=document.getElementById('fixture'),v=f&&f.contentDocument&&f.contentDocument.getElementById('v');return v?(v.currentSrc||v.src||null):null;})()";
    private boolean simpleFixtureTrial;
    // Only read the first-party page's declared player state. No access to iframe contents.
    private static final String READ_LINE="(function(){if(location.origin!=='https://yqxxyy.netlify.app')return null;var m=window.MovieClassroom;if(!m||!Number.isSafeInteger(m.generation))return null;var f=document.querySelector('.movie-watch-frame iframe'),v=document.querySelector('.movie-watch-frame video');var mode=f?'embed':v?'direct':'idle';var host='';try{if(f)host=new URL(f.getAttribute('src')||'',location.href).hostname;}catch(e){}return {route:location.hash,revision:m.generation,mode:mode,host:host};})()";
    private void scheduleLinePoll(){
        handler.removeCallbacks(linePoll);
        if(classroomSession && !closed && web.getVisibility()==View.VISIBLE) handler.postDelayed(linePoll,500);
    }
    private void inspectClassroomLine(){
        if(!classroomSession || closed) return;
        final int page=generation;
        web.evaluateJavascript(READ_LINE,json->{
            if(closed || !classroomSession || page!=generation) return;
            try{
                org.json.JSONObject obj=new org.json.JSONObject(json);
                if(lines.update(obj.optString("route"),obj.getLong("revision"),obj.optString("mode"),obj.optString("host"))){
                    if(handoffPending) abandonHandoff();
                    seen.clear(); attempted.clear(); results.removeAllViews(); lineRequests=0;
                    String mode=lines.mode();
                    String title="线路会话 #"+lines.epoch()+" · "+("embed".equals(mode)?"第三方嵌入":"direct".equals(mode)?"网站自有播放器":"未选择影片");
                    lineStatus.setText(title+("embed".equals(mode)?" · "+lines.host():""));
                    report("线路已变化，旧结果已清除；仅统计本次可见媒体请求。","LINE_CHANGED epoch="+lines.epoch()+" mode="+mode+" host="+lines.host());
                    if("embed".equals(mode)) appendLog("HANDOFF_UNAVAILABLE epoch="+lines.epoch()+" reason=NO_INDEPENDENT_MEDIA_PERMISSION_VERIFIED");
                    scheduleInspection();
                }
            }catch(org.json.JSONException ignored){ }
            scheduleLinePoll();
        });
    }
    private static final String FIXTURE_PAGE="https://medialab.invalid/embedded-test";
    private static final String WEBSITE="https://yqxxyy.netlify.app/#/movies";
    private boolean fixturePage(){return fixtureMedia!=null && FIXTURE_PAGE.equals(web.getUrl());}
    private String videoDocument(){return fixturePage()?"document.getElementById('fixture').contentDocument":"document";}
    private final LinkedHashSet<String> attempted = new LinkedHashSet<>();
    private final Runnable inspect = this::inspectPlayingMedia;
    // Inspect only a normally exposed HTML video in the current document.
    // No cross-origin frame access, script clicks, request modifications or credentials.
    private static final String READ_PLAYING =
        "(function(){var a=Array.from(document.querySelectorAll('video')).filter(function(v){return !v.paused&&!v.ended&&v.readyState>=2&&v.currentSrc&&Number.isFinite(v.duration)&&v.duration>0;});if(a.length!==1)return null;var v=a[0];return {url:v.currentSrc,duration:v.duration,time:v.currentTime};})()";
    private void cancelAuto() {
        automatic=false;
        handler.removeCallbacks(inspect);
    }
    private void scheduleInspection() {
        handler.removeCallbacks(inspect);
        if(automatic && !closed && !handoffPending && !nativeActive)
            handler.postDelayed(inspect,2000);
    }
    private void inspectPlayingMedia() {
        if(!automatic || closed || handoffPending || nativeActive) return;
        // Website playback stays in its own player until a cooperating authorized
        // source offers a supported native handoff. Requests alone prove no identity.
        if(classroomSession || externalDiagnostic) return;
        final int session=generation;
        final boolean fixture=fixturePage();
        String script=fixture?READ_FIXTURE_SOURCE:READ_PLAYING;
        web.evaluateJavascript(script,json->{
            if(closed || session!=generation || !automatic || handoffPending || nativeActive) return;
            if(fixture){
                try{Object value=new org.json.JSONTokener(json).nextValue();if(value instanceof String && tryPublicSample((String)value,"controlled_player_source"))return;}catch(org.json.JSONException ignored){}
                scheduleInspection();return;
            }
            try {
                org.json.JSONObject v=new org.json.JSONObject(json);
                String raw=v.optString("url");
                double duration=v.optDouble("duration",-1), time=v.optDouble("time",-1);
                if(HandoffPolicy.canIdentify(raw,seen,duration,time) && attempted.add(raw)) {
                    appendLog("AUTO_IDENTIFIED_ACTIVE_VIDEO durationMs="+Math.round(duration*1000));
                    prepareHandoff(MediaAddressPolicy.kind(raw),raw,true,duration);
                    return;
                }
            } catch(org.json.JSONException ignored) { }
            scheduleInspection();
        });
    }
    private boolean tryPublicSample(String raw,String origin){
        if(!automatic || closed || handoffPending || nativeActive || !fixturePage() || !PublicTrialPolicy.accepts(fixtureMedia,raw) || !attempted.add(raw))return false;
        if(!seen.contains(raw))addResult(MediaAddressPolicy.kind(raw),raw);
        appendLog("PUBLIC_TRIAL_START source="+origin+" "+safeLocation(raw));
        prepareHandoff(MediaAddressPolicy.kind(raw),raw,true,-1);
        return true;
    }
    private void abandonHandoff() {
        handoffId++;
        confirming=false;
        simpleFixtureTrial=false;
        handoffPending=false; nativeActive=false;
        releasePlayer();
    }
    private void fallback(String reason) {
        boolean restore=webRetained;
        boolean wasNative=nativeActive;
        boolean mightBePaused=confirming || (handoffPending && restore);
        abandonHandoff();
        showBrowser();
        if((wasNative && restore) || mightBePaused) {
            // Restore the normally exposed HTML video; browser policy may require a tap.
            web.evaluateJavascript("(function(){var v="+videoDocument()+".querySelectorAll('video');if(v.length===1){var p=v[0].play();if(p)p.catch(function(){});}})()",null);
        } else if(wasNative && fixtureMedia!=null) {
            loadFixture();
        } else if(wasNative && originalPage!=null && MediaAddressPolicy.kind(originalPage)==null) {
            if(embedMode && selectedEmbed!=null)loadAuthorizedEmbed();else web.loadUrl(originalPage);
        }
        report("已保留或返回网页播放；必要时点击继续。","HANDOFF_FALLBACK "+reason);
        scheduleInspection(); scheduleLinePoll();
    }
    private static final int EXPORT_LOG = 701;
    private final StringBuilder log = new StringBuilder();
    private String pendingExport = "";
    private int webErrors;
    private File logFile() { return new File(getFilesDir(), "diagnostics.txt"); }
    private void appendLog(String message) {
        if (closed) return;
        log.append(new SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", Locale.ROOT).format(new Date()))
           .append(" | ").append(message).append('\n');
        if (log.length() > 48000) {
            int cut = log.indexOf("\n",log.length()-40000);
            log.delete(0,cut < 0 ? log.length()-40000 : cut+1);
        }
        try (FileOutputStream out = new FileOutputStream(logFile())) {
            out.write(log.toString().getBytes(StandardCharsets.UTF_8));
        } catch (java.io.IOException ignored) { /* In-memory log is still available. */ }
    }
    private static String safeLocation(String raw) {
        java.net.URI u = MediaAddressPolicy.httpsUri(raw);
        // Paths as well as query strings can contain secrets. Only retain host and media kind.
        if (u == null) return "[non-HTTPS or invalid]";
        String kind = MediaAddressPolicy.kind(raw);
        return u.getHost() + (kind == null ? "" : " [" + kind + "]");
    }
    private void report(String statusText, String event) {
        status.setText(statusText); appendLog(event);
    }
    private void showLog() {
        TextView details = label(log.length()==0 ? "暂无日志" : log.toString());
        details.setTextIsSelectable(true);
        details.setTextSize(12);
        ScrollView scroll = new ScrollView(this); scroll.addView(details);
        new AlertDialog.Builder(this).setTitle("检测日志（已隐藏 URL 路径及参数）").setView(scroll)
            .setPositiveButton("复制日志",(d,w)->copy(log.toString()))
            .setNeutralButton("导出 TXT",(d,w)->exportLog())
            .setNegativeButton("关闭",null).show();
    }
    private void exportLog() {
        pendingExport = log.toString();
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("text/plain").putExtra(Intent.EXTRA_TITLE,"MediaLab-diagnostics.txt");
        try { startActivityForResult(i,EXPORT_LOG); }
        catch (Exception e) { Toast.makeText(this,"无法打开文件选择器，请复制日志。",Toast.LENGTH_LONG).show(); }
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if (request != EXPORT_LOG) return;
        if (result == RESULT_OK && data != null && data.getData() != null) {
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                if (out == null) throw new java.io.IOException("No output stream");
                out.write(pendingExport.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this,"日志已导出",Toast.LENGTH_SHORT).show();
            } catch (Exception e) { report("日志导出失败，请使用复制日志。","EXPORT_ERROR " + e.getClass().getSimpleName()); }
        }
        pendingExport = "";
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private LinearLayout vertical() {
        LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); return box;
    }
    private LinearLayout horizontal() { return new LinearLayout(this); }
    private TextView label(String value) {
        TextView t = new TextView(this); t.setText(value); t.setPadding(dp(8),dp(4),dp(8),dp(4)); return t;
    }
    private Button button(String value, Runnable action) {
        Button b = new Button(this); b.setText(value); b.setAllCaps(false);
        b.setOnClickListener(v -> action.run()); return b;
    }
    private void weighted(LinearLayout row, View v) {
        row.addView(v,new LinearLayout.LayoutParams(0,-2,1f));
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            if (logFile().isFile() && logFile().length() <= 192000) {
                try (java.io.FileInputStream in = new java.io.FileInputStream(logFile());
                     java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream()) {
                    byte[] buffer = new byte[4096]; int n;
                    while ((n=in.read(buffer))!=-1) bytes.write(buffer,0,n);
                    log.append(bytes.toString("UTF-8"));
                }
            }
        } catch (Exception ignored) { }
        appendLog("APP_START v" + BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ") Android API=" + Build.VERSION.SDK_INT + " WebView=" +
            (Build.VERSION.SDK_INT >= 26 && WebView.getCurrentWebViewPackage()!=null ? WebView.getCurrentWebViewPackage().versionName : "unknown"));
        LinearLayout root = vertical();
        root.addView(label("媒体解析实验室 · v" + BuildConfig.VERSION_NAME + "（" + BuildConfig.VERSION_CODE + "）"));
        root.addView(label("统一测试编号：TMDB "+ProviderRoster.TMDB+" · 哈利·波特与魔法石（仅用于片目识别）"));
        providerPicker=new Spinner(this);
        ArrayAdapter<String> adapter=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,ProviderRoster.NAMES);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        providerPicker.setAdapter(adapter);root.addView(providerPicker);
        selectedLine=label("选择测试线路");root.addView(selectedLine);
        LinearLayout nav=horizontal();
        weighted(nav,button("上一条",()->providerPicker.setSelection(Math.max(0,providerPicker.getSelectedItemPosition()-1))));
        weighted(nav,button("下一条",()->providerPicker.setSelection(Math.min(ProviderRoster.IDS.length-1,providerPicker.getSelectedItemPosition()+1))));
        root.addView(nav);
        address=new EditText(this);address.setSingleLine(true);
        address.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        address.setHint("已选线路的播放页地址，可修改");
        root.addView(address,new LinearLayout.LayoutParams(-1,-2));
        LinearLayout config=horizontal();
        weighted(config,button("保存本线路",this::saveLineAddress));
        weighted(config,button("重载所选线路",this::startSavedLine));
        root.addView(config);
        LinearLayout presets=horizontal();
        weighted(presets,button("公开 HLS 样片",()->startFixture(EmbeddedFixture.HLS)));
        weighted(presets,button("公开 MP4 样片",()->startFixture(EmbeddedFixture.MP4)));
        root.addView(presets);
        LinearLayout outcomes=horizontal();
        weighted(outcomes,button("播放正常",()->recordOutcome("播放正常")));
        weighted(outcomes,button("播放失败",()->recordOutcome("播放失败")));
        weighted(outcomes,button("待核实",()->recordOutcome("待核实")));
        root.addView(outcomes);
        LinearLayout options=horizontal();
        autoMode=new CheckBox(this); autoMode.setText("自动验证 / 播放"); autoMode.setChecked(true);
        options.addView(autoMode,new LinearLayout.LayoutParams(0,-2,1f));
        weighted(options,button("返回网页",()->{cancelAuto();fallback("USER_RETURN");}));
        root.addView(options);
        autoMode.setText("公开样片自动试播");
        autoMode.setOnCheckedChangeListener((b,on)->{if(!on){cancelAuto(); if(handoffPending) fallback("AUTO_DISABLED");}else{automatic=true; scheduleInspection();}});
        LinearLayout actions = horizontal();
        weighted(actions,button("打开 / 重新检测",this::startPage));
        weighted(actions,button("清空",() -> {
            generation++; cancelAuto(); abandonHandoff(); originalPage=null; fixtureMedia=null; classroomSession=false; externalDiagnostic=false; activeLine=""; embedMode=false;selectedEmbed=null; handler.removeCallbacks(linePoll); lines.reset(); lineStatus.setText("线路会话：已清空"); web.stopLoading(); web.loadUrl("about:blank");
            showBrowser(); seen.clear(); results.removeAllViews(); report("已清空检测结果，历史日志保留。","RESULTS_CLEARED");
        }));
        root.addView(actions);
        LinearLayout logs = horizontal();
        weighted(logs,button("查看 / 导出日志",this::showLog));
        weighted(logs,button("清空日志",()->new AlertDialog.Builder(this).setMessage("确定清除历史检测日志？")
            .setPositiveButton("清空",(d,w)->{log.setLength(0); appendLog("LOG_RESET");}).setNegativeButton("取消",null).show()));
        root.addView(logs);
        status = label("选择线路自动嵌入；点击播放器开始播放。候选地址可在本机查看，并手动原生试播。");
        root.addView(status);
        lineStatus=label("线路会话：独立测试");
        root.addView(lineStatus);
        FrameLayout frame = new FrameLayout(this);
        playbackFrame=frame;
        createBrowser();
        playerView = new PlayerView(this);
        playerView.setUseController(true);
        playerView.setVisibility(View.GONE);
        frame.addView(playerView,new FrameLayout.LayoutParams(-1,-1));
        root.addView(frame,new LinearLayout.LayoutParams(-1,0,3f));
        root.addView(label("检测结果（每会话最多30条不同地址） · 完整地址仅本机可见；日志脱敏"));
        results = vertical();
        ScrollView scroll = new ScrollView(this);
        scroll.addView(results);
        root.addView(scroll,new LinearLayout.LayoutParams(-1,0,2f));
        setContentView(root);
        providerPicker.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){
            private int last=-1;
            @Override public void onItemSelected(android.widget.AdapterView<?> parent,View view,int position,long id){if(last>=0&&last!=position){resetForLine();appendLog("LINE_SELECTED "+ProviderRoster.IDS[position]);}last=position;address.setText(savedAddress(position));updateSelection();if(!savedAddress(position).isEmpty())startPage();}
            @Override public void onNothingSelected(android.widget.AdapterView<?> parent){}
        });
        updateSelection();
    }

    private void createBrowser(){
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); appendLog("WEB_PERMISSION_DENIED"); }
            @Override public boolean onConsoleMessage(ConsoleMessage msg) {
                if (msg.messageLevel()==ConsoleMessage.MessageLevel.ERROR || msg.messageLevel()==ConsoleMessage.MessageLevel.WARNING) {
                    if (webErrors++ < 30) appendLog("WEB_CONSOLE_" + msg.messageLevel() + " " + safeLocation(msg.sourceId()) + " line=" + msg.lineNumber());
                }
                return true;
            }
        });
        web.setDownloadListener((u,ua,d,m,l) -> report("下载请求未执行。","DOWNLOAD_IGNORED " + safeLocation(u)));
        playbackFrame.addView(web,0,new FrameLayout.LayoutParams(-1,-1));
    }
    private void recreateBrowser(){
        if(web!=null){web.stopLoading();playbackFrame.removeView(web);web.destroy();}
        createBrowser();
    }
    private void showBrowser() {
        playerView.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        web.onResume();
    }

    private void startPage() {
        fixtureMedia=null;
        String raw=LineAddress.resolve(address.getText().toString().trim(),ProviderRoster.TMDB);
        if(raw==null){report("请先填写获准使用的 HTTPS 地址。","INPUT_INVALID");return;}
        int i=providerPicker.getSelectedItemPosition();if(i<0)return;
        activeLine=ProviderRoster.IDS[i];
        embedMode=MediaAddressPolicy.kind(raw)==null;selectedEmbed=embedMode?raw:null;
        startSession(raw);
        lineStatus.setText("线路 "+ProviderRoster.NAMES[i]+" · 会话 #"+generation);
        appendLog("LINE_TEST_START session="+generation+" provider="+activeLine+" tmdb="+ProviderRoster.TMDB);
    }
    private void startFixture(String media) {
        activeLine="";embedMode=false;selectedEmbed=null;fixtureMedia=media;
        address.setText(FIXTURE_PAGE);
        startSession(FIXTURE_PAGE);
    }
    private void loadFixture(){
        web.loadDataWithBaseURL(FIXTURE_PAGE,EmbeddedFixture.html(fixtureMedia),"text/html","UTF-8",FIXTURE_PAGE);
    }
    private void startSession(String raw) {
        if (MediaAddressPolicy.httpsUri(raw) == null) {
            report("请输入有效 HTTPS 地址。","INPUT_INVALID"); return;
        }
        final int session = ++generation;
        handler.removeCallbacks(linePoll);
        unavailableLogged=-1;
        classroomSession=false;
        externalDiagnostic=fixtureMedia==null && MediaAddressPolicy.kind(raw)==null;
        lines.reset(); lineRequests=0;
        lineStatus.setText(classroomSession?"线路会话：正在读取网站播放状态":"线路会话：独立测试");
        cancelAuto(); abandonHandoff();
        automatic=autoMode.isChecked(); originalPage=raw; attempted.clear();
        webRetained=false;
        web.getSettings().setMediaPlaybackRequiresUserGesture(true);
        recreateBrowser();
        showBrowser();
        seen.clear();
        results.removeAllViews();
        webErrors=0;
        report("正在打开网页，请正常播放；后台检测不会中断网页。","DETECTION_START " + safeLocation(raw)+" auto="+automatic);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                boolean block = MediaAddressPolicy.httpsUri(req.getUrl().toString()) == null;
                if (block && session==generation) appendLog("NAVIGATION_BLOCKED");
                return block;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                if ("GET".equalsIgnoreCase(req.getMethod())) {
                    String u = req.getUrl().toString();
                    String kind = MediaAddressPolicy.kind(u);
                    if (kind != null) {
                        final long epoch=lines.epoch();
                        runOnUiThread(() -> {
                            if(closed || session!=generation || view!=web) return;
                            if(classroomSession || externalDiagnostic){
                                if(classroomSession && (epoch!=lines.epoch() || "idle".equals(lines.mode())))return;
                                if(seen.contains(u) || seen.size()>=30)return;
                                lineRequests++;
                                // Passive observation only. Full URL lives in the current UI session;
                                // no request headers, cookies, raw URLs in logs, or access-control bypass.
                                addResult(kind,u);
                                appendLog("LINE_OBSERVATION session="+session+" provider="+activeLine+" #"+lineRequests+" "+safeLocation(u)+" identity=unverified");
                                status.setText("本次发现 "+lineRequests+" 条不同候选地址，点击查看或原生试播；未确认正片身份。");
                            } else {
                                // Never expose unrelated requests; only an explicit direct input or exact selected open sample.
                                if(fixtureMedia!=null){if(PublicTrialPolicy.accepts(fixtureMedia,u)){addResult(kind,u);tryPublicSample(u,"webview_request");}}
                                else if(u.equals(originalPage))addResult(kind,u);
                            }
                        });
                    }
                }
                return null;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (session != generation) return;
                if (req.isForMainFrame()) report("网页加载失败（" + err.getErrorCode() + "）。","WEB_MAIN_ERROR code=" + err.getErrorCode() + " " + safeLocation(req.getUrl().toString()));
                else if (webErrors++ < 30) appendLog("WEB_RESOURCE_ERROR code=" + err.getErrorCode() + " " + safeLocation(req.getUrl().toString()));
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse response) {
                if (session != generation) return;
                String event = "HTTP_ERROR " + response.getStatusCode() + " " + safeLocation(req.getUrl().toString());
                if (req.isForMainFrame()) report("网页 HTTP 错误：" + response.getStatusCode(),event);
                else if (webErrors++ < 30) appendLog(event);
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                if (session==generation) appendLog("TLS_ERROR code=" + error.getPrimaryError() + " " + safeLocation(error.getUrl()));
            }
            @Override public void onPageFinished(WebView view, String u) {
                if (session != generation) return;
                appendLog("PAGE_FINISHED " + safeLocation(u) + " candidates=" + seen.size());
                if (seen.isEmpty() && lineRequests==0) status.setText("页面加载事件已收到；请确认画面并正常播放。");
                scheduleInspection(); scheduleLinePoll();
            }
        });
        String kind = MediaAddressPolicy.kind(raw);
        if (kind != null) {
            addResult(kind,raw);
            if(automatic) prepareHandoff(kind,raw,false,-1);
            else status.setText("已识别输入的媒体地址，请点击原生播放验证。");
        } else {
            if(fixtureMedia!=null) { appendLog("EMBED_FIXTURE_OPEN "+safeLocation(fixtureMedia)); loadFixture(); }
            else if(embedMode){appendLog("AUTHORIZED_EMBED_OPEN "+safeLocation(raw));loadAuthorizedEmbed();}
            else web.loadUrl(raw);
            scheduleInspection(); scheduleLinePoll();
            web.postDelayed(()->{if(!classroomSession && !closed && session==generation && seen.isEmpty() && lineRequests==0) report("30秒未观察到媒体请求，网页继续播放。","NO_CANDIDATE_AFTER_30S"); else if(!classroomSession && !closed && session==generation && !nativeActive && !handoffPending) appendLog("AUTO_WAIT_IDENTITY_OR_MANUAL");},30000);
        }
    }

    private void addResult(String kind,String raw) {
        if (seen.size() >= 30 || !seen.add(raw)) return;
        LinearLayout item = vertical();
        final int resultSession=generation;
        TextView title = label(kind + " · " + safeLocation(raw));
        title.setMaxLines(3);
        item.addView(title);
        LinearLayout row = horizontal();
        weighted(row,button("查看完整地址",() -> {
            TextView full=label(raw); full.setTextIsSelectable(true);
            ScrollView scroll=new ScrollView(this); scroll.addView(full);
            new AlertDialog.Builder(this).setTitle(kind+" 完整地址（仅本机显示）").setView(scroll)
                .setPositiveButton("复制",(d,w)->copy(raw)).setNegativeButton("关闭",null).show();
        }));
        weighted(row,button("复制地址",() -> copy(raw)));
        weighted(row,button("原生试播",() -> { if(resultSession!=generation)return;cancelAuto();appendLog("MANUAL_NATIVE_TRIAL session="+generation+" provider="+activeLine+" "+safeLocation(raw));prepareHandoff(kind,raw,false,-1); }));
        item.addView(row);
        results.addView(item);
        report("发现 " + seen.size() + " 条候选地址，尚未验证可播放性。","CANDIDATE #" + seen.size() + " " + safeLocation(raw));
        if(automatic && !externalDiagnostic && !handoffPending && !nativeActive) {
            status.setText("已发现候选，等待确认当前播放视频；也可手动试播。");
            scheduleInspection();
        }
    }

    private void copy(String raw) {
        ClipData clip = ClipData.newPlainText("媒体地址",raw);
        if (Build.VERSION.SDK_INT >= 33) {
            PersistableBundle extras = new PersistableBundle();
            extras.putBoolean("android.content.extra.IS_SENSITIVE",true);
            clip.getDescription().setExtras(extras);
        }
        ((ClipboardManager)getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(clip);
        Toast.makeText(this,"已复制",Toast.LENGTH_SHORT).show();
    }

    private void prepareHandoff(String kind,String raw,boolean auto,double expectedDuration) {
        if(MediaAddressPolicy.kind(raw)==null || closed) return;
        if(nativeActive) fallback("REPLACE_NATIVE");
        abandonHandoff();
        simpleFixtureTrial=auto && expectedDuration<0 && fixturePage() && PublicTrialPolicy.accepts(fixtureMedia,raw);
        pendingRaw=raw; handoffPending=true; webRetained=false;
        final int token=handoffId;
        report("网页继续播放，正在预加载原生播放器…","HANDOFF_PREPARE "+safeLocation(raw)+" auto="+auto);
        ExoPlayer p=new ExoPlayer.Builder(this).build();
        player=p;
        p.setPlayWhenReady(false);
        p.addListener(new Player.Listener() {
            @Override public void onPlaybackStateChanged(int state) {
                if(player!=p || closed || token!=handoffId) return;
                if(state==Player.STATE_READY && handoffPending) {
                    boolean video=p.getCurrentTracks().isTypeSupported(androidx.media3.common.C.TRACK_TYPE_VIDEO);
                    long duration=p.getDuration();
                    appendLog("HANDOFF_READY durationMs="+duration+" video="+video);
                    if(!video || (auto && !simpleFixtureTrial && !HandoffPolicy.durationMatches(duration,expectedDuration))) {
                        fallback("NATIVE_VALIDATION_MISMATCH"); return;
                    }
                    if(simpleFixtureTrial) pausePublicFixture(p,raw,token);
                    else if(auto) confirmCurrentAndPause(p,raw,token);
                    else activateNative(p,false,0);
                } else if(nativeActive) {
                    if(state==Player.STATE_READY) report("原生播放器已就绪。","NATIVE_READY");
                    else if(state==Player.STATE_BUFFERING) {
                        report("原生播放器正在缓冲。","NATIVE_BUFFERING");
                        handler.postDelayed(()->{if(player==p && nativeActive && p.getPlaybackState()==Player.STATE_BUFFERING) fallback("NATIVE_BUFFER_TIMEOUT");},20000);
                    } else if(state==Player.STATE_ENDED) report("播放结束。","NATIVE_ENDED");
                }
            }
            @Override public void onIsPlayingChanged(boolean playing) {
                if(player==p && nativeActive && playing && !closed) {report("原生播放器正在播放。","NATIVE_PLAYING session="+generation+" provider="+activeLine);if(simpleFixtureTrial)appendLog("PUBLIC_TRIAL_PLAYING");}
            }
            @Override public void onPlayerError(PlaybackException error) {
                if(player!=p || closed) return;
                StringBuilder reason=new StringBuilder(error.getErrorCodeName()).append(" code=").append(error.errorCode);
                Throwable cause=error.getCause();
                for(int i=0;cause!=null&&i<8;i++,cause=cause.getCause()) {
                    reason.append(" / ").append(cause.getClass().getSimpleName());
                    if(cause instanceof HttpDataSource.InvalidResponseCodeException)
                        reason.append(" HTTP=").append(((HttpDataSource.InvalidResponseCodeException)cause).responseCode);
                }
                appendLog("NATIVE_ERROR session="+generation+" provider="+activeLine+" "+reason);
                fallback(reason.toString());
            }
        });
        p.setMediaItem(new MediaItem.Builder().setUri(raw)
            .setMimeType("HLS".equals(kind)?MimeTypes.APPLICATION_M3U8:MimeTypes.VIDEO_MP4).build());
        p.prepare();
        handler.postDelayed(()->{if(player==p && handoffPending && token==handoffId) fallback("PREPARE_TIMEOUT");},15000);
    }
    private void pausePublicFixture(ExoPlayer p,String raw,int token){
        if(confirming)return;
        confirming=true;
        String js="(function(){if(location.origin!=='https://medialab.invalid')return false;var f=document.getElementById('fixture'),v=f&&f.contentDocument&&f.contentDocument.getElementById('v');if(!v||(v.currentSrc||v.src)!=="+org.json.JSONObject.quote(raw)+")return false;v.pause();return true;})()";
        web.evaluateJavascript(js,json->{
            if(closed || player!=p || token!=handoffId || !handoffPending)return;
            confirming=false;
            if(!"true".equals(json)){fallback("PUBLIC_FIXTURE_CHANGED");return;}
            appendLog("PUBLIC_TRIAL_READY no_duration_match=true");
            activateNative(p,true,0);
        });
    }
    private boolean confirming;
    private void confirmCurrentAndPause(ExoPlayer p,String raw,int token) {
        if(confirming) return;
        confirming=true;
        // Re-read source and position just before switching. Pause only that exact
        // exposed video; no attempt to control a foreign frame.
        String js="(function(){var a=Array.from("+videoDocument()+".querySelectorAll('video')).filter(function(v){return !v.paused&&!v.ended&&v.readyState>=2;});if(a.length!==1)return null;var v=a[0];if(v.currentSrc!=="+org.json.JSONObject.quote(raw)+"||!Number.isFinite(v.duration)||!Number.isFinite(v.currentTime))return null;var t=v.currentTime;v.pause();return {time:t,duration:v.duration};})()";
        web.evaluateJavascript(js,json->{
            if(closed || player!=p || token!=handoffId || !handoffPending) return;
            confirming=false;
            try {
                org.json.JSONObject v=new org.json.JSONObject(json);
                double time=v.optDouble("time",-1),duration=v.optDouble("duration",-1);
                webRetained=true;
                if(time<0 || !HandoffPolicy.durationMatches(p.getDuration(),duration)) {fallback("POSITION_OR_DURATION_CHANGED");return;}
                activateNative(p,true,Math.round(time*1000));
            } catch(org.json.JSONException e) {fallback("ACTIVE_MEDIA_CHANGED");}
        });
    }
    private void activateNative(ExoPlayer p,boolean retained,long position) {
        if(player!=p || !handoffPending) return;
        handoffPending=false; nativeActive=true; webRetained=retained;
        if(!retained) {
            // Manual handoff from an opaque iframe cannot guarantee pausing or
            // preserving its position. Only now stop the page; fallback reloads it.
            web.stopLoading(); web.loadUrl("about:blank");
        }
        web.onPause(); web.setVisibility(View.GONE);
        playerView.setPlayer(p); playerView.setVisibility(View.VISIBLE);
        p.seekTo(position); p.play();
        report(simpleFixtureTrial?"公开样片已切换到原生播放器（从头播放），等待实际播放。":retained?"原生播放器已接管，已继承进度。":"原生播放器已接管（从头播放）。","HANDOFF_SWITCH positionMs="+position+" retained="+retained);
        handler.postDelayed(()->{if(player==p && nativeActive && !p.isPlaying() && p.getPlayWhenReady() && p.getPlaybackState()!=Player.STATE_ENDED) fallback("START_TIMEOUT");},20000);
    }

    private void releasePlayer() {
        ExoPlayer p = player; player = null;
        if (playerView != null) playerView.setPlayer(null);
        if (p != null) p.release();
    }
    @Override protected void onPause() {
        cancelAuto(); handler.removeCallbacks(linePoll);
        if(handoffPending) fallback("ACTIVITY_PAUSED");
        if (player != null) player.pause();
        if (web != null) web.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (web != null && web.getVisibility() == View.VISIBLE) { web.onResume(); if(autoMode!=null && autoMode.isChecked() && originalPage!=null) {automatic=true;scheduleInspection();} scheduleLinePoll(); }
    }
    @Override protected void onDestroy() {
        closed = true; generation++;
        cancelAuto(); handler.removeCallbacksAndMessages(null);
        abandonHandoff();
        if (web != null) {
            web.stopLoading();
            if (web.getParent() instanceof ViewGroup) ((ViewGroup)web.getParent()).removeView(web);
            web.destroy();
        }
        seen.clear();
        super.onDestroy();
    }
}
