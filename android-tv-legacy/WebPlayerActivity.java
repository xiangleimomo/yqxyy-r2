package com.yqxyy.tv;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import android.os.Handler;
import android.os.Looper;
import android.widget.LinearLayout;
import android.widget.FrameLayout;
import android.widget.TextView;

/**
 * Explicit opt-in fallback for the existing website's third-party embedded
 * players. Does not claim a media URL is decodable by native ExoPlayer.
 * Keeps navigation on the selected provider host; blocks popups/new windows.
 */
public final class WebPlayerActivity extends Activity {
  private WebView browser;
  private FrameLayout root;
  private View fullscreen;
  private WebChromeClient.CustomViewCallback callback;
  private TextView message;
  private final Handler ui=new Handler(Looper.getMainLooper());
  private boolean pageFailed;
  private boolean pageLoaded;
  private final Runnable timeout=()->{if(message!=null&&!pageFailed&&!pageLoaded){message.setText("网页加载超时，请重新加载或返回切换线路。");message.setVisibility(View.VISIBLE);}};

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    String raw=getIntent().getStringExtra("url");
    Uri uri;
    try {uri=Uri.parse(raw);}catch(Exception ex){finish();return;}
    if(!"https".equalsIgnoreCase(uri.getScheme())||uri.getHost()==null||
        uri.getUserInfo()!=null||uri.getHost().trim().isEmpty()){
      finish();return;
    }
    root=new FrameLayout(this);
    root.setBackgroundColor(Color.BLACK);setContentView(root);
    browser=new WebView(this);
    browser.setBackgroundColor(Color.BLACK);
    WebSettings settings=browser.getSettings();
    settings.setJavaScriptEnabled(true);
    // Report the real WebView version; a fabricated newer browser cannot add JS or codec support.
    String browserAgent=settings.getUserAgentString();
    android.util.Log.i("YQXYY-TV-Web","WebView UA: "+browserAgent);
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(browser,true);
    settings.setUseWideViewPort(true);
    settings.setLoadWithOverviewMode(true);
    browser.setFocusable(true);browser.setFocusableInTouchMode(true);
    settings.setDomStorageEnabled(true);
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setSupportMultipleWindows(false);
    settings.setJavaScriptCanOpenWindowsAutomatically(false);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    browser.setWebViewClient(new WebViewClient(){
      @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){
        pageFailed=false;pageLoaded=false;message.setText("正在加载网页…");message.setVisibility(View.VISIBLE);
        ui.removeCallbacks(timeout);ui.postDelayed(timeout,25000);
      }
      @Override public void onPageFinished(WebView view,String url){
        if(!pageFailed){
          pageLoaded=true;ui.removeCallbacks(timeout);
          message.setText("网页已加载（不代表视频已就绪），使用遥控器操作播放器。");
          ui.postDelayed(()->{if(pageLoaded&&!pageFailed&&message!=null)message.setVisibility(View.GONE);},4000);
        }
      }
      @Override public void onReceivedError(WebView view,int code,String description,String failingUrl){
        if(failingUrl!=null&&failingUrl.equals(view.getUrl()))showError("网页连接失败："+code+" · "+description);
      }
      @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError error){
        if(request.isForMainFrame())showError("网页连接失败："+error.getErrorCode()+" · "+error.getDescription());
      }
      @Override public void onReceivedHttpError(WebView view,WebResourceRequest request,WebResourceResponse error){
        if(request.isForMainFrame())showError("网页 HTTP "+error.getStatusCode());
      }
      @Override public void onReceivedSslError(WebView view,android.webkit.SslErrorHandler handler,android.net.http.SslError error){
        handler.cancel();showError("HTTPS 证书验证失败，已阻止不安全连接。");
      }
      @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req) {
        if(!req.isForMainFrame())return false;
        return !isSafeProviderNavigation(req.getUrl());
      }
      @Override public boolean shouldOverrideUrlLoading(WebView view,String url) {
        try{
          return !isSafeProviderNavigation(Uri.parse(url));
        }catch(Exception ex){return true;}
      }
    });
    browser.setWebChromeClient(new WebChromeClient(){
      @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m){android.util.Log.d("YQXYY-TV-Web","JS "+m.messageLevel()+" line "+m.lineNumber());return true;}
      @Override public boolean onCreateWindow(WebView v,boolean dialog,boolean gesture,android.os.Message result) {
        return false;
      }
      @Override public void onShowCustomView(View view,CustomViewCallback cb){
        if(fullscreen!=null){cb.onCustomViewHidden();return;}
        fullscreen=view;callback=cb;
        root.addView(view,new FrameLayout.LayoutParams(-1,-1));
        browser.setVisibility(View.GONE);
      }
      @Override public void onHideCustomView(){closeFullscreen();}
    });
    root.addView(browser,new FrameLayout.LayoutParams(-1,-1));
    LinearLayout tools=TvUi.row(this);
    tools.addView(TvUi.button(this,"重新加载",()->{browser.reload();browser.requestFocus();}));
    tools.addView(TvUi.button(this,"返回线路",this::finish));
    FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(-2,-2,android.view.Gravity.TOP|android.view.Gravity.RIGHT);
    lp.setMargins(0,8,16,0);root.addView(tools,lp);
    message=TvUi.text(this,"正在加载网页…",16,TvUi.WHITE,true);
    message.setBackgroundColor(0xdd101827);message.setPadding(16,10,16,10);
    FrameLayout.LayoutParams info=new FrameLayout.LayoutParams(-1,-2,android.view.Gravity.BOTTOM);
    root.addView(message,info);
    browser.requestFocus();
    browser.loadUrl(uri.toString());
  }
  private void showError(String error){pageFailed=true;ui.removeCallbacks(timeout);if(message!=null){message.setText(error);message.setVisibility(View.VISIBLE);}android.util.Log.w("YQXYY-TV-Web",error);}
  private static boolean isSafeProviderNavigation(Uri uri){
    if(uri==null||!"https".equalsIgnoreCase(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null)return false;
    String host=uri.getHost().toLowerCase(java.util.Locale.ROOT);
    String[] blocked={"doubleclick.net","googlesyndication.com","googleadservices.com","adservice.google.com",
      "adnxs.com","popads.net","popcash.net","propellerads.com","onclickads.net","exoclick.com",
      "exosrv.com","adsterra.com","hilltopads.net","realsrv.com","trafficjunky.net","adscore.com",
      "clickadu.com","popmyads.com","a-ads.com","ad-maven.com"};
    for(String domain:blocked)if(host.equals(domain)||host.endsWith("."+domain))return false;
    return true;
  }

  private void closeFullscreen(){
    if(fullscreen==null)return;
    root.removeView(fullscreen);fullscreen=null;
    browser.setVisibility(View.VISIBLE);
    if(callback!=null)callback.onCustomViewHidden();
    callback=null;
  }
  @Override public boolean onKeyDown(int keyCode,KeyEvent event){
    if(keyCode==KeyEvent.KEYCODE_BACK&&fullscreen!=null){closeFullscreen();return true;}
    return super.onKeyDown(keyCode,event);
  }
  @Override protected void onPause(){if(browser!=null)browser.onPause();super.onPause();}
  @Override protected void onResume(){super.onResume();if(browser!=null)browser.onResume();}
  @Override protected void onDestroy(){
    ui.removeCallbacksAndMessages(null);closeFullscreen();
    if(browser!=null){browser.stopLoading();root.removeView(browser);browser.destroy();browser=null;}
    super.onDestroy();
  }
}
