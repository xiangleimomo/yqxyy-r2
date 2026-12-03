package com.yqxyy.tv;
public final class TvAdFilterTest {
  static void check(boolean result,String label){if(!result)throw new AssertionError(label);}
  public static void main(String[] args){
    String entry="https://player.example.org/watch/123";
    check(TvAdFilter.allowedTopLevel(entry,"https://player.example.org/watch/124"),"same host");
    check(TvAdFilter.allowedTopLevel(entry,"https://www.player.example.org/watch/124"),"www alias");
    check(TvAdFilter.allowedTopLevel(entry,"https://player-cdn.example.net/embed/123"),"legitimate cross-host player redirect");
    check(!TvAdFilter.allowedTopLevel(entry,"https://popads.net/redirect"),"known ad redirect");
    check(TvAdFilter.allowedTopLevel(entry,"https://player.example.org.evil.test/watch"),"valid external HTTPS provider");
    check(!TvAdFilter.allowedTopLevel(entry,"https://player.example.org/popunder/index.html"),"same host popup");
    check(!TvAdFilter.allowedTopLevel(entry,"intent://anything"),"external scheme");
    check(!TvAdFilter.allowedTopLevel(entry,"http://player.example.org/watch"),"insecure");
    check(!TvAdFilter.allowedTopLevel(entry,"https://user@player.example.org/watch"),"userinfo");
    check(TvAdFilter.blockedResource("https://sub.doubleclick.net/creative"),"ad iframe");
    check(TvAdFilter.blockedResource("https://ADS.GOOGLESYNDICATION.COM./page"),"case and trailing dot");
    check(TvAdFilter.blockedResource("https://player.example.org/js/popunder.js?v=5"),"same-origin popunder JS");
    check(!TvAdFilter.blockedResource("https://cdn.example.org/hls/master.m3u8?ads=0"),"playlist");
    check(!TvAdFilter.blockedResource("https://cdn.example.org/ads/segment001.ts"),"do not rewrite video segments");
    check(!TvAdFilter.blockedResource("https://cdn.example.org/captions/en.vtt"),"subtitles");
    check(!TvAdFilter.blockedResource("https://cdn.example.org/js/player.js"),"player script");
    check(!TvAdFilter.blockedResource("https://doubleclick.net.example.org/movie.m3u8"),"no suffix false positive");
    check(!TvAdFilter.validEntry("https://adsterra.com/"),"blocked initial page");
    check(TvAdFilter.allowedUnknownFrame("https://cdn.example.net/embed/42"),"legacy cross-origin iframe");
    check(!TvAdFilter.allowedUnknownFrame("https://popads.net/x"),"legacy ad navigation");
    check(!TvAdFilter.allowedUnknownFrame("intent://anything"),"legacy external scheme");
    check(TvAdFilter.allowedUnknownFrame("about:blank"),"legacy blank iframe");
    check(TvAdFilter.blockedResource("https://popads.net/x",true),"compatibility retains domain blacklist");
    check(!TvAdFilter.blockedResource("https://player.example.org/js/ads.js",true),"compatibility avoids filename false positive");
    check(TvAdFilter.allowedTopLevel(entry,"https://cdn.example.net/embed/42"),"main frame may follow legitimate HTTPS redirect");
    System.out.println("TV ad filter: popups, navigation, ads and media preservation OK");
  }
}
