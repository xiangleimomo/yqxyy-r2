package com.yqxyy.medialab;

import android.app.Activity;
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
            showBrowser(); seen.clear(); results.removeAllViews(); status.setText("已清空。");
        }));
        root.addView(actions);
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
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
        });
        web.setDownloadListener((u,ua,d,m,l) -> status.setText("下载请求未执行。"));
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
            status.setText("请输入有效 HTTPS 地址。"); return;
        }
        final int session = ++generation;
        releasePlayer();
        showBrowser();
        web.stopLoading();
        seen.clear();
        results.removeAllViews();
        status.setText("正在打开网页，请在网页内正常播放。");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return MediaAddressPolicy.httpsUri(req.getUrl().toString()) == null;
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
                if (req.isForMainFrame() && session == generation)
                    status.setText("网页加载失败（" + err.getErrorCode() + "）。");
            }
            @Override public void onPageFinished(WebView view, String u) {
                if (session == generation && seen.isEmpty())
                    status.setText("网页已加载。请手动播放，等待媒体请求。");
            }
        });
        String kind = MediaAddressPolicy.kind(raw);
        if (kind != null) {
            addResult(kind,raw);
            status.setText("已识别输入的媒体地址，请点击原生播放验证。");
        } else web.loadUrl(raw);
    }

    private void addResult(String kind,String raw) {
        if (seen.size() >= 30 || !seen.add(raw)) return;
        LinearLayout item = vertical();
        TextView title = label(kind + " · " + MediaAddressPolicy.display(raw));
        title.setMaxLines(3);
        item.addView(title);
        LinearLayout row = horizontal();
        weighted(row,button("复制地址",() -> copy(raw)));
        weighted(row,button("原生播放",() -> play(kind,raw)));
        item.addView(row);
        results.addView(item);
        status.setText("发现 " + seen.size() + " 条候选地址，尚未验证可播放性。");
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
        status.setText("正在使用本机播放器验证 " + kind + " 地址…");
        ExoPlayer p = new ExoPlayer.Builder(this).build();
        player = p;
        playerView.setPlayer(p);
        p.addListener(new Player.Listener() {
            @Override public void onPlaybackStateChanged(int state) {
                if (player != p || closed) return;
                if (state == Player.STATE_READY) status.setText("原生播放器已就绪。");
                else if (state == Player.STATE_BUFFERING) status.setText("原生播放器正在缓冲。");
                else if (state == Player.STATE_ENDED) status.setText("播放结束。");
            }
            @Override public void onIsPlayingChanged(boolean playing) {
                if (player == p && playing && !closed) status.setText("原生播放器正在播放。");
            }
            @Override public void onPlayerError(PlaybackException error) {
                if (player == p && !closed) status.setText("原生播放失败（" + error.getErrorCodeName() + "）。请重新检测或使用已授权的直链。");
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
