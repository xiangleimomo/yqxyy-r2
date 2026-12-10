package com.yqxyy.english;
public class MovieLabPolicyTest {
 public static void main(String[] args){
  eq("HLS",MovieLabPolicy.kind("https://example.org/media/TEST.M3U8?token=secret"));
  eq("HLS · example.org",MovieLabPolicy.observation("https://example.org/private/TEST.M3U8?token=secret"));
  eq("MP4",MovieLabPolicy.kind("https://example.org/open.mp4"));
  eq(null,MovieLabPolicy.kind("http://example.org/open.mp4"));
  eq(null,MovieLabPolicy.kind("https://user:pass@example.org/open.mp4"));
  eq(null,MovieLabPolicy.kind("https://example.org/file.ts"));
  System.out.println("MovieLabPolicyTest passed");
 }
 static void eq(Object a,Object b){if(!java.util.Objects.equals(a,b))throw new AssertionError(a+" != "+b);}
}
