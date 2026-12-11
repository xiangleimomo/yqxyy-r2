package com.yqxyy.english;
import java.net.URI;
import java.util.Locale;
/** Pure policy, independently unit-tested. Redacts paths, queries, tokens. */
public final class MovieLabPolicy {
 private MovieLabPolicy(){}
 private static URI uri(String raw){
  if(raw==null||raw.length()>8192)return null;
  try{URI u=new URI(raw);return "https".equalsIgnoreCase(u.getScheme())&&u.getHost()!=null&&u.getRawUserInfo()==null&&(u.getPort()==-1||u.getPort()==443)?u:null;}catch(Exception e){return null;}
 }
 // Only valid lessons of the same movie can share a live direct-player session.
 public static String directSessionKey(String route){
  if(route==null)return "";
  if(route.matches("/movie/[A-Za-z0-9_.%-]{1,160}/vs-[a-z0-9_-]{1,97}"))return route.substring(0,route.lastIndexOf('/')+1);
  return route;
 }
 // A prepared player belongs only to the exact VidRock route, offer and media URL.
 public static boolean canClaimPrepared(String session,String route,long activeOffer,long requestedOffer,String preparedUrl,String requestedUrl){
  return session!=null&&route!=null&&route.matches("#/movie/[A-Za-z0-9_.%-]{1,160}(?:/vs-[a-z0-9_-]{1,97})?")
   &&session.startsWith(route+"|")&&session.endsWith("|vidrock.net")
   &&activeOffer>0&&activeOffer==requestedOffer&&preparedUrl!=null&&preparedUrl.equals(requestedUrl)&&"HLS".equals(kind(preparedUrl));
 }
 public static String kind(String raw){
  URI u=uri(raw);if(u==null||u.getPath()==null)return null;
  String p=u.getPath().toLowerCase(Locale.ROOT);return p.endsWith(".m3u8")?"HLS":p.endsWith(".mpd")?"DASH":p.endsWith(".mp4")&&!isFragment(p)?"MP4":null;
 }
 private static boolean isFragment(String p){
  String name=p.substring(p.lastIndexOf('/')+1);
  return name.matches("(?:init|initialization)(?:[-_.].*)?\\.mp4")||name.matches("(?:seg(?:ment)?|chunk|fragment)[-_.]?[0-9].*\\.mp4");
 }
 public static String category(String raw){
  URI u=uri(raw);if(u==null||u.getPath()==null)return "OTHER";
  String p=u.getPath().toLowerCase(Locale.ROOT),k=kind(raw);
  if(k!=null)return k;
  if(p.endsWith(".m4s")||p.endsWith(".ts")||p.endsWith(".cmfv")||p.endsWith(".cmfa")||p.endsWith(".mp4")&&isFragment(p))return "SEGMENT_OR_INIT";
  if(p.endsWith(".js")||p.endsWith(".css")||p.matches(".*\\.(?:png|jpe?g|webp|gif|svg|ico|woff2?|ttf)$"))return "STATIC";
  if(p.endsWith(".json")||p.endsWith(".php")||p.contains("/api/")||p.substring(p.lastIndexOf('/')+1).indexOf('.')<0)return "API_OR_EXTENSIONLESS";
  return "OTHER";
 }
 public static String host(String raw){URI u=uri(raw);return u==null?"unknown":u.getHost().toLowerCase(Locale.ROOT);}
 public static String observation(String raw){
  String k=kind(raw);URI u=uri(raw);return k==null||u==null?null:k+" · "+u.getHost().toLowerCase(Locale.ROOT);
 }
}
