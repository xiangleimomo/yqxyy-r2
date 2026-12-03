package com.yqxyy.tv;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.WebChromeClient;
import android.webkit.JsResult;
import android.webkit.JsPromptResult;
import java.io.ByteArrayInputStream;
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
  private String entryUrl,lastSafeUrl;
  private boolean recovering;
  // TV WebViews are older and more restricted than PC Chrome / phone WebView.
  // Start in compatibility mode: block known ad networks, avoid heuristic false positives.
  private volatile boolean compatibility=true;
  private boolean mainHttpError;
  private TextView protectionButton;
  private long lastNotice;
  private final java.util.concurrent.atomic.AtomicInteger blockedCount=new java.util.concurrent.atomic.AtomicInteger();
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
    if(uri==null||!TvAdFilter.validEntry(uri.toString())){finish();return;}
    entryUrl=uri.toString();lastSafeUrl=entryUrl;
    root=new FrameLayout(this);
    root.setBackgroundColor(Color.BLACK);setContentView(root);
    browser=new WebView(this);
    browser.setBackgroundColor(Color.BLACK);
    WebSettings settings=browser.getSettings();
    settings.setJavaScriptEnabled(true);
    // Match the working phone app's browser identity and storage/cookie setup.
    String mediaUserAgent=settings.getUserAgentString()
      .replace("; wv","").replace(" Version/4.0","")
      .replaceAll("\\s{2,}"," ").trim();
    settings.setUserAgentString(mediaUserAgent+" YQXYYAndroid/1.5");
    settings.setDatabaseEnabled(true);
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(browser,true);
    if(android.os.Build.VERSION.SDK_INT>=26)settings.setSafeBrowsingEnabled(true);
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
    // Route target=_blank and window.open through the explicit deny callback.
    // Match the working phone app: keep target=_blank embeds in one WebView.
    settings.setSupportMultipleWindows(false);
    settings.setJavaScriptCanOpenWindowsAutomatically(false);
    settings.setGeolocationEnabled(false);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    // Match the working phone app: allow only HTTP subresources required by HTTPS embeds.
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
    browser.setWebViewClient(new WebViewClient(){
      @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){
        if(!guardStarted(view,url))return;
        pageFailed=false;pageLoaded=false;message.setText("正在加载网页…");message.setVisibility(View.VISIBLE);
        ui.removeCallbacks(timeout);ui.postDelayed(timeout,25000);
      }
      @Override public void onPageFinished(WebView view,String url){
        if(!TvAdFilter.allowedTopLevel(entryUrl,url))return;
        decorate(view);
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
        if(request.isForMainFrame()){
          mainHttpError=true;
          showError("网页 HTTP "+error.getStatusCode()+" · 源站错误，请返回线路");
        }
      }
      @Override public void onReceivedSslError(WebView view,android.webkit.SslErrorHandler handler,android.net.http.SslError error){
        handler.cancel();showError("HTTPS 证书验证失败，已阻止不安全连接。");
      }
      @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req) {
        String url=req.getUrl().toString();
        if(!req.isForMainFrame())return TvAdFilter.blockedResource(url,compatibility);
        return denyNavigation(url);
      }
      @Override public boolean shouldOverrideUrlLoading(WebView view,String url) {
        // Legacy callbacks can also represent subframes; block known ads here.
        if(TvAdFilter.allowedUnknownFrame(url))return false;
        noticeBlocked();return true;
      }
      @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
        return filteredResource(req.getUrl().toString());
      }
      @Override public WebResourceResponse shouldInterceptRequest(WebView view,String url){
        return filteredResource(url);
      }
    });
    browser.setWebChromeClient(new WebChromeClient(){
      @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m){android.util.Log.d("YQXYY-TV-Web","JS "+m.messageLevel()+" line "+m.lineNumber());return true;}
      @Override public boolean onCreateWindow(WebView v,boolean dialog,boolean gesture,android.os.Message result) {
        noticeBlocked();return false;
      }
      @Override public boolean onJsAlert(WebView v,String url,String message,JsResult result){
        result.cancel();noticeBlocked();return true;
      }
      @Override public boolean onJsConfirm(WebView v,String url,String message,JsResult result){
        result.cancel();noticeBlocked();return true;
      }
      @Override public boolean onJsPrompt(WebView v,String url,String message,String initial,JsPromptResult result){
        result.cancel();noticeBlocked();return true;
      }
      @Override public void onShowCustomView(View view,CustomViewCallback cb){
        if(fullscreen!=null){cb.onCustomViewHidden();return;}
        fullscreen=view;callback=cb;
        root.addView(view,new FrameLayout.LayoutParams(-1,-1));
        browser.setVisibility(View.GONE);
      }
      @Override public void onHideCustomView(){closeFullscreen();}
    });
    browser.setDownloadListener((url,agent,disposition,mime,length)->noticeBlocked());
    root.addView(browser,new FrameLayout.LayoutParams(-1,-1));
    LinearLayout tools=TvUi.row(this);
    protectionButton=TvUi.button(this,"广告防护：兼容",this::toggleProtection);
    tools.addView(protectionButton);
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
  private void noticeBlocked(){
    blockedCount.incrementAndGet();
    long now=android.os.SystemClock.elapsedRealtime();
    if(now-lastNotice>2500){lastNotice=now;android.widget.Toast.makeText(this,"已拦截弹窗或广告跳转",android.widget.Toast.LENGTH_SHORT).show();}
  }
  private boolean denyNavigation(String url){
    if(TvAdFilter.allowedTopLevel(entryUrl,url))return false;
    noticeBlocked();return true;
  }
  private WebResourceResponse filteredResource(String url){
    if(!TvAdFilter.blockedResource(url,compatibility))return null;
    blockedCount.incrementAndGet();
    return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
  }
  private boolean guardStarted(WebView view,String url){
    if(TvAdFilter.allowedTopLevel(entryUrl,url)){lastSafeUrl=url;recovering=false;mainHttpError=false;return true;}
    view.stopLoading();noticeBlocked();
    if(!recovering){recovering=true;view.post(()->{if(browser==view&&!isFinishing())view.loadUrl(lastSafeUrl);});}
    return false;
  }
  private void decorate(WebView view){
    if(!compatibility&&!mainHttpError&&view!=null&&TvAdFilter.allowedTopLevel(entryUrl,view.getUrl()))view.evaluateJavascript(TvAdFilter.cosmeticScript(),null);
  }

  private void toggleProtection(){
    if(mainHttpError){
      android.widget.Toast.makeText(this,"当前线路返回服务器错误，请返回选择其他可用线路。",android.widget.Toast.LENGTH_LONG).show();return;
    }
    compatibility=!compatibility;
    protectionButton.setText(compatibility?"广告防护：兼容":"广告防护：严格");
    if(browser!=null){browser.loadUrl(entryUrl);browser.requestFocus();}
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
    android.util.Log.i("YQXYY-TV-Web","Blocked ad/popup requests: "+blockedCount.get());
    super.onDestroy();
  }
}
