package com.yqxyy.tv;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.File;

/** Use the real production movie page, not a second HLS implementation.
 * No native account bridge, token injection, JS interfaces or TLS bypass.
 * Works with API 21; older WebView limitations are reported, not hidden. */
public final class WebsitePlaybackActivity extends Activity {
    private WebView browser;
    private FrameLayout root;
    private LinearLayout shell, toolbar;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private TextView status;
    private boolean handedOff, destroyed, failed;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private String initialUrl;
    private final Runnable timeout=()->{
        if(!destroyed&&!failed&&status!=null&&status.getVisibility()==View.VISIBLE)
            show("网页播放器尚未就绪。可重新加载或选择原生播放。");
    };
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        initialUrl=getIntent().getStringExtra("websiteUrl");
        if(!TvPlaybackRoute.validMovieUrl(initialUrl)){openNative();return;}
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON|
            android.view.WindowManager.LayoutParams.FLAG_FULLSCREEN);
        root=new FrameLayout(this);root.setBackgroundColor(Color.BLACK);setContentView(root);
        shell=TvUi.column(this);root.addView(shell,new FrameLayout.LayoutParams(-1,-1));
        toolbar=TvUi.row(this);toolbar.setBackgroundColor(TvUi.BG);
        toolbar.addView(TvUi.button(this,"返回",this::finish));
        toolbar.addView(TvUi.button(this,"原生播放",this::openNative));
        toolbar.addView(TvUi.button(this,"重新加载",()->{if(browser!=null){browser.reload();browser.requestFocus();}}));
        TextView label=TvUi.text(this,"网站播放器",14,TvUi.DIM,true);
        toolbar.addView(label,new LinearLayout.LayoutParams(0,-2,1f));
        shell.addView(toolbar,new LinearLayout.LayoutParams(-1,-2));
        status=TvUi.text(this,"正在打开网站播放器…",16,TvUi.WHITE,true);
        status.setPadding(12,6,12,6);status.setBackgroundColor(TvUi.CARD);
        shell.addView(status,new LinearLayout.LayoutParams(-1,-2));
        try{
            browser=new WebView(this);
            browser.setBackgroundColor(Color.BLACK);
            browser.setFocusable(true);browser.setFocusableInTouchMode(true);
            WebSettings settings=browser.getSettings();
            settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setUseWideViewPort(true);settings.setLoadWithOverviewMode(true);
            settings.setSupportMultipleWindows(false);settings.setJavaScriptCanOpenWindowsAutomatically(false);
            settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            // Preserve real engine version and share the site's mobile/non-desktop playback branch.
            String ua=settings.getUserAgentString().replace("; wv","").replace(" Version/4.0","");
            settings.setUserAgentString(ua+" YQXYYTV/1.0");
            CookieManager cookies=CookieManager.getInstance();
            cookies.setAcceptCookie(true);cookies.setAcceptThirdPartyCookies(browser,true);
            browser.setWebViewClient(new WebViewClient(){
                @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                    return request.isForMainFrame()&&!trusted(request.getUrl());
                }
                @Override public boolean shouldOverrideUrlLoading(WebView view,String url){
                    return !trusted(Uri.parse(url));
                }
                @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){
                    failed=false;show("正在加载网站播放页面…");
                    ui.removeCallbacks(timeout);ui.postDelayed(timeout,25000);
                }
                @Override public void onPageFinished(WebView view,String url){
                    if(failed||!trusted(Uri.parse(url)))return;
                    applyTvPresentation();
                    checkPage(0);
                }
                @Override public void onReceivedError(WebView view,int code,String description,String url){
                    if(url!=null&&url.equals(view.getUrl()))error("网页连接错误 "+code+"："+description);
                }
                @Override public void onReceivedError(WebView view,WebResourceRequest req,WebResourceError err){
                    if(req.isForMainFrame())error("网页连接错误 "+err.getErrorCode()+"："+err.getDescription());
                }
                @Override public void onReceivedHttpError(WebView view,WebResourceRequest req,WebResourceResponse err){
                    if(req.isForMainFrame())error("网站 HTTP "+err.getStatusCode());
                }
                @Override public void onReceivedSslError(WebView view,android.webkit.SslErrorHandler h,android.net.http.SslError err){
                    h.cancel();error("HTTPS 证书验证失败，已拒绝连接。");
                }
            });
            browser.setWebChromeClient(new WebChromeClient(){
                @Override public boolean onCreateWindow(WebView v,boolean dialog,boolean gesture,android.os.Message result){return false;}
                @Override public boolean onShowFileChooser(WebView v,android.webkit.ValueCallback<Uri[]> callback,FileChooserParams params){callback.onReceiveValue(null);return true;}
                @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m){
                    android.util.Log.d("YQXYY-TV-Website","JS "+m.messageLevel()+" line "+m.lineNumber());return true;
                }
                @Override public void onShowCustomView(View view,CustomViewCallback cb){
                    if(fullscreen!=null){cb.onCustomViewHidden();return;}
                    fullscreen=view;fullscreenCallback=cb;shell.setVisibility(View.GONE);
                    root.addView(view,new FrameLayout.LayoutParams(-1,-1));
                    view.requestFocus();
                }
                @Override public void onHideCustomView(){closeFullscreen();}
            });
            shell.addView(browser,new LinearLayout.LayoutParams(-1,0,1f));
            browser.requestFocus();browser.loadUrl(initialUrl);
        }catch(Exception|LinkageError e){error("本机 WebView 无法启动："+e.getClass().getSimpleName());}
    }
    private static boolean trusted(Uri uri){
        return uri!=null&&"https".equalsIgnoreCase(uri.getScheme())&&"yqxxyy.netlify.app".equalsIgnoreCase(uri.getHost())
            &&uri.getUserInfo()==null&&(uri.getPort()==-1||uri.getPort()==443);
    }
    private boolean trustedPage(){return browser!=null&&browser.getUrl()!=null&&trusted(Uri.parse(browser.getUrl()));}
    private void show(String text){if(status!=null){status.setText(text);status.setVisibility(View.VISIBLE);}}
    private void error(String text){failed=true;ui.removeCallbacks(timeout);show(text+" · 可切换原生播放");}
    private void applyTvPresentation(){
        if(!trustedPage())return;
        // Only presentation/focus changes in our own origin. The production site's
        // scripts, URL rules, video player, subtitles and source menus stay intact.
        browser.evaluateJavascript("(function(){if(document.getElementById('yqxyy-tv-style'))return;"+
            "var s=document.createElement('style');s.id='yqxyy-tv-style';"+
            "s.textContent='body[data-mobile-page=movie] .topbar,body[data-mobile-page=movie] .sf-app-header,body[data-mobile-page=movie] .sf-app-bottom,body[data-mobile-page=movie] .footer{display:none!important}body[data-mobile-page=movie] #app{padding-top:0!important;padding-bottom:0!important;max-width:none!important}button:focus,a:focus,input:focus,iframe:focus,video:focus{outline:3px solid #74dcff!important;outline-offset:2px}';"+
            "(document.head||document.documentElement).appendChild(s);})();",null);
    }
    private void checkPage(int attempt){
        if(destroyed||failed||!trustedPage())return;
        browser.evaluateJavascript("(function(){var a=document.querySelector('.movie-watch-frame video,.movie-watch-frame iframe');"+
            "if(a)return 'player';var b=document.querySelector('#app .empty');return b?'empty':'loading';})()",value->{
            if(destroyed||failed)return;
            if("\"player\"".equals(value)){ui.removeCallbacks(timeout);status.setVisibility(View.GONE);return;}
            if(attempt>=24){show("网页播放模块未就绪。旧 WebView 可能不支持网站脚本；可选择原生播放。");return;}
            ui.postDelayed(()->checkPage(attempt+1),1000);
        });
    }
    private void openNative(){
        if(handedOff)return;
        handedOff=true;
        Intent i=new Intent(this,PlayerActivity.class);
        if(getIntent().getExtras()!=null)i.putExtras(getIntent().getExtras());
        i.removeExtra("websiteUrl");
        try{startActivity(i);finish();}catch(Exception e){handedOff=false;error("原生播放器无法打开");}
    }
    private void closeFullscreen(){
        if(fullscreen==null)return;
        root.removeView(fullscreen);fullscreen=null;shell.setVisibility(View.VISIBLE);
        WebChromeClient.CustomViewCallback cb=fullscreenCallback;fullscreenCallback=null;
        if(cb!=null)cb.onCustomViewHidden();
        if(browser!=null)browser.requestFocus();
    }
    @Override public boolean onKeyDown(int key,KeyEvent event){
        if(key==KeyEvent.KEYCODE_BACK&&fullscreen!=null){closeFullscreen();return true;}
        if(key==KeyEvent.KEYCODE_MENU&&fullscreen==null&&toolbar!=null){toolbar.getChildAt(1).requestFocus();return true;}
        if(key==KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE&&trustedPage()){
            browser.evaluateJavascript("(function(){var v=document.querySelector('.movie-watch-frame video');if(v){if(v.paused)v.play();else v.pause();}})()",null);return true;
        }
        return super.onKeyDown(key,event);
    }
    @Override protected void onPause(){if(browser!=null)browser.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();if(browser!=null)browser.onResume();}
    @Override protected void onDestroy(){
        destroyed=true;ui.removeCallbacksAndMessages(null);
        closeFullscreen();
        if(browser!=null){browser.stopLoading();shell.removeView(browser);browser.destroy();browser=null;}
        if(isFinishing()&&!handedOff){
            String name=getIntent().getStringExtra("playlistFile");
            if(name!=null&&name.matches("tv-playlist-[a-zA-Z0-9-]+[.]json"))new File(getCacheDir(),name).delete();
        }
        super.onDestroy();
    }
}
