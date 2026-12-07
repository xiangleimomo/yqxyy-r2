package com.yqxyy.bililab;
public class Mp4DiagnosticsTest {
 static void check(boolean b,String label){if(!b)throw new AssertionError(label);}
 public static void main(String[] args){
 String url="https://upos.example.test/x.mp4?deadline=1796600000&sign=fixture";
 check(Mp4Diagnostics.deadlineMillis(url)==1796600000000L,"seconds");
 check(Mp4Diagnostics.deadlineMillis("https://upos.example.test/x?deadline=1796600000000")==1796600000000L,"milliseconds");
 check(Mp4Diagnostics.deadlineMillis("https://upos.example.test/x?other=1")==-1,"missing");
 check(Mp4Diagnostics.deadlineMillis("https://upos.example.test/x?deadline=bad")==-1,"invalid");
 check(Mp4Diagnostics.expired(url,1796600000000L),"expired");
 check(!Mp4Diagnostics.expired(url,1796599999000L),"not expired");
 check(Mp4Diagnostics.looksMp4("mp4",url),"format");
 check(Mp4Diagnostics.looksMp4("",url),"extension");
 check(!Mp4Diagnostics.looksMp4("flv","https://upos.example.test/x.m4s"),"not MP4");
 System.out.println("PASS: MP4 format and deadline fixtures");
 }
}
