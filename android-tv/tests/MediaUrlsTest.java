package com.yqxyy.tv;
public final class MediaUrlsTest {
  static void equal(String expected,String got){if(!expected.equals(got))throw new AssertionError(expected+" != "+got);}
  public static void main(String[] args){
    String movie="https://media.example.test/hls/movie/{tmdbId}/master.m3u8",tv="https://media.example.test/hls/tv/{tmdbId}/{seasonNumber}/{episodeNumber}/master.m3u8";
    equal("https://media.example.test/hls/movie/1865/master.m3u8",MediaUrls.automatic("movie",1865,1,1,movie,tv,true));
    equal("https://media.example.test/hls/tv/387/2/41/master.m3u8",MediaUrls.automatic("tv",387,2,41,movie,tv,true));
    equal("https://replacement.example.test/387/2/41.mp4",MediaUrls.automatic("tv",387,2,41,movie,"https://replacement.example.test/{tmdbId}/{seasonNumber}/{episodeNumber}.mp4",true));
    equal("",MediaUrls.automatic("movie",1865,1,1,movie,tv,false));
    equal("",MediaUrls.automatic("tv",387,0,1,movie,tv,true));
    equal("",MediaUrls.automatic("movie",0,1,1,movie,tv,true));
    if(!MediaUrls.retired("https://api.obj2.top/hls/movie/1865/master.m3u8","movie",1865,1,1))throw new AssertionError("legacy source not recognized");
    if(MediaUrls.retired("https://backup.example.test/hls/movie/1865/master.m3u8","movie",1865,1,1))throw new AssertionError("backup removed");
    System.out.println("Live rule, domain changes and legacy URL tests OK");
  }
}
