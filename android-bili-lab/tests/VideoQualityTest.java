package com.yqxyy.bililab;
public class VideoQualityTest {
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args){check(VideoQuality.name(80).contains("1080P"));check(VideoQuality.downgraded(80,16));check(VideoQuality.downgraded(80,64));check(!VideoQuality.downgraded(80,80));check(!VideoQuality.downgraded(80,-1));System.out.println("PASS: quality mapping and downgrade diagnostics");}
}
