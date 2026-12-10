package com.yqxyy.english;
public class MovieLabPolicyTest {
 public static void main(String[] args){
  eq("HLS",MovieLabPolicy.kind("https://example.org/media/TEST.M3U8?token=secret"));
  eq("HLS · example.org",MovieLabPolicy.observation("https://example.org/private/TEST.M3U8?token=secret"));
  eq("MP4",MovieLabPolicy.kind("https://example.org/open.mp4"));
  eq(null,MovieLabPolicy.kind("http://example.org/open.mp4"));
  eq(null,MovieLabPolicy.kind("https://user:pass@example.org/open.mp4"));
  eq(null,MovieLabPolicy.kind("https://example.org/file.ts"));
  eq("DASH",MovieLabPolicy.kind("https://example.org/manifest.mpd"));
  eq(null,MovieLabPolicy.kind("https://example.org/init-s1080p-v1-a1.mp4"));
  eq("SEGMENT_OR_INIT",MovieLabPolicy.category("https://example.org/init-s1080p-v1-a1.mp4"));
  eq("API_OR_EXTENSIONLESS",MovieLabPolicy.category("https://example.org/opaque?token=secret"));
  eq("example.org",MovieLabPolicy.host("https://example.org/opaque?token=secret"));
  eq("MP4",MovieLabPolicy.kind("https://example.org/initial-story.mp4"));
  MovieLabCandidates c=new MovieLabCandidates();
  String a="https://example.org/one.m3u8?token=one",b="https://example.org/two.m3u8?token=two";
  eq(false,c.add("",a));
  eq(true,c.begin("route|1|example.org"));
  eq(true,c.add("route|1|example.org",a));
  eq(false,c.add("route|1|example.org",a));
  eq(true,c.add("route|1|example.org",b));
  eq(java.util.Arrays.asList(a,b),c.snapshot("route|1|example.org"));
  eq(false,c.begin("route|1|example.org"));
  eq(true,c.contains("route|1|example.org",b));
  eq(true,c.begin("route|2|example.org"));
  eq(false,c.add("route|1|example.org",a));
  eq(0,c.snapshot("route|2|example.org").size());
  eq(false,c.contains("route|1|example.org",a));
  for(int i=0;i<35;i++)c.add("route|2|example.org","https://example.org/"+i+".m3u8");
  eq(30,c.snapshot("route|2|example.org").size());
  eq(true,c.begin(""));
  eq(0,c.snapshot("").size());
  System.out.println("MovieLabPolicyTest passed");
 }
 static void eq(Object a,Object b){if(!java.util.Objects.equals(a,b))throw new AssertionError(a+" != "+b);}
}
