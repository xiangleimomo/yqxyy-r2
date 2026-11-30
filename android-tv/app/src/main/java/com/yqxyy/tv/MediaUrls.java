package com.yqxyy.tv;
import java.net.URI;
import java.util.Locale;

/** The published main rule is the only automatic URL source. */
final class MediaUrls {
  static String automatic(String mediaType,int tmdbId,int season,int episode,String movieTemplate,String tvTemplate,boolean enabled){
    if(!enabled||tmdbId<=0)return "";
    boolean tv="tv".equals(mediaType);
    if(!tv&&!"movie".equals(mediaType)||tv&&(season<=0||episode<=0))return "";
    String template=tv?tvTemplate:movieTemplate;
    if(template==null||!template.contains("{tmdbId}")||tv&&(!template.contains("{seasonNumber}")||!template.contains("{episodeNumber}")))return "";
    String result=template.replace("{tmdbId}",Integer.toString(tmdbId)).replace("{seasonNumber}",Integer.toString(season)).replace("{episodeNumber}",Integer.toString(episode));
    return validDirect(result)?result:"";
  }
  static boolean validDirect(String raw){
    try{
      URI u=new URI(raw);String path=u.getPath();
      return raw.length()<=4096&&"https".equalsIgnoreCase(u.getScheme())&&u.getHost()!=null&&u.getUserInfo()==null&&path!=null&&(path.toLowerCase(Locale.ROOT).endsWith(".m3u8")||path.toLowerCase(Locale.ROOT).endsWith(".mp4"));
    }catch(Exception e){return false;}
  }
  static boolean retired(String raw,String mediaType,int id,int season,int episode){
    try{
      URI u=new URI(raw);
      if(!"api.obj2.top".equalsIgnoreCase(u.getHost())&&!"api.obj3.top".equalsIgnoreCase(u.getHost()))return false;
      if(u.getPort()!=-1||u.getQuery()!=null||u.getFragment()!=null)return false;
      String expected="/hls/"+("tv".equals(mediaType)?"tv/"+id+"/"+season+"/"+episode:"movie/"+id)+"/master.m3u8";
      return expected.equals(u.getPath());
    }catch(Exception e){return false;}
  }
}
