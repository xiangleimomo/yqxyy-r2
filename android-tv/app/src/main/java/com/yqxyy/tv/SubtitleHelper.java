package com.yqxyy.tv;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/** Public English subtitle search/download shared by modern and legacy TV players. */
final class SubtitleHelper {
  private static final String USER_AGENT="Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  private static final int MAX_RESPONSE=2*1024*1024;

  static final class Cue {
    final long startMs,endMs;
    final String text;
    Cue(long start,long end,String text){startMs=start;endMs=end;this.text=text;}
  }

  private SubtitleHelper(){}

  static JSONObject search(Context context,String title,int year,String mediaType,
      int season,int episode,String imdbId)throws Exception{
    JSONObject body=new JSONObject();
    body.put("action","subtitles");
    body.put("query",title==null?"":title.trim());
    body.put("mediaType","tv".equals(mediaType)?"tv":"movie");
    if(year>0)body.put("year",year);
    if("tv".equals(mediaType)){body.put("season",Math.max(1,season));body.put("episode",Math.max(1,episode));}
    if(imdbId!=null&&imdbId.matches("tt\\d{5,12}"))body.put("imdbId",imdbId);
    return post(context,body);
  }

  static JSONObject download(Context context,JSONObject file,String mediaType,
      int season,int episode)throws Exception{
    if(file==null)throw new IllegalArgumentException("字幕版本无效");
    JSONObject body=new JSONObject();
    body.put("action","subtitle-download");
    body.put("provider",file.optString("provider","stremio"));
    body.put("fileId",file.optString("id",""));
    body.put("imdbId",file.optString("imdbId",""));
    body.put("mediaType","tv".equals(mediaType)?"tv":"movie");
    if("tv".equals(mediaType)){body.put("season",Math.max(1,season));body.put("episode",Math.max(1,episode));}
    return post(context,body);
  }

  private static JSONObject post(Context context,JSONObject body)throws Exception{
    HttpURLConnection connection=null;
    try{
      connection=(HttpURLConnection)new URL(endpoint(context)).openConnection();
      connection.setRequestMethod("POST");
      connection.setInstanceFollowRedirects(false);
      connection.setConnectTimeout(12000);
      connection.setReadTimeout(20000);
      connection.setUseCaches(false);
      connection.setDoOutput(true);
      connection.setRequestProperty("User-Agent",USER_AGENT);
      connection.setRequestProperty("Referer","https://yqxxyy.netlify.app/");
      connection.setRequestProperty("Accept","application/json");
      connection.setRequestProperty("Content-Type","application/json; charset=utf-8");
      byte[] payload=body.toString().getBytes(StandardCharsets.UTF_8);
      connection.setFixedLengthStreamingMode(payload.length);
      try(OutputStream out=connection.getOutputStream()){out.write(payload);}
      int status=connection.getResponseCode();
      InputStream stream=status>=200&&status<300?connection.getInputStream():connection.getErrorStream();
      String response=stream==null?"{}":new String(readLimited(stream,MAX_RESPONSE),StandardCharsets.UTF_8);
      JSONObject result=new JSONObject(response);
      if(status<200||status>=300)throw new IllegalStateException(result.optString("error","字幕服务 HTTP "+status));
      if(result.has("error"))throw new IllegalStateException(result.optString("error","字幕服务暂不可用"));
      return result;
    }finally{if(connection!=null)connection.disconnect();}
  }

  private static String endpoint(Context context)throws Exception{
    String web="https://yqxxyy.netlify.app/";
    try(InputStream in=context.getAssets().open("tv-config.json")){
      JSONObject config=new JSONObject(new String(readLimited(in,128*1024),StandardCharsets.UTF_8));
      String candidate=config.optString("webUrl",web);
      URL parsed=new URL(candidate);
      if("https".equalsIgnoreCase(parsed.getProtocol())&&parsed.getHost()!=null&&
          parsed.getUserInfo()==null&&parsed.getPort()==-1)web=parsed.toString();
    }catch(Exception ignored){}
    if(!web.endsWith("/"))web+="/";
    return new URL(new URL(web),".netlify/functions/source-explorer-api").toString();
  }

  static List<Cue> parseVtt(String raw){
    List<Cue> cues=new ArrayList<>();
    if(raw==null)return cues;
    String normalized=raw.replace("\r\n","\n").replace('\r','\n');
    String[] blocks=normalized.split("\n\\s*\n");
    for(String block:blocks){
      String[] lines=block.split("\n");
      int timing=-1;
      for(int i=0;i<lines.length;i++)if(lines[i].contains("-->")){timing=i;break;}
      if(timing<0)continue;
      String[] range=lines[timing].split("-->");
      if(range.length!=2)continue;
      String right=range[1].trim().split("\\s+")[0];
      long start=parseTime(range[0].trim()),end=parseTime(right);
      if(start<0||end<=start)continue;
      StringBuilder text=new StringBuilder();
      for(int i=timing+1;i<lines.length;i++){
        String line=lines[i].replaceAll("<[^>]*>","").trim();
        if(line.isEmpty())continue;
        if(text.length()>0)text.append('\n');
        text.append(line);
      }
      String value=text.toString().replace("&amp;","&").replace("&lt;","<").replace("&gt;",">").replace("&nbsp;"," ");
      if(!value.isEmpty())cues.add(new Cue(start,end,value));
    }
    Collections.sort(cues,Comparator.comparingLong(c->c.startMs));
    return cues;
  }

  private static long parseTime(String raw){
    try{
      String value=raw.trim().replace(',','.');
      String[] parts=value.split(":");
      double seconds=Double.parseDouble(parts[parts.length-1]);
      long millis=Math.round(seconds*1000d);
      if(parts.length==2)millis+=Long.parseLong(parts[0])*60000L;
      else if(parts.length==3)millis+=Long.parseLong(parts[0])*3600000L+Long.parseLong(parts[1])*60000L;
      else if(parts.length!=1)return -1;
      return millis;
    }catch(Exception ignored){return -1;}
  }

  private static byte[] readLimited(InputStream in,int limit)throws Exception{
    ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buffer=new byte[8192];int n;
    while((n=in.read(buffer))!=-1){
      if(out.size()+n>limit)throw new java.io.IOException("字幕响应过大");
      out.write(buffer,0,n);
    }
    return out.toByteArray();
  }
}
