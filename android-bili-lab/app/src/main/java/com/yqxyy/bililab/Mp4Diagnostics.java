package com.yqxyy.bililab;
import java.net.*;
import java.text.SimpleDateFormat;
import java.util.*;
/** Local, read-only diagnostics of the returned address. Never changes the URL. */
final class Mp4Diagnostics {
 static long deadlineMillis(String raw){try{String query=new URI(raw.startsWith("//")?"https:"+raw:raw).getRawQuery();if(query==null)return -1;for(String pair:query.split("&")){int eq=pair.indexOf('=');if(eq<0)continue;String key=URLDecoder.decode(pair.substring(0,eq),"UTF-8");if(!key.equalsIgnoreCase("deadline"))continue;String value=URLDecoder.decode(pair.substring(eq+1),"UTF-8");long n=Long.parseLong(value);if(n>=946684800L&&n<4102444800L)return n*1000L;if(n>=946684800000L&&n<4102444800000L)return n;return -1;}}catch(Exception ignored){}return -1;}
 static boolean expired(String url,long now){long t=deadlineMillis(url);return t>0&&t<=now;}
 static String deadlineText(String url,long now){long t=deadlineMillis(url);if(t<0)return "未提供可识别的 deadline";String date=new SimpleDateFormat("yyyy-MM-dd HH:mm:ss z",Locale.ROOT).format(new Date(t));if(t<=now)return date+"（已过期）";long minutes=(t-now)/60000;return date+"（剩余约 "+minutes+" 分钟）";}
 static boolean looksMp4(String format,String raw){if(format!=null&&format.toLowerCase(Locale.ROOT).contains("mp4"))return true;try{String path=new URI(raw.startsWith("//")?"https:"+raw:raw).getPath();return path!=null&&path.toLowerCase(Locale.ROOT).endsWith(".mp4");}catch(Exception e){return false;}}
}
