package com.yqxyy.tv;
import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;

/** Public rule and managed third-party sources, fetched without account secrets. */
final class DirectRule {
  final boolean enabled;
  final String movie,tv;
  final JSONArray providers;
  DirectRule(boolean enabled,String movie,String tv,JSONArray providers){this.enabled=enabled;this.movie=movie;this.tv=tv;this.providers=providers;}
  static DirectRule load(Context context){
    try{
      JSONObject config;
      try(InputStream in=context.getAssets().open("tv-config.json")){config=new JSONObject(read(in));}
      String host=config.getString("url"),key=config.getString("key");
      if(!host.matches("https://[a-z0-9-]+[.]supabase[.]co"))throw new IOException("Invalid API host");
      JSONArray rows=get(host,key,"movie_direct_rule?select=enabled,movie_url,tv_url&id=eq.1");
      JSONObject r=rows.optJSONObject(0);
      JSONArray providers=new JSONArray();
      try{providers=get(host,key,"movie_source_providers?select=name,movie_url,tv_url&enabled=eq.true&order=sort_order.asc");}catch(Exception ignored){}
      return new DirectRule(r!=null&&r.optBoolean("enabled",false),r==null?"":r.optString("movie_url"),r==null?"":r.optString("tv_url"),providers);
    }catch(Exception e){android.util.Log.w("YQXYY-TV","Live rule unavailable",e);return new DirectRule(false,"","",new JSONArray());}
  }
  String url(String type,int id,int s,int e){return MediaUrls.automatic(type,id,s,e,movie,tv,enabled);}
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
