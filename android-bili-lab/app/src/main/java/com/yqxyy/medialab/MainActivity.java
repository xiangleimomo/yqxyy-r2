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

public final class MainActivity extends Activity {
    private WebView web;
    private PlayerView playerView;
    private ExoPlayer player;
    private EditText address;
    private TextView status;
    private LinearLayout results;
    private final LinkedHashSet<String> seen = new LinkedHashSet<>();
    private volatile int generation;
    private boolean closed;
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
        appendLog("APP_START v1.0.3 Android API=" + Build.VERSION.SDK_INT + " WebView=" +
            (Build.VERSION.SDK_INT >= 26 && WebView.getCurrentWebViewPackage()!=null ? WebView.getCurrentWebViewPackage().versionName : "unknown"));
        LinearLayout root = vertical();
        root.addView(label("媒体解析实验室 · 轻量版"));
        address = new EditText(this);
        address.setSingleLine(true);
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setHint("HTTPS 视频网页或 M3U8 / MP4");
        root.addView(address,new LinearLayout.LayoutParams(-1,-2));
        LinearLayout actions = horizontal();
        weighted(actions,button("打开 / 重新检测",this::startPage));
        weighted(actions,button("清空",() -> {
            generation++; releasePlayer(); web.stopLoading(); web.loadUrl("about:blank");
            showBrowser(); seen.clear(); results.removeAllViews(); report("已清空检测结果，历史日志保留。","RESULTS_CLEARED");
        }));
        root.addView(actions);
        LinearLayout logs = horizontal();
        weighted(logs,button("查看 / 导出日志",this::showLog));
        weighted(logs,button("清空日志",()->new AlertDialog.Builder(this).setMessage("确定清除历史检测日志？")
            .setPositiveButton("清空",(d,w)->{log.setLength(0); appendLog("LOG_RESET");}).setNegativeButton("取消",null).show()));
        root.addView(logs);
        status = label("仅用于获准访问的媒体。打开网页后正常播放，发现地址后点击原生播放。");
        root.addView(status);
        FrameLayout frame = new FrameLayout(this);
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
        frame.addView(web,new FrameLayout.LayoutParams(-1,-1));
        playerView = new PlayerView(this);
        playerView.setUseController(true);
        playerView.setVisibility(View.GONE);
        frame.addView(playerView,new FrameLayout.LayoutParams(-1,-1));
        root.addView(frame,new LinearLayout.LayoutParams(-1,0,3f));
        root.addView(label("检测结果（最多30条） · 复制 / 原生播放"));
        results = vertical();
        ScrollView scroll = new ScrollView(this);
        scroll.addView(results);
        root.addView(scroll,new LinearLayout.LayoutParams(-1,0,2f));
        setContentView(root);
    }

    private void showBrowser() {
        playerView.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        web.onResume();
    }

    private void startPage() {
        String raw = address.getText().toString().trim();
        if (MediaAddressPolicy.httpsUri(raw) == null) {
            report("请输入有效 HTTPS 地址。","INPUT_INVALID"); return;
        }
        final int session = ++generation;
        releasePlayer();
        showBrowser();
        web.stopLoading();
        seen.clear();
        results.removeAllViews();
        webErrors=0;
        report("正在打开网页，请在网页内正常播放。","DETECTION_START " + safeLocation(raw));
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
                    if (kind != null) runOnUiThread(() -> {
                        if (!closed && session == generation) addResult(kind,u);
                    });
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
                if (seen.isEmpty()) status.setText("网页已加载。请手动播放，等待媒体请求。");
            }
        });
        String kind = MediaAddressPolicy.kind(raw);
        if (kind != null) {
            addResult(kind,raw);
            status.setText("已识别输入的媒体地址，请点击原生播放验证。");
        } else {
            web.loadUrl(raw);
            web.postDelayed(()->{if(!closed && session==generation && seen.isEmpty()) report("30秒未发现候选地址，可继续播放或导出日志。","NO_CANDIDATE_AFTER_30S");},30000);
        }
    }

    private void addResult(String kind,String raw) {
        if (seen.size() >= 30 || !seen.add(raw)) return;
        LinearLayout item = vertical();
        TextView title = label(kind + " · " + MediaAddressPolicy.display(raw));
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
        weighted(row,button("原生播放",() -> play(kind,raw)));
        item.addView(row);
        results.addView(item);
        report("发现 " + seen.size() + " 条候选地址，尚未验证可播放性。","CANDIDATE #" + seen.size() + " " + safeLocation(raw));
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

    private void play(String kind,String raw) {
        if (MediaAddressPolicy.kind(raw) == null) return;
        generation++;
        web.stopLoading();
        web.loadUrl("about:blank");
        web.onPause();
        web.setVisibility(View.GONE);
        releasePlayer();
        playerView.setVisibility(View.VISIBLE);
        report("正在使用本机播放器验证 " + kind + " 地址…","NATIVE_START " + safeLocation(raw));
        ExoPlayer p = new ExoPlayer.Builder(this).build();
        player = p;
        playerView.setPlayer(p);
        p.addListener(new Player.Listener() {
            @Override public void onPlaybackStateChanged(int state) {
                if (player != p || closed) return;
                if (state == Player.STATE_READY) report("原生播放器已就绪。","NATIVE_READY durationMs=" + p.getDuration());
                else if (state == Player.STATE_BUFFERING) report("原生播放器正在缓冲。","NATIVE_BUFFERING");
                else if (state == Player.STATE_ENDED) report("播放结束。","NATIVE_ENDED");
            }
            @Override public void onIsPlayingChanged(boolean playing) {
                if (player == p && !closed) {
                    if (playing) report("原生播放器正在播放。","NATIVE_PLAYING");
                    else appendLog("NATIVE_NOT_PLAYING positionMs=" + p.getCurrentPosition());
                }
            }
            @Override public void onPlayerError(PlaybackException error) {
                if (player != p || closed) return;
                StringBuilder reason = new StringBuilder(error.getErrorCodeName()).append(" code=").append(error.errorCode);
                Throwable cause=error.getCause();
                for (int i=0; cause!=null && i<8; i++,cause=cause.getCause()) {
                    reason.append(" / ").append(cause.getClass().getSimpleName());
                    if (cause instanceof HttpDataSource.InvalidResponseCodeException)
                        reason.append(" HTTP=").append(((HttpDataSource.InvalidResponseCodeException)cause).responseCode);
                }
                report("原生播放失败（" + reason + "）。","NATIVE_ERROR " + reason);
            }
        });
        MediaItem media = new MediaItem.Builder().setUri(raw)
                .setMimeType("HLS".equals(kind) ? MimeTypes.APPLICATION_M3U8 : MimeTypes.VIDEO_MP4).build();
        p.setMediaItem(media); p.prepare(); p.play();
    }

    private void releasePlayer() {
        ExoPlayer p = player; player = null;
        if (playerView != null) playerView.setPlayer(null);
        if (p != null) p.release();
    }
    @Override protected void onPause() {
        if (player != null) player.pause();
        if (web != null) web.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (web != null && web.getVisibility() == View.VISIBLE) web.onResume();
    }
    @Override protected void onDestroy() {
        closed = true; generation++;
        releasePlayer();
        if (web != null) {
            web.stopLoading();
            if (web.getParent() instanceof ViewGroup) ((ViewGroup)web.getParent()).removeView(web);
            web.destroy();
        }
        seen.clear();
        super.onDestroy();
    }
}
