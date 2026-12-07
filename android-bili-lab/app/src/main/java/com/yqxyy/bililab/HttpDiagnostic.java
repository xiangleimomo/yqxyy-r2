package com.yqxyy.bililab;
import java.net.URI;
import java.util.*;
import androidx.media3.datasource.HttpDataSource;
@androidx.annotation.OptIn(markerClass=androidx.media3.common.util.UnstableApi.class)
final class HttpDiagnostic {
 static HttpDataSource.InvalidResponseCodeException response(Throwable e){for(Throwable t=e;t!=null;t=t.getCause())if(t instanceof HttpDataSource.InvalidResponseCodeException)return (HttpDataSource.InvalidResponseCodeException)t;return null;}
 static int status(Throwable e){HttpDataSource.InvalidResponseCodeException r=response(e);return r==null?0:r.responseCode;}
 static boolean isDenial(int code){return code==401||code==403||code==412||code==429;}
 static String host(String raw){try{URI u=new URI(raw);return u.getHost()==null?"未知节点":u.getHost()+":"+(u.getPort()==-1?443:u.getPort());}catch(Exception e){return "未知节点";}}
 static String details(Throwable e,String uri){HttpDataSource.InvalidResponseCodeException r=response(e);if(r==null)return host(uri)+" / "+e.getClass().getSimpleName();StringBuilder b=new StringBuilder(host(uri)).append(" / HTTP ").append(r.responseCode);for(Map.Entry<String,List<String>> h:r.headerFields.entrySet()){String key=h.getKey();if(key==null||h.getValue()==null)continue;if(key.equalsIgnoreCase("Content-Type")||key.equalsIgnoreCase("Server")||key.equalsIgnoreCase("Date")||key.equalsIgnoreCase("Content-Length")||key.equalsIgnoreCase("Accept-Ranges")){String value=String.join(" ",h.getValue());value=value.replaceAll("[^A-Za-z0-9 ,./:;=_+()-]","");b.append(" / ").append(key).append("=").append(value.substring(0,Math.min(120,value.length())));}}b.append(" / 响应体字节=").append(r.responseBody==null?0:r.responseBody.length);return b.toString();}
}
