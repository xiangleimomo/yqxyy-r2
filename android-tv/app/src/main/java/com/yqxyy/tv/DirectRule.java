package com.yqxyy.tv;
import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

/** Public rule and third-party sources. Built-in providers remain available if the admin table is empty. */
final class DirectRule {
  final boolean enabled;
  final String movie,tv;
  final JSONArray providers;
  DirectRule(boolean enabled,String movie,String tv,JSONArray providers){this.enabled=enabled;this.movie=movie;this.tv=tv;this.providers=providers;}
  static DirectRule load(Context context){
    String movie="",tv="";boolean enabled=false;JSONArray configured=new JSONArray();
    try{
      JSONObject config;
      try(InputStream in=context.getAssets().open("tv-config.json")){config=new JSONObject(read(in));}
      String host=config.getString("url"),key=config.getString("key");
      if(!host.matches("https://[a-z0-9-]+[.]supabase[.]co"))throw new IOException("Invalid API host");
      JSONArray rows=get(host,key,"movie_direct_rule?select=enabled,movie_url,tv_url&id=eq.1");
      JSONObject r=rows.optJSONObject(0);
      enabled=r!=null&&r.optBoolean("enabled",false);
      movie=r==null?"":r.optString("movie_url");
      tv=r==null?"":r.optString("tv_url");
      try{configured=get(host,key,"movie_source_providers?select=name,movie_url,tv_url&enabled=eq.true&order=sort_order.asc");}
      catch(Exception e){android.util.Log.w("YQXYY-TV","Managed providers unavailable; using built-ins",e);}
    }catch(Exception e){android.util.Log.w("YQXYY-TV","Live rule unavailable; using built-in web providers",e);}
    return new DirectRule(enabled,movie,tv,mergeProviders(configured));
  }
  String url(String type,int id,int s,int e){return MediaUrls.automatic(type,id,s,e,movie,tv,enabled);}
  private static JSONArray mergeProviders(JSONArray configured){
    JSONArray out=builtInProviders();Set<String> seen=new HashSet<>();
    for(int i=0;i<out.length();i++){JSONObject p=out.optJSONObject(i);if(p!=null)seen.add(p.optString("name")+"|"+p.optString("movie_url"));}
    if(configured!=null)for(int i=0;i<configured.length();i++){
      JSONObject p=configured.optJSONObject(i);if(p==null)continue;
      String key=p.optString("name")+"|"+p.optString("movie_url");
      if(!seen.add(key))continue;
      out.put(p);
    }
    return out;
  }
  private static JSONArray builtInProviders(){
    JSONArray a=new JSONArray();
    add(a,"111Movies","https://111movies.net/movie/{tmdbId}","https://111movies.net/tv/{tmdbId}/{seasonNumber}/{episodeNumber}");
    add(a,"VidFast","https://vidfast.vc/movie/{tmdbId}?autoPlay=false&sub=en","https://vidfast.vc/tv/{tmdbId}/{seasonNumber}/{episodeNumber}?autoPlay=false&sub=en");
    add(a,"VidLink","https://vidlink.pro/movie/{tmdbId}","https://vidlink.pro/tv/{tmdbId}/{seasonNumber}/{episodeNumber}");
    add(a,"VidSrc","https://vidsrc.sh/embed/movie/{tmdbId}","https://vidsrc.sh/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}");
    add(a,"VidCore","https://vidcore.org/embed/movie/{tmdbId}","https://vidcore.org/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}");
    add(a,"VidRock","https://vidrock.net/movie/{tmdbId}","https://vidrock.net/tv/{tmdbId}/{seasonNumber}/{episodeNumber}");
    add(a,"2Embed","https://www.2embed.cc/embed/{tmdbId}","https://www.2embed.cc/embedtv/{tmdbId}&s={seasonNumber}&e={episodeNumber}");
    add(a,"AutoEmbed","https://autoembed.me/movie/tmdb/{tmdbId}","https://autoembed.me/tv/tmdb/{tmdbId}-{seasonNumber}-{episodeNumber}");
    return a;
  }
  private static void add(JSONArray a,String name,String movie,String tv){
    JSONObject p=new JSONObject();try{p.put("name",name).put("movie_url",movie).put("tv_url",tv);a.put(p);}catch(Exception ignored){}
  }
  private static JSONArray get(String host,String key,String path)throws Exception{
    HttpURLConnection c=(HttpURLConnection)new URL(host+"/rest/v1/"+path).openConnection();
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(6000);c.setReadTimeout(8000);
    c.setRequestProperty("apikey",key);if(key.startsWith("eyJ"))c.setRequestProperty("Authorization","Bearer "+key);
    c.setRequestProperty("Accept","application/json");c.setUseCaches(false);
    try{if(c.getResponseCode()!=200)throw new IOException("Rule HTTP "+c.getResponseCode());try(InputStream in=c.getInputStream()){return new JSONArray(read(in));}}finally{c.disconnect();}
  }
  private static String read(InputStream in)throws Exception{
    ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[4096];int n;
    while((n=in.read(b))!=-1){if(out.size()+n>512*1024)throw new IOException("Rule response too large");out.write(b,0,n);}
    return new String(out.toByteArray(),StandardCharsets.UTF_8);
  }
}
