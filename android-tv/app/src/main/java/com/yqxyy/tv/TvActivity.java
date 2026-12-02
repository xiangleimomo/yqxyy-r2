package com.yqxyy.tv;

import android.app.Activity;
import android.content.Intent;
import android.app.AlertDialog;
import android.text.InputType;
import android.widget.EditText;
import android.widget.Toast;
import org.json.JSONObject;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.GridLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Collections;
import java.util.Comparator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Ten-foot UI: remote D-pad, large cover art, one cover per series. */
public final class TvActivity extends Activity {
  private final ExecutorService io=Executors.newFixedThreadPool(5);
  private final Handler ui=new Handler(Looper.getMainLooper());
  private final ExecutorService catalogIo=Executors.newSingleThreadExecutor();
  private boolean catalogLoading=false,initialCacheRead=false;
  private long lastCatalogCheck=0;
  private final Runnable catalogTick=new Runnable(){public void run(){refresh(false);ui.postDelayed(this,TvDiskCache.REFRESH_MS);}};
  private final LruCache<String,Bitmap> art=new LruCache<String,Bitmap>(40*1024*1024){
    @Override protected int sizeOf(String key,Bitmap value){return value.getByteCount();}
  };
  private List<Catalog.Show> catalogue=new ArrayList<>();
  private LinearLayout shell,nav,body;
  private ScrollView scroll;
  private TextView indicator;
  private String section="all";
  private Catalog.Show activeShow;
  private boolean compact;
  private TvAccount account;
  private boolean accountRefreshing=false;
  private int storyLevel=BrowseRules.ALL_LEVELS;
  private String returnKey="";
  private int returnScrollY;
  private final List<PosterCard> gridCards=new ArrayList<>();
  private final Runnable visiblePosters=this::updateVisiblePosters;
  private static final class PosterCard {
    final Catalog.Show show; final View card; final ImageView image;
    PosterCard(Catalog.Show show,View card,ImageView image){this.show=show;this.card=card;this.image=image;}
  }

  @Override public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    compact=getResources().getConfiguration().screenHeightDp>0 &&
      getResources().getConfiguration().screenHeightDp<510;
    getWindow().setFlags(1024,1024);
    getWindow().setBackgroundDrawable(TvUi.bg(TvUi.BG,0,this));
    try{account=new TvAccount(getApplicationContext());}catch(Exception ignored){}
    createShell();
    refresh(false);
    refreshAccount();
  }

  private void createShell() {
    shell=TvUi.column(this);
    shell.setBackgroundColor(TvUi.BG);
    shell.setPadding(TvUi.dp(this,compact?24:48),TvUi.dp(this,compact?7:20),TvUi.dp(this,compact?24:48),0);
    setContentView(shell);
    LinearLayout masthead=TvUi.row(this);
    TextView title=TvUi.text(this,"一起学英语  TV",compact?24:30,TvUi.WHITE,true);
    masthead.addView(title,new LinearLayout.LayoutParams(0,TvUi.dp(this,compact?43:60),1f));
    indicator=TvUi.text(this,"Little Fox · 动画片 · 英语影视",compact?11:14,TvUi.DIM,false);
    masthead.addView(indicator);
    shell.addView(masthead);
    nav=TvUi.row(this);
    nav.setPadding(0,TvUi.dp(this,compact?3:10),0,TvUi.dp(this,compact?5:12));
    HorizontalScrollView navScroll=new HorizontalScrollView(this);
    navScroll.setHorizontalScrollBarEnabled(false);
    navScroll.setFillViewport(false);
    navScroll.addView(nav);
    shell.addView(navScroll,new LinearLayout.LayoutParams(-1,-2));
    String[][] tabs={{"all","首页"},{"animation","Little Fox"},{"kids","动画片"},
      {"animated","动画大电影"},{"documentary","纪录片"},
      {"favorites","我的收藏"},{"recent","观看记录"},{"account","我的账号"}};
    for(String[] tab:tabs){
      TextView b=TvUi.button(this,tab[1],()->navigate(tab[0]));
      b.setTag(tab[0]);
      if(compact)b.setTextSize(13);
      LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-2,TvUi.dp(this,compact?38:48));
      p.setMargins(0,0,TvUi.dp(this,compact?7:12),0);
      nav.addView(b,p);
    }
    scroll=new ScrollView(this);
    scroll.setFillViewport(true);
    scroll.setVerticalScrollBarEnabled(false);
    shell.addView(scroll,new LinearLayout.LayoutParams(-1,0,1f));
    body=TvUi.column(this);
    body.setPadding(0,TvUi.dp(this,compact?0:6),0,TvUi.dp(this,compact?10:26));
    scroll.addView(body);
    // ViewTreeObserver works on API 21; no API 23 scroll callbacks.
    scroll.getViewTreeObserver().addOnScrollChangedListener(this::scheduleVisiblePosters);
    showMessage("正在加载影片目录…",false);
  }

  private void refresh(){refresh(true);}
  private void refresh(boolean force){
    if(catalogLoading||isFinishing()||isDestroyed())return;
    if(initialCacheRead&&!force&&TvDiskCache.fresh(lastCatalogCheck,System.currentTimeMillis()))return;
    catalogLoading=true;
    final boolean first=!initialCacheRead;initialCacheRead=true;
    if(catalogue.isEmpty())indicator.setText("正在读取本地目录…");
    catalogIo.execute(()->{
      if(first)try{
        List<Catalog.Show> local=Catalog.load(getApplicationContext(),true);
        if(!local.isEmpty())ui.post(()->applyCatalogue(local,"本地目录"));
      }catch(Exception ignored){}
      boolean needsNetwork=force||!TvDiskCache.fresh(getApplicationContext(),"catalog","public-movies")
        ||!TvDiskCache.fresh(getApplicationContext(),"r2","series-list.json")
        ||!TvDiskCache.fresh(getApplicationContext(),"r2","movie-hub-catalog.json");
      if(!needsNetwork){ui.post(()->{catalogLoading=false;lastCatalogCheck=System.currentTimeMillis();});return;}
      try{
        List<Catalog.Show> result=Catalog.load(getApplicationContext(),false);
        ui.post(()->{
          catalogLoading=false;lastCatalogCheck=System.currentTimeMillis();
          if(isFinishing()||isDestroyed())return;
          applyCatalogue(result,"目录已检查");
        });
      }catch(Exception error){
        ui.post(()->{
          catalogLoading=false;lastCatalogCheck=System.currentTimeMillis();
          if(isFinishing()||isDestroyed())return;
          if(catalogue.isEmpty()){indicator.setText("目录加载失败");showMessage("无法读取影片目录\n检查电视网络后重试",true);}
          else indicator.setText(catalogue.size()+" 部作品 · 使用本地目录");
        });
      }
    });
  }
  private String catalogueSignature(List<Catalog.Show> shows){
    StringBuilder b=new StringBuilder();
    for(Catalog.Show show:shows){
      b.append(show.key).append('|').append(show.title).append('|').append(show.poster).append('|')
       .append(show.overview).append('|').append(show.year).append('|').append(show.level).append('|')
       .append(show.declaredCount).append('|');
      // Legacy episodes may be loaded lazily by the detail page; do not compare those mutable lists.
      if(show.legacySeriesId.isEmpty()&&show.legacyFilmId.isEmpty())b.append(show.allEpisodes().toString());
      b.append('\n');
    }
    return b.toString();
  }
  private void applyCatalogue(List<Catalog.Show> result,String label){
    if(isFinishing()||isDestroyed())return;
    boolean changed=!catalogueSignature(catalogue).equals(catalogueSignature(result));
    if(changed)catalogue=result;
    indicator.setText(result.size()+" 部作品 · "+label);
    int films=0,stories=0;
    for(Catalog.Show show:result){if("animated".equals(show.category))films++;if("animation".equals(show.category))stories++;}
    for(int i=0;i<nav.getChildCount();i++){
      TextView tab=(TextView)nav.getChildAt(i);
      if("animated".equals(tab.getTag()))tab.setText("动画大电影 ("+films+")");
      if("animation".equals(tab.getTag()))tab.setText("Little Fox ("+stories+")");
    }
    if(changed&&activeShow==null){
      // Preserve scroll and focused card on background catalogue changes.
      View focus=getCurrentFocus();
      String oldKey="";for(PosterCard card:gridCards)if(card.card==focus){oldKey=card.show.key;break;}
      int oldY=scroll.getScrollY();
      if(!oldKey.isEmpty()){returnKey=oldKey;returnScrollY=oldY;}
      showHome(section);
    }
  }

  private void showMessage(String message,boolean retry){
    body.removeAllViews();
    TextView label=TvUi.text(this,message,21,TvUi.DIM,false);
    label.setGravity(Gravity.CENTER);
    body.addView(label,new LinearLayout.LayoutParams(-1,TvUi.dp(this,200)));
    if(retry){
      TextView button=TvUi.button(this,"重新加载",this::refresh);
      body.addView(button);
      button.requestFocus();
    }
  }

  private void navigate(String selected){
    returnKey="";returnScrollY=0;
    if(!"animation".equals(section)||!"animation".equals(selected))storyLevel=BrowseRules.ALL_LEVELS;
    showHome(selected);
  }

  private void returnHome(){
    final String key=returnKey;final int y=returnScrollY;
    showHome(section);
    body.post(()->{
      if(activeShow!=null)return;
      scroll.scrollTo(0,y);
      for(PosterCard item:gridCards)if(item.show.key.equals(key)){
        item.card.requestFocus();
        break;
      }
      scheduleVisiblePosters();
    });
  }

  private void clearGrid(){
    ui.removeCallbacks(visiblePosters);
    for(PosterCard item:gridCards){
      item.image.setTag(null);item.image.setImageDrawable(null);
    }
    gridCards.clear();
  }

  private void scheduleVisiblePosters(){
    if(gridCards.isEmpty()||isFinishing()||isDestroyed())return;
    ui.removeCallbacks(visiblePosters);ui.postDelayed(visiblePosters,60);
  }

  private void updateVisiblePosters(){
    if(activeShow!=null||isFinishing()||isDestroyed())return;
    android.graphics.Rect bounds=new android.graphics.Rect();
    for(PosterCard item:gridCards){
      if(item.card.hasFocus()||item.card.getGlobalVisibleRect(bounds)){
        loadPoster(item.image,item.show.poster);
      }else if(item.image.getTag()!=null){
        // Keep off-screen images only in the bounded LruCache, not in views.
        item.image.setTag(null);item.image.setImageDrawable(null);
      }
    }
  }

  private int gridColumns(){
    float density=getResources().getDisplayMetrics().density;
    int width=getResources().getDisplayMetrics().widthPixels-shell.getPaddingLeft()-shell.getPaddingRight();
    return BrowseRules.columns((int)(width/density));
  }

  private List<Catalog.Show> showsFor(String category){
    List<Catalog.Show> shows=new ArrayList<>();
    for(Catalog.Show show:catalogue){
      if("favorites".equals(category)?isFavorite(show):
        "recent".equals(category)?!latestRead(show).isEmpty():category.equals(show.category))shows.add(show);
    }
    if("recent".equals(category))Collections.sort(shows,(a,b)->latestRead(b).compareTo(latestRead(a)));
    return shows;
  }

  private void showHome(String selected){
    activeShow=null;
    section=selected;
    clearGrid();
    nav.setVisibility(View.VISIBLE);
    scroll.scrollTo(0,0);
    body.removeAllViews();
    if("account".equals(selected)){showAccount();return;}
    if(("favorites".equals(selected)||"recent".equals(selected))&&
       (account==null||!account.hasAccount())){
      showMessage("登录后可以与网站同步收藏和观看历史",false);
      body.addView(TvUi.button(this,"登录我的账号",this::showLoginDialog));
      return;
    }
    if(catalogue.isEmpty()){
      showMessage("还没有可显示的影片，或正在加载目录…",false);
      return;
    }
    String pageTitle=selected.equals("all")?"首页":selected.equals("favorites")?"我的收藏":
      selected.equals("recent")?"最近观看":Catalog.categoryName(selected);
    TextView heading=TvUi.text(this,pageTitle,compact?21:28,TvUi.WHITE,true);
    heading.setPadding(0,0,0,TvUi.dp(this,compact?4:10));body.addView(heading);
    TextView note=TvUi.text(this,"animation".equals(selected)?"按级别选择故事 · 上下浏览全部海报":
      "遥控器上下浏览 · 左右选择 · 确定打开",compact?12:14,TvUi.DIM,false);
    body.addView(note);TvUi.gap(body,this,compact?8:14);
    int columns=gridColumns();
    if("all".equals(selected)){
      List<Catalog.Show> recent=showsFor("recent");
      if(!recent.isEmpty())appendGrid("继续观看",recent,columns,true,"recent",false);
      for(String cat:new String[]{"animation","kids","animated","documentary"}){
        List<Catalog.Show> shows=showsFor(cat);
        if(!shows.isEmpty())appendGrid(Catalog.categoryName(cat),shows,columns,true,cat,"animation".equals(cat));
      }
    }else if("animation".equals(selected)){
      List<Catalog.Show> stories=showsFor("animation");
      if(stories.isEmpty()){
        showMessage("Little Fox 目录暂时不可用，请重新加载。",false);
        body.addView(TvUi.button(this,"重新读取动画故事目录",this::refresh));return;
      }
      java.util.TreeMap<Integer,List<Catalog.Show>> groups=new java.util.TreeMap<>((a,b)->
        Integer.compare(a==BrowseRules.UNKNOWN_LEVEL?100:a,b==BrowseRules.UNKNOWN_LEVEL?100:b));
      for(Catalog.Show show:stories){
        List<Catalog.Show> group=groups.get(show.level);
        if(group==null){group=new ArrayList<>();groups.put(show.level,group);}
        group.add(show);
      }
      if(storyLevel!=BrowseRules.ALL_LEVELS&&!groups.containsKey(storyLevel))storyLevel=BrowseRules.ALL_LEVELS;
      addLevelFilters(groups,columns);
      for(Map.Entry<Integer,List<Catalog.Show>> entry:groups.entrySet()){
        if(storyLevel!=BrowseRules.ALL_LEVELS&&storyLevel!=entry.getKey())continue;
        appendGrid(BrowseRules.label(entry.getKey()),entry.getValue(),columns,false,null,true);
      }
    }else{
      List<Catalog.Show> shows=showsFor(selected);
      if(shows.isEmpty()){
        showMessage("favorites".equals(selected)?"目前没有收藏作品":
          "recent".equals(selected)?"目前没有观看记录":"这个栏目目前还没有影片",false);return;
      }
      appendGrid("全部作品",shows,columns,false,null,false);
    }
    body.post(this::scheduleVisiblePosters);
  }

  private void addLevelFilters(Map<Integer,List<Catalog.Show>> groups,int columns){
    List<Integer> levels=new ArrayList<>();levels.add(BrowseRules.ALL_LEVELS);levels.addAll(groups.keySet());
    int perRow=Math.max(4,columns);
    for(int i=0;i<levels.size();i+=perRow){
      LinearLayout row=TvUi.row(this);
      for(int j=0;j<perRow;j++){
        if(i+j>=levels.size()){
          row.addView(new View(this),new LinearLayout.LayoutParams(0,1,1f));continue;
        }
        final int level=levels.get(i+j);
        TextView b=TvUi.button(this,BrowseRules.label(level),()->{
          storyLevel=level;returnKey="";returnScrollY=0;showHome("animation");
          body.post(()->{View chosen=body.findViewWithTag("level-filter-"+level);if(chosen!=null)chosen.requestFocus();});
        });
        b.setTag("level-filter-"+level);
        b.setTextSize(compact?12:14);b.setSingleLine(true);
        b.setPadding(0,0,0,0);
        if(level==storyLevel)b.setTextColor(TvUi.ACCENT);
        b.setOnFocusChangeListener((v,focused)->{
          v.setBackground(TvUi.focused(this,focused));
          ((TextView)v).setTextColor(level==storyLevel?TvUi.ACCENT:TvUi.WHITE);
        });
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,TvUi.dp(this,compact?36:44),1f);
        lp.setMargins(TvUi.dp(this,3),0,TvUi.dp(this,3),TvUi.dp(this,6));row.addView(b,lp);
      }
      body.addView(row,new LinearLayout.LayoutParams(-1,-2));
    }
    TvUi.gap(body,this,compact?9:15);
  }

  private void appendGrid(String caption,List<Catalog.Show> shows,int columns,boolean preview,String moreSection,boolean landscape){
    TextView title=TvUi.text(this,caption+"    "+shows.size()+" 部",compact?18:23,TvUi.WHITE,true);
    body.addView(title);TvUi.gap(body,this,compact?6:10);
    int count=preview?Math.min(shows.size(),columns*2):shows.size();
    int gap=TvUi.dp(this,compact?6:9);
    int available=getResources().getDisplayMetrics().widthPixels-shell.getPaddingLeft()-shell.getPaddingRight();
    int cardWidth=Math.max(TvUi.dp(this,80),available/columns-2*gap);
    int posterWidth=Math.max(1,cardWidth-TvUi.dp(this,compact?12:16));
    int imageHeight=landscape?posterWidth*9/16:posterWidth*3/2;
    for(int i=0;i<count;i+=columns){
      LinearLayout row=TvUi.row(this);row.setGravity(Gravity.TOP);
      row.setClipChildren(false);row.setClipToPadding(false);
      for(int col=0;col<columns;col++){
        int index=i+col;
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1f);
        lp.setMargins(gap,0,gap,TvUi.dp(this,compact?8:13));
        if(index<count)row.addView(makeCard(shows.get(index),imageHeight),lp);
        else row.addView(new View(this),lp);
      }
      body.addView(row,new LinearLayout.LayoutParams(-1,-2));
    }
    if(preview&&count<shows.size()){
      TextView more=TvUi.button(this,"查看全部 "+shows.size()+" 部",()->navigate(moreSection));
      body.addView(more,new LinearLayout.LayoutParams(-1,TvUi.dp(this,compact?36:44)));
    }
    TvUi.gap(body,this,compact?12:20);
  }

  private View makeCard(Catalog.Show show,int imageHeight) {
    LinearLayout card=TvUi.column(this);
    card.setPadding(TvUi.dp(this,compact?6:8),TvUi.dp(this,compact?6:8),TvUi.dp(this,compact?6:8),TvUi.dp(this,compact?6:8));
    card.setBackground(TvUi.focused(this,false));
    card.setFocusable(true);card.setClickable(true);
    card.setOnClickListener(v->{
      returnKey=show.key;returnScrollY=scroll.getScrollY();
      if((!show.legacySeriesId.isEmpty()||!show.legacyFilmId.isEmpty())&&show.episodesLoaded&&!TvDiskCache.fresh(show.episodeCheckedAt,System.currentTimeMillis()))show.episodesLoaded=false;
      showDetail(show);
    });
    card.setOnFocusChangeListener((v,focus)->{
      v.setBackground(TvUi.focused(this,focus));
      if(focus){
        indicator.setText(show.title+"   ·   "+show.episodeCount()+" 集");
        loadPoster((ImageView)((LinearLayout)v).getChildAt(0),show.poster);
      }
    });
    ImageView image=new ImageView(this);
    image.setScaleType(ImageView.ScaleType.CENTER_CROP);
    image.setBackground(TvUi.bg(Color.rgb(34,51,75),8,this));
    card.addView(image,new LinearLayout.LayoutParams(-1,imageHeight));
    TextView name=TvUi.text(this,show.title,compact?13:16,TvUi.WHITE,true);
    name.setSingleLine(true);
    name.setEllipsize(android.text.TextUtils.TruncateAt.END);
    name.setPadding(TvUi.dp(this,3),TvUi.dp(this,compact?4:8),TvUi.dp(this,3),0);
    card.addView(name);
    String detail="animation".equals(show.category)?BrowseRules.label(show.level)+" · "+show.episodeCount()+" 集":
      show.mediaType.equals("movie")?"电影":show.episodeCount()+" 集";
    TextView meta=TvUi.text(this,detail,compact?11:12,TvUi.DIM,false);
    meta.setSingleLine(true);
    meta.setPadding(TvUi.dp(this,3),TvUi.dp(this,compact?3:5),0,0);
    card.addView(meta);
    gridCards.add(new PosterCard(show,card,image));
    return card;
  }

  private void showDetail(Catalog.Show show){
    clearGrid();
    activeShow=show;
    if(show.needsLegacyEpisodes()){
      nav.setVisibility(View.GONE);
      body.removeAllViews();
      body.addView(TvUi.button(this,"← 返回影片目录",this::returnHome));
      TvUi.gap(body,this,20);
      body.addView(TvUi.text(this,"正在读取原网站视频资料…",20,TvUi.DIM,false));
      io.execute(()->{
        try {
          LegacyCatalog.loadEpisodes(show);
          LegacyCatalog.attachWebPlayers(show);
          ui.post(()->{if(!isFinishing()&&!isDestroyed()&&activeShow==show)showDetail(show);});
        }catch(Exception error){
          ui.post(()->{
            if(isFinishing()||isDestroyed()||activeShow!=show)return;
            if(!show.legacyFilmId.isEmpty()){
              show.episodesLoaded=true; // retain available TMDB URL
              showDetail(show);
            }else{
              body.removeAllViews();
              body.addView(TvUi.button(this,"← 返回影片目录",this::returnHome));
              body.addView(TvUi.text(this,"动画故事分集读取失败，请检查网络后重试。\\n"+error.getMessage(),18,TvUi.DIM,false));
              body.addView(TvUi.button(this,"重新读取",()->showDetail(show)));
            }
          });
        }
      });
      return;
    }
    nav.setVisibility(View.GONE);
    scroll.scrollTo(0,0);
    body.removeAllViews();
    TextView back=TvUi.button(this,"← 返回影片目录",this::returnHome);
    body.addView(back,new LinearLayout.LayoutParams(TvUi.dp(this,220),TvUi.dp(this,49)));
    TvUi.gap(body,this,compact?10:22);
    LinearLayout hero=TvUi.row(this);
    ImageView cover=new ImageView(this);
    cover.setScaleType(ImageView.ScaleType.CENTER_CROP);
    cover.setBackground(TvUi.bg(TvUi.CARD,10,this));
    hero.addView(cover,new LinearLayout.LayoutParams(TvUi.dp(this,compact?114:160),TvUi.dp(this,compact?150:214)));
    loadPoster(cover,show.poster);
    LinearLayout data=TvUi.column(this);
    data.setPadding(TvUi.dp(this,compact?15:27),0,0,0);
    data.addView(TvUi.text(this,show.title,compact?23:30,TvUi.WHITE,true));
    TvUi.gap(data,this,compact?6:12);
    String subline=show.mediaType.equals("movie")?"电影 · 单片播放":
      show.seasons.size()+" 季 · "+show.episodeCount()+" 集";
    data.addView(TvUi.text(this,Catalog.categoryName(show.category)+"  ·  "+
      (show.year>0?show.year+"  ·  ":"")+subline,compact?13:17,TvUi.ACCENT,false));
    TvUi.gap(data,this,12);
    String summary=show.overview.trim().isEmpty()?(show.mediaType.equals("movie")?
      "电影为单片播放，不按电视剧的季数、集数编码。":"选择下面的季度和集数，按确定键开始播放。"):show.overview;
    TextView overview=TvUi.text(this,summary,compact?13:16,TvUi.DIM,false);
    overview.setMaxLines(4);data.addView(overview);
    hero.addView(data,new LinearLayout.LayoutParams(0,-2,1f));
    body.addView(hero);
    TvUi.gap(body,this,compact?14:27);
    LinearLayout actions=TvUi.row(this);
    TextView favorite=TvUi.button(this,isFavorite(show)?"★ 已收藏":"☆ 加入收藏",()->toggleFavorite(show));
    actions.addView(favorite);
    body.addView(actions);
    int lastSeason=show.seasons.isEmpty()?1:show.seasons.firstKey(),lastIndex=-1;
    String latest="";int lastSeconds=0;
    if(account!=null)for(Map.Entry<Integer,List<Catalog.Episode>> entry:show.seasons.entrySet()){
      for(int i=0;i<entry.getValue().size();i++){
        Catalog.Episode ep=entry.getValue().get(i);
        TvAccount.Personal state=account.state(historyKey(show,ep));
        if(state==null||state.lastReadAt==null||state.lastReadAt.compareTo(latest)<=0)continue;
        JSONObject pos=state.position();if(pos.optInt("episodeId",ep.number)!=ep.number||pos.optInt("seasonNumber",ep.season)!=ep.season)continue;
        latest=state.lastReadAt;lastSeason=entry.getKey();lastIndex=i;lastSeconds=pos.optInt("seconds",0);
      }
    }
    if(lastIndex>=0){
      final int resumeSeason=lastSeason,resumeIndex=lastIndex;
      int number=show.seasons.get(lastSeason).get(lastIndex).number;
      String label="继续观看 · "+(show.mediaType.equals("movie")?"":"第 "+lastSeason+" 季 第 "+number+" 集 · ")+(lastSeconds/60)+":"+String.format(java.util.Locale.ROOT,"%02d",lastSeconds%60);
      body.addView(TvUi.button(this,label,()->startPlayer(show,resumeSeason,resumeIndex)));
    }
    TvUi.gap(body,this,compact?12:17);
    if(show.mediaType.equals("movie")){
      List<Catalog.Episode> episodes=show.seasons.firstEntry().getValue();
      if(!episodes.isEmpty()){
        TextView play=TvUi.button(this,"▶ 播放电影",()->startPlayer(show,show.seasons.firstKey(),0));
        body.addView(play,new LinearLayout.LayoutParams(TvUi.dp(this,230),TvUi.dp(this,57)));
        play.requestFocus();
      }
      return;
    }
    TextView sectionTitle=TvUi.text(this,"选择季数",23,TvUi.WHITE,true);body.addView(sectionTitle);
    TvUi.gap(body,this,13);
    HorizontalScrollView seasonScroller=new HorizontalScrollView(this);
    seasonScroller.setHorizontalScrollBarEnabled(false);
    LinearLayout seasons=TvUi.row(this);seasonScroller.addView(seasons);
    body.addView(seasonScroller);
    TvUi.gap(body,this,20);
    LinearLayout episodesHost=TvUi.column(this);body.addView(episodesHost);
    for(Map.Entry<Integer,List<Catalog.Episode>> entry:show.seasons.entrySet()){
      int s=entry.getKey();
      TextView b=TvUi.button(this,"第 "+s+" 季",()->showSeason(show,s,episodesHost));
      LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-2,TvUi.dp(this,50));
      lp.setMargins(0,0,TvUi.dp(this,10),0);
      seasons.addView(b,lp);
    }
    if(!show.seasons.isEmpty())showSeason(show,lastSeason,episodesHost);
  }

  private void showSeason(Catalog.Show show,int season,LinearLayout target) {
    target.removeAllViews();
    List<Catalog.Episode> eps=show.seasons.get(season);
    if(eps==null)return;
    TextView heading=TvUi.text(this,"第 "+season+" 季  ·  "+eps.size()+" 集",20,TvUi.WHITE,true);
    target.addView(heading);TvUi.gap(target,this,14);
    GridLayout grid=new GridLayout(this);
    grid.setColumnCount(compact?4:6);
    target.addView(grid);
    for(int i=0;i<eps.size();i++){
      int index=i;Catalog.Episode e=eps.get(i);
      TextView b=TvUi.button(this,"第 "+e.number+" 集",()->startPlayer(show,season,index));
      b.setTextSize(15);
      GridLayout.LayoutParams lp=new GridLayout.LayoutParams(
        GridLayout.spec(i/(compact?4:6)),GridLayout.spec(i%(compact?4:6)));
      lp.width=TvUi.dp(this,compact?122:152);lp.height=TvUi.dp(this,compact?44:53);
      lp.setMargins(0,0,TvUi.dp(this,13),TvUi.dp(this,13));
      grid.addView(b,lp);
    }
    scroll.post(()->{
      if(target.getParent()!=null)target.requestRectangleOnScreen(
        new android.graphics.Rect(0,0,target.getWidth(),TvUi.dp(this,190)),true);
    });
  }

  private void startPlayer(Catalog.Show show,int season,int index){
    List<Catalog.Episode> episodes=show.seasons.get(season);
    if(episodes==null||index<0||index>=episodes.size())return;
    Catalog.Episode episode=episodes.get(index);
    Intent intent=new Intent(this,PlayerActivity.class);
    intent.putExtra("seriesTitle",show.title);
    intent.putExtra("subtitleTitle",show.originalTitle==null||show.originalTitle.trim().isEmpty()?show.title:show.originalTitle);
    intent.putExtra("seriesYear",show.year);
    try{
      java.io.File file=java.io.File.createTempFile("tv-playlist-",".json",getCacheDir());
      try(java.io.FileOutputStream out=new java.io.FileOutputStream(file)){out.write(show.allEpisodes().toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));}
      intent.putExtra("playlistFile",file.getName());
    }catch(Exception error){Toast.makeText(this,"剧集目录准备失败",Toast.LENGTH_SHORT).show();return;}
    intent.putExtra("index",show.globalIndex(season,index));
    if("tv".equals(show.mediaType)&&show.legacySeriesId.isEmpty())intent.putExtra("seriesKey",favoriteKey(show));
    intent.putExtra("isMovie",show.mediaType.equals("movie"));
    if(!show.legacySeriesId.isEmpty())intent.putExtra("legacySeriesId",show.legacySeriesId);
    TvAccount.Personal state=account==null?null:account.state(historyKey(show,episode));
    if(state!=null){
      JSONObject position=state.position();
      int positionEpisode=position.optInt("episodeId",episode.number);
      if(positionEpisode==episode.number&&!position.optBoolean("completed",false))intent.putExtra("resumeSeconds",position.optInt("seconds",0));
    }
    startActivity(intent);
  }

  private String favoriteKey(Catalog.Show show){
    if(!show.legacySeriesId.isEmpty())return "anim-"+show.legacySeriesId;
    if(!show.legacyFilmId.isEmpty())return "film-"+show.legacyFilmId;
    if("tv".equals(show.mediaType))
      return "film-series-library-tv-"+show.tmdbId+"-"+show.category;
    if(!show.seasons.isEmpty()&&!show.seasons.firstEntry().getValue().isEmpty())
      return "film-"+show.seasons.firstEntry().getValue().get(0).id;
    return "";
  }
  private String historyKey(Catalog.Show show,Catalog.Episode episode){
    if(!show.legacySeriesId.isEmpty())return "anim-"+show.legacySeriesId;
    if(!show.legacyFilmId.isEmpty())return "film-"+show.legacyFilmId;
    return "film-"+episode.id;
  }
  private boolean isFavorite(Catalog.Show show){
    if(account==null)return false;
    String key=favoriteKey(show);
    TvAccount.Personal row=account.state(key);
    return row!=null&&row.favorite;
  }
  private String latestRead(Catalog.Show show){
    if(account==null)return "";
    String latest="";
    String key=favoriteKey(show);
    for(Map.Entry<String,TvAccount.Personal> entry:account.states().entrySet()){
      String k=entry.getKey();
      boolean match=k.equals(key);
      if(!match&&show.mediaType.equals("tv")&&show.tmdbId>0&&show.legacySeriesId.isEmpty()){
        String prefix="film-tmdb-tv-"+show.tmdbId;
        match=k.equals(prefix)||k.startsWith(prefix+"-");
      }
      if(!match&&!show.seasons.isEmpty()){
        for(List<Catalog.Episode> items:show.seasons.values()){
          for(Catalog.Episode ep:items)if(k.equals(historyKey(show,ep))){match=true;break;}
          if(match)break;
        }
      }
      if(match){
        String time=entry.getValue().lastReadAt;
        if(time!=null&&time.compareTo(latest)>0)latest=time;
      }
    }
    return latest;
  }
  private void toggleFavorite(Catalog.Show show){
    if(account==null||!account.hasAccount()){showLoginDialog();return;}
    String key=favoriteKey(show);
    if(key.isEmpty()){Toast.makeText(this,"作品编号缺失",Toast.LENGTH_SHORT).show();return;}
    boolean selected=!isFavorite(show);
    io.execute(()->{
      try{
        account.setFavorite(key,selected);
        ui.post(()->{if(!isFinishing()&&!isDestroyed()){
          Toast.makeText(this,selected?"已同步收藏到网站":"已取消收藏",Toast.LENGTH_SHORT).show();
          if(activeShow==show)showDetail(show);else if("favorites".equals(section))showHome(section);
        }});
      }catch(Exception ex){
        ui.post(()->Toast.makeText(this,"收藏同步失败："+ex.getMessage(),Toast.LENGTH_LONG).show());
      }
    });
  }
  private void refreshAccount(){
    if(account==null||!account.hasAccount()||accountRefreshing)return;
    accountRefreshing=true;
    io.execute(()->{
      String issue=null;
      try{account.restore();account.loadPersonal();}
      catch(Exception ex){issue=ex.getMessage();}
      final String message=issue;
      ui.post(()->{
        accountRefreshing=false;
        if(isFinishing()||isDestroyed())return;
        if(message!=null&&("account".equals(section)||"favorites".equals(section)||"recent".equals(section)))
          Toast.makeText(this,"账户同步："+message,Toast.LENGTH_LONG).show();
        if(activeShow==null&&("account".equals(section)||"favorites".equals(section)||"recent".equals(section)))
          showHome(section);
      });
    });
  }
  private void showAccount(){
    body.removeAllViews();
    TextView title=TvUi.text(this,"我的账号",compact?22:28,TvUi.WHITE,true);
    body.addView(title);TvUi.gap(body,this,18);
    String status=account==null?"账号功能未初始化":
      account.hasAccount()?"当前账号："+account.displayName():"未登录 · 可继续以访客身份观看";
    body.addView(TvUi.text(this,status,18,TvUi.DIM,false));
    TvUi.gap(body,this,14);
    body.addView(TvUi.button(this,"手动刷新目录",()->refresh(true)));
    body.addView(TvUi.button(this,"清理目录和海报缓存",()->new AlertDialog.Builder(this)
      .setTitle("清理本地缓存？").setMessage("不删除账号、收藏或观看记录。目录和封面会重新下载。")
      .setNegativeButton("取消",null).setPositiveButton("清理",(d,w)->{
        if(catalogLoading){Toast.makeText(this,"目录正在检查，请稍后再试",Toast.LENGTH_SHORT).show();return;}
        catalogIo.execute(()->{TvDiskCache.clear(getApplicationContext());ui.post(()->{
          if(isFinishing()||isDestroyed())return;art.evictAll();lastCatalogCheck=0;refresh(true);
          Toast.makeText(this,"本地缓存已清理",Toast.LENGTH_SHORT).show();
        });});
      }).show()));
    TvUi.gap(body,this,20);
    if(account!=null&&account.hasAccount()){
      int fav=0,recent=0;
      for(TvAccount.Personal row:account.states().values()){
        if(row.favorite)fav++;
        if(!row.lastReadAt.isEmpty())recent++;
      }
      body.addView(TvUi.text(this,"已同步收藏记录："+fav+" 项 · 观看记录："+recent+" 项",16,TvUi.ACCENT,false));
      TvUi.gap(body,this,18);
      body.addView(TvUi.button(this,"刷新云端收藏与记录",()->{refreshAccount();Toast.makeText(this,"正在同步",Toast.LENGTH_SHORT).show();}));
      TvUi.gap(body,this,14);
      body.addView(TvUi.button(this,"退出当前账号",()->new AlertDialog.Builder(this)
        .setTitle("退出 TV 账号？")
        .setMessage("本设备退出登录后，网站云端记录不会删除。")
        .setNegativeButton("取消",null)
        .setPositiveButton("退出", (dialog,which)->io.execute(()->{
          account.signOut();
          ui.post(()->{if(!isFinishing()&&!isDestroyed())showHome("account");});
        })).show()));
    }else{
      body.addView(TvUi.button(this,"邮箱密码登录",this::showLoginDialog));
      TvUi.gap(body,this,14);
      body.addView(TvUi.text(this,"使用网页版或手机版已有账号，收藏与观看进度按同一账号同步。",16,TvUi.DIM,false));
    }
  }
  private void showLoginDialog(){
    if(account==null){Toast.makeText(this,"账号配置未就绪",Toast.LENGTH_SHORT).show();return;}
    LinearLayout form=TvUi.column(this);
    form.setPadding(TvUi.dp(this,25),TvUi.dp(this,10),TvUi.dp(this,25),TvUi.dp(this,8));
    EditText email=new EditText(this);
    email.setHint("邮箱");
    email.setSingleLine(true);
    email.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
    form.addView(email,new LinearLayout.LayoutParams(-1,TvUi.dp(this,55)));
    EditText pass=new EditText(this);
    pass.setHint("密码");
    pass.setSingleLine(true);
    pass.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
    form.addView(pass,new LinearLayout.LayoutParams(-1,TvUi.dp(this,55)));
    new AlertDialog.Builder(this).setTitle("登录一起学英语")
      .setMessage("使用你在网站上注册的邮箱和密码")
      .setView(form)
      .setNegativeButton("取消",null)
      .setPositiveButton("登录",(dialog,which)->{
        String e=email.getText().toString().trim(),p=pass.getText().toString();
        if(e.isEmpty()||p.isEmpty()){
          Toast.makeText(this,"请输入完整邮箱和密码",Toast.LENGTH_LONG).show();return;
        }
        Toast.makeText(this,"正在登录…",Toast.LENGTH_SHORT).show();
        io.execute(()->{
          try{
            account.signIn(e,p);
            account.loadPersonal();
            ui.post(()->{
              if(isFinishing()||isDestroyed())return;
              Toast.makeText(this,"已登录，与网站同步成功",Toast.LENGTH_LONG).show();
              if(activeShow!=null)showDetail(activeShow);else showHome("account");
            });
          }catch(Exception error){
            ui.post(()->Toast.makeText(this,"登录失败："+error.getMessage(),Toast.LENGTH_LONG).show());
          }
        });
      }).show();
  }

  private void loadPoster(ImageView view,String raw){
    if(raw==null||raw.trim().isEmpty())return;
    String u=raw.trim();
    if(u.startsWith("//"))u="https:"+u;
    if(u.startsWith("/"))u="https://image.tmdb.org/t/p/w342"+u;
    if(!u.startsWith("https://"))return;
    final String url=u;
    if(url.equals(view.getTag()))return;
    view.setTag(url);
    Bitmap cached=art.get(url);
    if(cached!=null){view.setImageBitmap(cached);return;}
    io.execute(()->{
      HttpURLConnection conn=null;
      try{
        Bitmap bitmap=TvDiskCache.poster(getApplicationContext(),url);
        if(bitmap==null){
          // Existing offline JPEGs in the legacy APK remain usable.
          try(java.io.InputStream in=getAssets().open("legacy-posters/"+TvDiskCache.hash(url)+".jpg")){
            bitmap=BitmapFactory.decodeStream(in);
          }catch(java.io.IOException unavailable){}
        }
        if(bitmap==null){
          String fetch=url;
          if(url.startsWith("https://image.tmdb.org/"))fetch=url.replaceFirst("/t/p/[^/]+/","/t/p/w342/");
          conn=(HttpURLConnection)new URL(fetch).openConnection();
          conn.setConnectTimeout(8000);conn.setReadTimeout(8000);
          conn.setRequestProperty("User-Agent","YQXYY-TV/1.0");
          if(conn.getResponseCode()!=200)throw new java.io.IOException("Poster HTTP "+conn.getResponseCode());
          java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
          try(java.io.InputStream in=conn.getInputStream()){
            byte[] buf=new byte[8192];int n;
            while((n=in.read(buf))!=-1){if(bytes.size()+n>4*1024*1024)throw new java.io.IOException("Poster too large");bytes.write(buf,0,n);}
          }
          byte[] data=bytes.toByteArray();
          BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;
          BitmapFactory.decodeByteArray(data,0,data.length,opts);
          if(opts.outWidth<=0||opts.outHeight<=0)throw new java.io.IOException("Unsupported image");
          opts.inSampleSize=1;while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>640)opts.inSampleSize*=2;
          opts.inJustDecodeBounds=false;opts.inPreferredConfig=Bitmap.Config.RGB_565;
          bitmap=BitmapFactory.decodeByteArray(data,0,data.length,opts);
          if(bitmap!=null)TvDiskCache.poster(getApplicationContext(),url,bitmap);
        }
        if(bitmap==null)throw new java.io.IOException("Unsupported image format");
        art.put(url,bitmap);final Bitmap result=bitmap;
        ui.post(()->{if(url.equals(view.getTag()))view.setImageBitmap(result);});
      }catch(Exception|OutOfMemoryError e){
        ui.post(()->{if(url.equals(view.getTag()))view.setTag(null);});
      }finally{if(conn!=null)conn.disconnect();}
    });
  }

  @Override public void onBackPressed(){
    if(activeShow!=null)returnHome(); else if(!"all".equals(section))navigate("all"); else super.onBackPressed();
  }
  @Override public boolean onKeyDown(int keyCode,KeyEvent event) {
    if(keyCode==KeyEvent.KEYCODE_BACK&&(activeShow!=null||!"all".equals(section))){onBackPressed();return true;}
    return super.onKeyDown(keyCode,event);
  }
  @Override protected void onResume(){
    super.onResume();
    refresh(false);
    ui.removeCallbacks(catalogTick);ui.postDelayed(catalogTick,TvDiskCache.REFRESH_MS);
    if(account!=null&&account.hasAccount())refreshAccount();
  }
  @Override protected void onPause(){ui.removeCallbacks(catalogTick);super.onPause();}
  @Override protected void onDestroy(){
    clearGrid();ui.removeCallbacksAndMessages(null);catalogIo.shutdownNow();io.shutdownNow();super.onDestroy();
  }
}
