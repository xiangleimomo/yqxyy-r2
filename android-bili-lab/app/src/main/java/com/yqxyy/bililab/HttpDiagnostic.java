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
 static String causeTypes(Throwable e){StringBuilder b=new StringBuilder();for(Throwable t=e;t!=null;t=t.getCause()){if(b.length()>0)b.append(" -> ");b.append(t.getClass().getSimpleName());if(t instanceof HttpDataSource.HttpDataSourceException){HttpDataSource.HttpDataSourceException x=(HttpDataSource.HttpDataSourceException)t;b.append("(phase=").append(x.type==1?"open":x.type==2?"read":x.type==3?"close":"unknown").append(",reason=").append(x.reason).append(")");}if(t.getCause()==t)break;}return b.toString();}
 static String category(Throwable e){int code=status(e);if(code>0)return "HTTP "+code;for(Throwable t=e;t!=null;t=t.getCause()){if(t instanceof java.net.UnknownHostException)return "DNS 域名解析失败";if(t instanceof javax.net.ssl.SSLException)return "TLS 握手或证书错误";if(t instanceof java.net.SocketTimeoutException)return "网络超时";if(t instanceof java.net.ConnectException)return "TCP 连接失败";if(t instanceof java.net.NoRouteToHostException)return "网络路由不可达";if(t.getCause()==t)break;}return "连接或媒体读取失败，请查看完整错误链";}
 static String headers(Map<String,List<String>> map){StringBuilder b=new StringBuilder();if(map==null)return "";for(Map.Entry<String,List<String>> h:map.entrySet()){String key=h.getKey();if(key==null||h.getValue()==null)continue;if(key.equalsIgnoreCase("Content-Type")||key.equalsIgnoreCase("Server")||key.equalsIgnoreCase("Date")||key.equalsIgnoreCase("Content-Length")||key.equalsIgnoreCase("Accept-Ranges")||key.equalsIgnoreCase("Content-Range")||key.equalsIgnoreCase("Transfer-Encoding")||key.equalsIgnoreCase("Content-Encoding")){String value=String.join(" ",h.getValue());value=value.replaceAll("[^A-Za-z0-9 ,./:;=_+()-]","");b.append(" / ").append(key).append("=").append(value.substring(0,Math.min(120,value.length())));}}return b.toString();}
 static String details(Throwable e,String uri){HttpDataSource.InvalidResponseCodeException r=response(e);if(r==null)return host(uri)+" / "+causeTypes(e);return host(uri)+" / HTTP "+r.responseCode+headers(r.headerFields)+" / 响应体字节="+(r.responseBody==null?0:r.responseBody.length);}
}
