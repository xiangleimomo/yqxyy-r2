package com.yqxyy.tv;

import java.net.URI;
import java.util.Locale;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Local privacy/ad filter shared by the two TV APKs. Never rewrites media
 * manifests, decrypts video or bypasses provider access checks. */
final class TvAdFilter {
  private static final Set<String> AD_HOSTS=new HashSet<>(Arrays.asList(
    "doubleclick.net","googlesyndication.com","googleadservices.com","adservice.google.com",
    "adnxs.com","popads.net","popcash.net","propellerads.com","onclickads.net","exoclick.com",
    "exosrv.com","adsterra.com","hilltopads.net","realsrv.com","trafficjunky.net","adscore.com",
    "clickadu.com","popmyads.com","a-ads.com","ad-maven.com",
    "adform.net","adsrvr.org","rubiconproject.com","pubmatic.com","openx.net","criteo.com",
    "criteo.net","taboola.com","outbrain.com","bidswitch.net","smartadserver.com",
    "yieldmo.com","advertising.com","adroll.com","lijit.com","sharethrough.com",
    "spotxchange.com","spotx.tv","casalemedia.com","indexexchange.com","33across.com",
    "sonobi.com","triplelift.com","undertone.com","revcontent.com","mgid.com",
    "adkernel.com","adnami.io","adnium.com","juicyads.com","ero-advertising.com",
    "trafficstars.com","trafficfactory.biz","adcash.com","adcash.net","adxpansion.com",
    "adnium.com","adoperator.com","adpushup.com","adroll.com","adriver.ru",
    "adspirit.de","adcolony.com","applovin.com","unityads.unity3d.com",
    "admarvel.com","inmobi.com","smaato.net","mopub.com","chartboost.com",
    "adk2.co","adnxs-simple.com","onclkds.com","onclickalgo.com","onclickgenius.com",
    "popunder.net","popunder.ru","popunder.com","popwin.net","adf.ly",
    "adclickmedia.com","clickaine.com","bidvertiser.com","adtrue.com",
    "adexchange.com","adserver.com","adzerk.net","adlegend.com","adblade.com"
  ));
  private static final Set<String> AD_SCRIPT_NAMES=new HashSet<>(Arrays.asList(
    "ads.js","adserver.js","adscript.js","ad-script.js","adnetwork.js","ad-network.js",
    "popunder.js","popunder.min.js","popups.js","popups.min.js","popads.js",
    "advertising.js","advertisements.js","adsbygoogle.js","gpt.js","prebid.js",
    "prebid.min.js","adblock-popup.js"
  ));
  private TvAdFilter(){}
  private static URI parse(String raw){try{return new URI(raw);}catch(Exception e){return null;}}
  static String host(String raw){
    URI u=parse(raw);if(u==null||u.getHost()==null)return "";
    String h=u.getHost().toLowerCase(Locale.ROOT);
    while(h.endsWith("."))h=h.substring(0,h.length()-1);
    return h;
  }
  static boolean blockedHost(String host){
    if(host==null)return false;
    String h=host.toLowerCase(Locale.ROOT);
    while(h.endsWith("."))h=h.substring(0,h.length()-1);
    if(h.isEmpty())return false;
    for(String d:AD_HOSTS)if(h.equals(d)||h.endsWith("."+d))return true;
    return false;
  }
  private static boolean knownAdScript(URI u){
    String path=u.getPath();if(path==null)return false;
    String p=path.toLowerCase(Locale.ROOT);
    return AD_SCRIPT_NAMES.contains(p.substring(p.lastIndexOf('/')+1));
  }
  private static boolean adNavigationPath(URI u){
    String p=u.getPath();if(p==null)return false;
    p=p.toLowerCase(Locale.ROOT);
    return p.matches(".*/(popunder|adclick|clickunder|ad-redirect|advertisement)(/.*|[.]html?)?");
  }
  static boolean blockedResource(String raw){
    URI u=parse(raw);if(u==null)return false;
    String scheme=u.getScheme();
    if(!"http".equalsIgnoreCase(scheme)&&!"https".equalsIgnoreCase(scheme))return false;
    return blockedHost(host(raw))||knownAdScript(u)||adNavigationPath(u);
  }
  // Old WebView's String callback also receives iframe navigations.
  // Do not apply the top-level same-host policy to an unidentified frame.
  // onPageStarted still enforces the main-frame boundary.
  static boolean allowedUnknownFrame(String raw){
    if(raw==null)return false;
    if("about:blank".equals(raw)||raw.startsWith("blob:https://"))return true;
    return validEntry(raw);
  }
  static boolean blockedResource(String raw,boolean compatibility){
    return compatibility?blockedHost(host(raw)):blockedResource(raw);
  }
  private static String site(String h){return h.startsWith("www.")?h.substring(4):h;}
  static boolean validEntry(String raw){
    URI u=parse(raw);
    return u!=null&&"https".equalsIgnoreCase(u.getScheme())&&!host(raw).isEmpty()
      &&u.getUserInfo()==null&&(u.getPort()==-1||u.getPort()==443)&&!blockedResource(raw);
  }
  /** A selected third-party player may legitimately redirect its main frame
   * to a separate HTTPS player/CDN host. Permit HTTPS destinations, but never
   * known ad networks, deceptive URL credentials, nonstandard ports or ad paths.
   * New windows remain disabled; this is a same-WebView navigation only. */
  static boolean allowedTopLevel(String entry,String target){
    if(!validEntry(entry)||!validEntry(target))return false;
    URI u=parse(target);
    return u!=null&&!blockedHost(host(target))&&!adNavigationPath(u);
  }
  static String cosmeticScript(){
    // Conservative exact selectors; avoid generic overlays, video elements,
    // player controls and anti-adblock/access gates.
    return "(function(){try{if(document.getElementById('yqxyy-ad-style'))return;"
      +"var s=document.createElement('style');s.id='yqxyy-ad-style';"
      +"s.textContent='ins.adsbygoogle,[data-ad-client],[data-ad-slot],"
      +"[id^=google_ads_iframe_],.ad-banner,.ads-banner,.ad-container,.ad-slot,"
      +".advertisement,.ad-popup,.popunder,.popunder-overlay,.clickunder,"
      +"iframe[src*=\"doubleclick.net/\"],iframe[src*=\"googlesyndication.com/\"],"
      +"iframe[src*=\"adsterra.com/\"],iframe[src*=\"popads.net/\"]{display:none!important;visibility:hidden!important;pointer-events:none!important;}';"
      +"(document.head||document.documentElement).appendChild(s);}catch(e){}})();";
  }
}
