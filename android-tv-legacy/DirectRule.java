package com.yqxyy.tv;

import android.content.Context;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * The legacy YunOS build reads the public playback rule bundled at build time.
 * This avoids a runtime TLS/API dependency on old Android trust stores.
 */
final class DirectRule {
  final boolean enabled;
  final String movie,tv;
  final JSONArray providers;
  DirectRule(boolean enabled,String movie,String tv,JSONArray providers){
    this.enabled=enabled;this.movie=movie;this.tv=tv;
    this.providers=providers==null?new JSONArray():providers;
  }
  static DirectRule load(Context context){
    try(InputStream in=context.getAssets().open("tv-direct-rule.json");
        ByteArrayOutputStream out=new ByteArrayOutputStream()){
      byte[] b=new byte[4096];int n;
      while((n=in.read(b))!=-1){
        if(out.size()+n>128*1024)throw new java.io.IOException("Bundled direct rule too large");
        out.write(b,0,n);
      }
      JSONObject obj=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
      JSONArray providers=obj.optJSONArray("providers");
      return new DirectRule(obj.optBoolean("enabled",false),
        obj.optString("movie_url",""),obj.optString("tv_url",""),providers);
    }catch(Exception e){
      Log.e("YQXYY-TV-Legacy","Bundled direct rule unavailable",e);
      return new DirectRule(false,"","",new JSONArray());
    }
  }
  String url(String type,int id,int season,int episode){
    return MediaUrls.automatic(type,id,season,episode,movie,tv,enabled);
  }
}
