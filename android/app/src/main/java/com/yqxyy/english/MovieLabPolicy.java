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
 public static String kind(String raw){
  URI u=uri(raw);if(u==null||u.getPath()==null)return null;
  String p=u.getPath().toLowerCase(Locale.ROOT);return p.endsWith(".m3u8")?"HLS":p.endsWith(".mp4")?"MP4":null;
 }
 public static String observation(String raw){
  String k=kind(raw);URI u=uri(raw);return k==null||u==null?null:k+" · "+u.getHost().toLowerCase(Locale.ROOT);
 }
}
