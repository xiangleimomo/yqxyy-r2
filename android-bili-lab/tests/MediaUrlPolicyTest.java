package com.yqxyy.bililab;
import java.util.*;
public class MediaUrlPolicyTest {
 static void equal(String expected,String actual){if(!expected.equals(actual))throw new AssertionError("expected "+expected+" but got "+actual);}
 public static void main(String[] args){
 String v="https://xy36x152x200x40xy.mcdn.bilivideo.cn:8082/v.m4s?fixture=1",a="https://xy221x178x103x76xy.mcdn.bilivideo.cn:4483/a.m4s?fixture=2",backup="https://upos-test.bilivideo.com/v.m4s?fixture=3";
 equal(v,MediaUrlPolicy.choose(List.of(v)));equal(a,MediaUrlPolicy.choose(List.of(a)));
 equal(backup,MediaUrlPolicy.choose(List.of(v,backup)));
 equal(backup,MediaUrlPolicy.choose(List.of("https://upos-lcdn-cqgl01.solseed.cn/v.mp4",backup)));
 equal("",MediaUrlPolicy.choose(List.of("http://upos-test.bilivideo.com/v","https://upos-test.bilivideo.com.evil.test/v","https://user@upos-test.bilivideo.com/v","https://upos-test.bilivideo.com:8082/v","https://xy.mcdn.bilivideo.cn:9999/v","https://upos-lcdn-cqgl01.solseed.cn/v")));
 equal("https://upos-test.bilivideo.com/v",MediaUrlPolicy.choose(List.of("//upos-test.bilivideo.com/v")));
 if(!MediaUrlPolicy.describe(v).contains(":8082 [接受]"))throw new AssertionError("port diagnostic");
 String exact="https://upos-lcdn-cqgl01.solseed.cn/v.mp4?fixture=7";
 equal(exact,MediaUrlPolicy.chooseMp4(List.of(exact)));
 equal("",MediaUrlPolicy.choose(List.of(exact)));
 equal(backup,MediaUrlPolicy.chooseMp4(List.of(exact,backup)));
 equal("",MediaUrlPolicy.chooseMp4(List.of("http://upos-lcdn-cqgl01.solseed.cn/v.mp4","https://other.solseed.cn/v.mp4","https://upos-lcdn-cqgl01.solseed.cn.evil.test/v.mp4","https://user@upos-lcdn-cqgl01.solseed.cn/v.mp4","https://upos-lcdn-cqgl01.solseed.cn:8082/v.mp4","https://upos-lcdn-cqgl01.solseed.cn/v.mp4#fragment")));
 if(!MediaUrlPolicy.describeMp4(exact).contains("[MP4兼容测试]"))throw new AssertionError("MP4 diagnostic");
 System.out.println("PASS: exact HTTPS candidates, backup preference, port compatibility, domain and credential rejection");
 }
}
