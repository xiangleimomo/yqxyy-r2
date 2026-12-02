package com.yqxyy.tv;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/** Direct public Cinemeta/OpenSubtitles v3 lookup shared by modern and legacy TV players. */
final class SubtitleHelper {
  private static final String USER_AGENT="Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  private static final int MAX_RESPONSE=3*1024*1024;

  static final class Cue {
    final long startMs,endMs;
    final String text;
    Cue(long start,long end,String text){startMs=start;endMs=end;this.text=text;}
  }

  private SubtitleHelper(){}

  static JSONObject search(Context context,String title,int year,String mediaType,
      int season,int episode,String imdbId)throws Exception{
    String type="tv".equals(mediaType)?"series":"movie";
    JSONObject selected=null;
    if(validImdb(imdbId)){
      JSONObject meta=getJson("https://v3-cinemeta.strem.io/meta/"+type+"/"+imdbId+".json");
      JSONObject m=meta.optJSONObject("meta");
      if(m!=null)selected=film(m,imdbId);
    }else{
      String query=title==null?"":title.trim();
      if(query.isEmpty())throw new IllegalArgumentException("请先填写英文片名");
      String encoded=URLEncoder.encode(query,"UTF-8").replace("+","%20");
      JSONObject catalog=getJson("https://v3-cinemeta.strem.io/catalog/"+type+"/top/search="+encoded+".json");
      JSONArray metas=catalog.optJSONArray("metas");
      List<JSONObject> matches=new ArrayList<>();
      List<JSONObject> exact=new ArrayList<>();
      if(metas!=null)for(int i=0;i<metas.length();i++){
        JSONObject meta=metas.optJSONObject(i);if(meta==null)continue;
        String id=meta.optString("id","");
        if(!validImdb(id)||!type.equals(meta.optString("type","")))continue;
        JSONObject item=film(meta,id);matches.add(item);
        if(normalize(item.optString("name")).equals(normalize(query)))exact.add(item);
      }
      List<JSONObject> candidates=exact.isEmpty()?matches:exact;
      List<JSONObject> sameYear=new ArrayList<>();
      for(JSONObject item:candidates){
        int found=yearOf(item.optString("year",""));
        if(year<=0||found==year)sameYear.add(item);
      }
      if(sameYear.size()==1)selected=sameYear.get(0);
      else{
        JSONArray choices=new JSONArray();
        List<JSONObject> shown=sameYear.isEmpty()?candidates:sameYear;
        for(int i=0;i<Math.min(12,shown.size());i++)choices.put(shown.get(i));
        JSONObject result=new JSONObject();
        result.put("films",choices);
        result.put("list",new JSONArray());
        result.put("message",choices.length()>0?"找到多个相近影片，请先确认影片和年份。":"未找到影片，请使用英文原名重试。");
        return result;
      }
    }
    if(selected==null)throw new IllegalStateException("未找到该影片的 IMDb 资料");
    JSONArray subtitles=listFor(selected.optString("id"),type,season,episode);
    JSONObject result=new JSONObject();
    result.put("film",selected);
    result.put("provider","stremio");
    result.put("providerName","OpenSubtitles v3");
    result.put("list",subtitles);
    result.put("message",subtitles.length()>0?"":"该影片或集数暂未找到英文字幕。");
    return result;
  }

  static JSONObject download(Context context,JSONObject file,String mediaType,
      int season,int episode)throws Exception{
    if(file==null||!"stremio".equals(file.optString("provider","stremio")))
      throw new IllegalArgumentException("字幕版本无效");
    String type="tv".equals(mediaType)?"series":"movie";
    String imdb=file.optString("imdbId","");
    JSONArray choices=listFor(imdb,type,season,episode);
    JSONObject match=null;
    for(int i=0;i<choices.length();i++){
      JSONObject candidate=choices.optJSONObject(i);
      if(candidate!=null&&candidate.optString("id").equals(file.optString("id"))){match=candidate;break;}
    }
    if(match==null)throw new IllegalStateException("字幕版本已不可用，请重新搜索");
    String raw=getText(match.optString("url",""));
    String vtt=normalizeVtt(raw);
    JSONObject result=new JSONObject();
    result.put("text",vtt);
    result.put("label",match.optString("label","English"));
    result.put("provider","stremio");
    return result;
  }

  private static JSONArray listFor(String id,String type,int season,int episode)throws Exception{
    if(!validImdb(id))throw new IllegalArgumentException("影片编号无效");
    String path;
    if("series".equals(type)){
      if(season<1||episode<1||season>9999||episode>9999)throw new IllegalArgumentException("季数或集数无效");
      path="series/"+id+":"+season+":"+episode+"/*.json";
    }else path="movie/"+id+".json";
    JSONObject data=getJson("https://opensubtitles-v3.strem.io/subtitles/"+path);
    JSONArray source=data.optJSONArray("subtitles"),out=new JSONArray();
    if(source==null)return out;
    List<JSONObject> rows=new ArrayList<>();
    for(int i=0;i<source.length();i++){
      JSONObject item=source.optJSONObject(i);if(item==null)continue;
      String lang=item.optString("lang","").toLowerCase(Locale.ROOT);
      String sid=item.optString("id","");
      String url=item.optString("url","");
      if(!("eng".equals(lang)||"en".equals(lang))||!sid.matches("\\d{1,20}")||!validSubtitleUrl(url))continue;
      JSONObject row=new JSONObject();
      row.put("id",sid).put("provider","stremio").put("imdbId",id)
        .put("mediaType","series".equals(type)?"tv":"movie")
        .put("season",season).put("episode",episode)
        .put("url",url)
        .put("label",clean(item.optString("subtitleFileName",item.optString("movieReleaseName","English"))))
        .put("format",clean(item.optString("releaseFormat","")))
        .put("fps",item.optDouble("fpsMilli",0)/1000d);
      rows.add(row);
    }
    Collections.sort(rows,new Comparator<JSONObject>(){
      @Override public int compare(JSONObject a,JSONObject b){
        boolean ahi=a.optString("label").matches("(?i).*[-.]HI\\b.*");
        boolean bhi=b.optString("label").matches("(?i).*[-.]HI\\b.*");
        return Boolean.compare(ahi,bhi);
      }
    });
    for(int i=0;i<Math.min(30,rows.size());i++)out.put(rows.get(i));
    return out;
  }

  private static JSONObject getJson(String raw)throws Exception{
    HttpURLConnection c=null;
    try{
      c=(HttpURLConnection)new URL(raw).openConnection();
      c.setInstanceFollowRedirects(false);
      c.setConnectTimeout(12000);c.setReadTimeout(16000);c.setUseCaches(false);
      c.setRequestProperty("User-Agent",USER_AGENT);
      c.setRequestProperty("Accept","application/json");
      int status=c.getResponseCode();
      InputStream in=status>=200&&status<300?c.getInputStream():c.getErrorStream();
      String text=in==null?"{}":new String(readLimited(in,MAX_RESPONSE),StandardCharsets.UTF_8);
      if(status<200||status>=300)throw new IllegalStateException("字幕服务 HTTP "+status);
      return new JSONObject(text);
    }finally{if(c!=null)c.disconnect();}
  }

  private static String getText(String raw)throws Exception{
    if(!validSubtitleUrl(raw))throw new IllegalArgumentException("字幕下载地址无效");
    HttpURLConnection c=null;
    try{
      c=(HttpURLConnection)new URL(raw).openConnection();
      c.setInstanceFollowRedirects(false);
      c.setConnectTimeout(12000);c.setReadTimeout(20000);c.setUseCaches(false);
      c.setRequestProperty("User-Agent",USER_AGENT);
      c.setRequestProperty("Accept","text/vtt, text/plain, */*");
      int status=c.getResponseCode();
      if(status<200||status>=300)throw new IllegalStateException("字幕下载 HTTP "+status);
      try(InputStream in=c.getInputStream()){
        return new String(readLimited(in,MAX_RESPONSE),StandardCharsets.UTF_8);
      }
    }finally{if(c!=null)c.disconnect();}
  }

  private static String normalizeVtt(String raw){
    String text=raw==null?"":raw.replace("\uFEFF","").trim();
    text=text.replace("\r\n","\n").replace('\r','\n');
    if(text.startsWith("WEBVTT"))return text;
    if(text.matches("(?s).*\\d{2}:\\d{2}:\\d{2}[,.]\\d{3}\\s*-->.*")){
      text=text.replaceAll("(\\d{2}:\\d{2}:\\d{2}),(\\d{3})","$1.$2");
      return "WEBVTT\n\n"+text;
    }
    throw new IllegalStateException("字幕文件不是可识别的 VTT/SRT 格式");
  }

  private static JSONObject film(JSONObject meta,String id)throws Exception{
    JSONObject out=new JSONObject();
    out.put("id",id).put("name",clean(meta.optString("name","")))
      .put("year",String.valueOf(meta.optString("releaseInfo","")).replaceAll("[^0-9].*$",""));
    return out;
  }
  private static boolean validImdb(String id){return id!=null&&id.matches("tt\\d{5,12}");}
  private static int yearOf(String year){try{return Integer.parseInt(year.substring(0,4));}catch(Exception e){return 0;}}
  private static String normalize(String value){return value==null?"":value.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+"," ").trim();}
  private static String clean(String value){return value==null?"":value.replaceAll("[\\p{Cntrl}]"," ").replaceAll("\\s+"," ").trim();}
  private static boolean validSubtitleUrl(String raw){
    try{
      URL u=new URL(raw);
      String host=u.getHost().toLowerCase(Locale.ROOT);
      return "https".equalsIgnoreCase(u.getProtocol())&&u.getUserInfo()==null&&u.getPort()==-1&&
        host.matches("subs\\d*\\.strem\\.io")&&u.getPath().startsWith("/en/download/");
    }catch(Exception ignored){return false;}
  }

  static List<Cue> parseVtt(String raw){
    List<Cue> cues=new ArrayList<>();
    if(raw==null)return cues;
    String normalized=raw.replace("\r\n","\n").replace('\r','\n');
    String[] blocks=normalized.split("\n\\s*\n");
    for(String block:blocks){
      String[] lines=block.split("\n");int timing=-1;
      for(int i=0;i<lines.length;i++)if(lines[i].contains("-->")){timing=i;break;}
      if(timing<0)continue;
      String[] range=lines[timing].split("-->");if(range.length!=2)continue;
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
    Collections.sort(cues,new Comparator<Cue>(){
      @Override public int compare(Cue a,Cue b){return Long.compare(a.startMs,b.startMs);}
    });
    return cues;
  }

  private static long parseTime(String raw){
    try{
      String[] parts=raw.trim().replace(',','.').split(":");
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
