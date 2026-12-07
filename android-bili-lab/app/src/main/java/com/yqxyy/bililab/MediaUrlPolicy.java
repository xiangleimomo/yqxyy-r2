package com.yqxyy.bililab;
import java.net.URI;
import java.util.*;
/** Select exact HTTPS candidates supplied by the platform for an allowed video.
 * No URL rewriting, proxy, or retry after denial. */
final class MediaUrlPolicy {
 private static URI parse(String raw){try{if(raw==null||raw.isEmpty())return null;URI u=new URI(raw.startsWith("//")?"https:"+raw:raw);if(!"https".equalsIgnoreCase(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null||u.getFragment()!=null)return null;return u;}catch(Exception e){return null;}}
 private static boolean domain(String host){return host.equals("bilivideo.com")||host.endsWith(".bilivideo.com")||host.equals("bilivideo.cn")||host.endsWith(".bilivideo.cn");}
 private static boolean mcdn(String host){return host.endsWith(".mcdn.bilivideo.cn")||host.endsWith(".mcdn.bilivideo.com");}
 private static int rank(URI u){if(u==null)return -1;String host=u.getHost().toLowerCase(Locale.ROOT);if(!domain(host))return -1;int port=u.getPort();if(port==-1||port==443)return mcdn(host)?1:0;if(mcdn(host)&&(port==8082||port==4483))return 2;return -1;}
 static String choose(List<String> all){URI best=null;int score=Integer.MAX_VALUE;for(String raw:all){URI u=parse(raw);int r=rank(u);if(r>=0&&r<score){best=u;score=r;}}return best==null?"":best.toString();}
 // Only the exact HTTPS CDN endpoint observed in a successful official MP4 API
 // response. No wildcard for solseed.cn, no address rewriting, no change to DASH.
 private static boolean observedMp4Host(URI u){return u!=null&&"upos-lcdn-cqgl01.solseed.cn".equalsIgnoreCase(u.getHost())&&(u.getPort()==-1||u.getPort()==443);}
 static String chooseMp4(List<String> all){String regular=choose(all);if(!regular.isEmpty())return regular;for(String raw:all){URI u=parse(raw);if(observedMp4Host(u))return u.toString();}return "";}
 static String describeMp4(String raw){URI u=parse(raw);if(observedMp4Host(u))return u.getHost()+":443 [MP4兼容测试]";return describe(raw);}
 static String describe(String raw){URI u=parse(raw);if(u==null)return "无效或非HTTPS地址";return u.getHost()+":"+(u.getPort()==-1?443:u.getPort())+(rank(u)>=0?" [接受]":" [排除]");}
}
