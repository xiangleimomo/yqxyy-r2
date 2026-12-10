package com.yqxyy.english;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.ScrollView;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.Player;
import androidx.media3.common.PlaybackException;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.ui.PlayerView;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONObject;

/** Diagnostic overlay on the existing official website player. Never modifies its
 * requests, reads cross-origin frame content, or exports third-party media URLs. */
@androidx.media3.common.util.UnstableApi
public final class MovieNativeLab {
    private static final String SAMPLE_HLS="https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";
    private static final String SAMPLE_MP4="https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";
    private final Activity activity;
    private final WebView browser;
    private final FrameLayout root;
    private final Button button;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Map<String,Integer> requests=new LinkedHashMap<>();
    private final String origin;
    private volatile String session="";
    private boolean running, destroyed;
    private int pollGeneration;
    private AlertDialog info;
    private TextView report;
    private Dialog trial;
    private ExoPlayer player;
    private final Runnable tick=this::poll;
    public MovieNativeLab(Activity a,WebView w,FrameLayout r){
        activity=a;browser=w;root=r;
        android.net.Uri u=android.net.Uri.parse(BuildConfig.APP_URL);
        origin=u.getScheme()+"://"+u.getAuthority();
        button=new Button(a);button.setText("媒体诊断");button.setAllCaps(false);button.setVisibility(View.GONE);
        FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.END);
        lp.topMargin=dp(54);lp.rightMargin=dp(8);root.addView(button,lp);
        button.setOnClickListener(v->showInfo());
    }
    private int dp(int n){return Math.round(n*activity.getResources().getDisplayMetrics().density);}
    private boolean trusted(){
        try {android.net.Uri u=android.net.Uri.parse(browser.getUrl()==null?"":browser.getUrl());return origin.equals(u.getScheme()+"://"+u.getAuthority());}
        catch(Exception e){return false;}
    }
    public void resume(){if(destroyed)return;running=true;main.removeCallbacks(tick);main.post(tick);}
    public void pause(){running=false;pollGeneration++;main.removeCallbacks(tick);reset();closeTrial();}
    public void reset(){
        pollGeneration++;synchronized(requests){session="";requests.clear();}
        button.setVisibility(View.GONE);if(info!=null)info.dismiss();info=null;report=null;
        closeTrial();
    }
    public void destroy(){pause();destroyed=true;root.removeView(button);}
    private void poll(){
        if(!running||destroyed)return;
        if(!trusted()||browser.getVisibility()!=View.VISIBLE){
            if(!session.isEmpty())reset();
            main.postDelayed(tick,700);return;
        }
        final int epoch=pollGeneration;
        browser.evaluateJavascript("(function(){var f=document.querySelector('.movie-watch-frame iframe'),m=window.MovieClassroom;if(!f||!m||!Number.isSafeInteger(m.generation))return null;var host='';try{host=new URL(f.src).hostname}catch(e){}return {route:location.hash,revision:m.generation,host:host};})()", value->{
            if(!running||destroyed||epoch!=pollGeneration)return;
            String next="";
            try{JSONObject d=new JSONObject(value);next=d.getString("route")+"|"+d.getLong("revision")+"|"+d.getString("host");}catch(Exception ignored){}
            synchronized(requests){if(!session.equals(next)){requests.clear();session=next;}}
            button.setVisibility(next.isEmpty()?View.GONE:View.VISIBLE);
            if(next.isEmpty()&&info!=null){info.dismiss();info=null;report=null;}
            if(report!=null)report.setText(summary());
        });
        main.postDelayed(tick,700);
    }
    public void observe(WebResourceRequest request){
        String active=session;
        if(active.isEmpty()||!"GET".equalsIgnoreCase(request.getMethod()))return;
        String key=MovieLabPolicy.observation(request.getUrl().toString());
        if(key==null)return;
        synchronized(requests){
            if(!active.equals(session))return;
            if(requests.containsKey(key))requests.put(key,Math.min(9999,requests.get(key)+1));
            else if(requests.size()<30)requests.put(key,1);
        }
    }
    private String summary(){
        StringBuilder b=new StringBuilder("当前嵌入线路请求观察（仅主机和类型，可能包含广告或其他媒体）\n");
        synchronized(requests){
            if(requests.isEmpty())b.append("尚未观察到 HLS / MP4 请求，请正常播放后再查看。\n");
            for(Map.Entry<String,Integer> e:requests.entrySet())b.append(e.getKey()).append(" × ").append(e.getValue()).append('\n');
        }
        return b.append("\n这些请求不证明正片身份、可独立播放性或授权。").toString();
    }
    private void showInfo(){
        if(session.isEmpty()||destroyed)return;
        LinearLayout box=new LinearLayout(activity);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(16),dp(8),dp(16),dp(8));
        report=new TextView(activity);report.setText(summary());box.addView(report);
        Button hls=new Button(activity);hls.setText("公开 HLS 样片原生试播");box.addView(hls);
        Button mp4=new Button(activity);mp4.setText("公开 MP4 样片原生试播");box.addView(mp4);
        EditText input=new EditText(activity);input.setSingleLine(true);input.setHint("获准独立播放的 HTTPS M3U8 / MP4");input.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_URI);box.addView(input);
        Button custom=new Button(activity);custom.setText("原生试播输入地址");box.addView(custom);
        ScrollView scroll=new ScrollView(activity);scroll.addView(box);
        info=new AlertDialog.Builder(activity).setTitle("光影课堂 · 媒体诊断").setView(scroll).setNegativeButton("关闭",null).create();
        info.setOnDismissListener(d->{info=null;report=null;});
        hls.setOnClickListener(v->confirmTrial(SAMPLE_HLS));
        mp4.setOnClickListener(v->confirmTrial(SAMPLE_MP4));
        custom.setOnClickListener(v->{String raw=input.getText().toString().trim();if(MovieLabPolicy.kind(raw)==null){input.setError("仅支持有效 HTTPS .m3u8 / .mp4");return;}confirmTrial(raw);});
        info.show();
    }
    private void confirmTrial(String raw){
        if(MovieLabPolicy.kind(raw)==null)return;
        new AlertDialog.Builder(activity).setTitle("原生播放器验证").setMessage("请先暂停嵌入播放器。仅试播公开样片或你有权独立播放的媒体；不复制网页 Cookie、请求头或绕过服务器限制。")
            .setNegativeButton("取消",null).setPositiveButton("确认试播",(d,w)->{if(info!=null)info.dismiss();if(running&&trusted()&&!session.isEmpty())openTrial(raw);}).show();
    }
    private void openTrial(String raw){
        closeTrial();
        String kind=MovieLabPolicy.kind(raw);if(kind==null)return;
        Dialog dialog=new Dialog(activity);trial=dialog;
        LinearLayout box=new LinearLayout(activity);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(8),dp(8),dp(8),dp(8));
        TextView status=new TextView(activity);status.setText("原生 "+kind+" · 正在加载");box.addView(status);
        PlayerView view=new PlayerView(activity);box.addView(view,new LinearLayout.LayoutParams(-1,0,1));
        Button back=new Button(activity);back.setText("返回原嵌入播放器");box.addView(back);
        dialog.setContentView(box);dialog.setOnDismissListener(d->{if(trial==dialog){trial=null;release();}});
        back.setOnClickListener(v->dialog.dismiss());
        ExoPlayer p=new ExoPlayer.Builder(activity).build();player=p;view.setPlayer(p);
        p.addListener(new Player.Listener(){
            @Override public void onPlaybackStateChanged(int state){if(player!=p)return;
                if(state==Player.STATE_READY)status.setText("原生已就绪，等待实际播放");
                else if(state==Player.STATE_BUFFERING)status.setText("原生缓冲中");
                else if(state==Player.STATE_ENDED)status.setText("原生播放结束");}
            @Override public void onIsPlayingChanged(boolean playing){if(player==p&&playing)status.setText("原生正在播放 · "+kind);}
            @Override public void onPlayerError(PlaybackException error){if(player!=p)return;String reason=error.getErrorCodeName();Throwable c=error.getCause();
                for(int i=0;c!=null&&i<8;i++,c=c.getCause())if(c instanceof androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException){reason+=" / HTTP "+((androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException)c).responseCode;break;}
                status.setText("原生播放失败： "+reason+"；可返回原嵌入播放器。");}
        });
        dialog.show();if(dialog.getWindow()!=null)dialog.getWindow().setLayout(-1,-1);
        p.setMediaItem(new MediaItem.Builder().setUri(raw).setMimeType("HLS".equals(kind)?MimeTypes.APPLICATION_M3U8:MimeTypes.VIDEO_MP4).build());p.prepare();p.play();
        main.postDelayed(()->{if(player==p&&p.getPlaybackState()==Player.STATE_BUFFERING){p.stop();status.setText("原生加载超时（25秒）；可返回原嵌入播放器。");}},25000);
    }
    private void release(){if(player!=null){player.release();player=null;}}
    private void closeTrial(){Dialog d=trial;trial=null;if(d!=null)d.dismiss();release();}
}
