package com.yqxyy.english;

import okhttp3.*;
import org.json.*;
import java.net.URI;
import java.util.*;
import java.util.regex.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;

/** Reads only ordinary, accessible HLS subtitle resources. No credentials or header spoofing. */
final class HlsSubtitleReader {
    private static final Pattern ATTR=Pattern.compile("([A-Z0-9-]+)=(\"[^\"]*\"|[^,]*)");
    private static final Pattern TIMING=Pattern.compile("((?:\\d{1,3}:)?\\d{2}:\\d{2}[.,]\\d{3})\\s*-->\\s*((?:\\d{1,3}:)?\\d{2}:\\d{2}[.,]\\d{3})");
    private static final Pattern MAP=Pattern.compile("X-TIMESTAMP-MAP\\s*=\\s*LOCAL:([^,\\r\\n]+),MPEGTS:(\\d+)");
    private final OkHttpClient client=new OkHttpClient.Builder().connectTimeout(8,TimeUnit.SECONDS).readTimeout(8,TimeUnit.SECONDS).callTimeout(12,TimeUnit.SECONDS).followSslRedirects(false).build();
    private final long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(120);
    private static final long WRAP=1L<<33;
    static final class Result {
        final JSONArray tracks=new JSONArray(),diagnostics=new JSONArray();
    }
    private static URI safe(String raw)throws IOException{
        try{URI u=new URI(raw);if(!"https".equalsIgnoreCase(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null||(u.getPort()!=-1&&u.getPort()!=443))throw new IOException("非HTTPS字幕资源");return u;}
        catch(java.net.URISyntaxException e){throw new IOException("字幕URL无效");}
    }
    private static String resolve(String base,String child)throws IOException{return safe(safe(base).resolve(child.trim()).toString()).toString();}
    private String effectiveUrl="";
    private String get(String url)throws IOException{
        if(Thread.currentThread().isInterrupted()||System.nanoTime()>deadline)throw new IOException("字幕读取超时");
        safe(url);
        try(Response response=client.newCall(new Request.Builder().url(url).get().build()).execute()){
            if(!response.isSuccessful())throw new IOException("HTTP "+response.code());
            if(response.body()==null)throw new IOException("空字幕响应");
            effectiveUrl=safe(response.request().url().toString()).toString();
            try(InputStream in=response.body().byteStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(out.size()+n>4*1024*1024)throw new IOException("字幕资源过大");out.write(buf,0,n);}
                return new String(out.toByteArray(),StandardCharsets.UTF_8);
            }
        }
    }
    private static Map<String,String> attrs(String line){Map<String,String> out=new HashMap<>();Matcher m=ATTR.matcher(line);while(m.find()){String v=m.group(2);if(v.startsWith("\"")&&v.endsWith("\""))v=v.substring(1,v.length()-1);out.put(m.group(1),v);}return out;}
    static String language(String lang,String name){
        String l=lang.trim().toLowerCase(Locale.ROOT),n=name.trim().toLowerCase(Locale.ROOT);
        if(l.matches("(en|eng)([-_].*)?")||n.contains("english")||n.contains("英文")||n.contains("英语")||n.contains("英語"))return "en";
        if(l.matches("(zh|zho|chi|cmn)([-_].*)?")||n.contains("chinese")||n.contains("中文")||n.contains("简体")||n.contains("繁体")||n.contains("繁體")||n.contains("普通话")||n.contains("普通話")||n.contains("mandarin")||n.contains("汉语")||n.contains("漢語"))return "zh";
        return "";
    }
    private static long ms(String value){double seconds=0;for(String p:value.trim().replace(',','.').split(":"))seconds=seconds*60+Double.parseDouble(p);return Math.round(seconds*1000);}
    static JSONArray cues(String raw,long shift)throws JSONException{
        JSONArray rows=new JSONArray();
        String text=raw.replace("\r","").replace("\uFEFF","");
        for(String block:text.split("\\n\\s*\\n+")){
            String[] lines=block.trim().split("\\n");for(int i=0;i<lines.length;i++){
                Matcher m=TIMING.matcher(lines[i]);if(!m.find())continue;
                long a=ms(m.group(1))+shift,b=ms(m.group(2))+shift;
                StringBuilder sb=new StringBuilder();for(int j=i+1;j<lines.length;j++){if(sb.length()>0)sb.append('\n');sb.append(lines[j]);}
                String body=sb.toString().replaceAll("<[^>]*>","").trim();
                if(b>Math.max(0,a)&&!body.isEmpty()&&body.length()<=4000)rows.put(new JSONObject().put("start_ms",Math.max(0,a)).put("end_ms",b).put("text",body));break;
            }
        }return rows;
    }
    private static boolean near(JSONArray rows,long shift,long start,long duration)throws JSONException{
        if(rows.length()==0)return true;
        for(int i=0;i<rows.length();i++){JSONObject c=rows.getJSONObject(i);long a=c.getLong("start_ms")+shift,b=c.getLong("end_ms")+shift;if(b<start-3000||a>start+duration+3000)return false;}return true;
    }
    private JSONArray readTrack(String url)throws Exception{
        String manifest=get(url);url=effectiveUrl;if(!manifest.contains("#EXTM3U"))return cues(manifest,0);
        if(!manifest.contains("#EXT-X-ENDLIST"))throw new IOException("字幕列表非完整点播");
        if(manifest.contains("#EXT-X-BYTERANGE")||manifest.contains("#EXT-X-MAP")||manifest.contains("#EXT-X-DISCONTINUITY"))throw new IOException("复杂字幕分片时间轴暂不支持");
        for(String line:manifest.split("\\r?\\n"))if(line.startsWith("#EXT-X-KEY")&&!line.contains("METHOD=NONE"))throw new IOException("受保护字幕轨道");
        long elapsed=0,duration=-1,firstClock=Long.MIN_VALUE;int segments=0;
        LinkedHashMap<String,JSONObject> unique=new LinkedHashMap<>();
        for(String raw:manifest.split("\\r?\\n")){
            String line=raw.trim();
            if(line.startsWith("#EXTINF:")){duration=Math.round(Double.parseDouble(line.substring(8).split(",")[0])*1000);continue;}
            if(line.isEmpty()||line.startsWith("#")||duration<0)continue;
            if(++segments>2000||duration>3600000)throw new IOException("字幕分片超出安全读取范围");
            String body=get(resolve(url,line));JSONArray local=cues(body,0);long shift=0;
            Matcher map=MAP.matcher(body);
            if(map.find()){
                long localBase=ms(map.group(1)),pts=Long.parseLong(map.group(2));
                if(firstClock==Long.MIN_VALUE)firstClock=pts-Math.round(elapsed*90.0);
                long delta=(pts-firstClock)%WRAP;if(delta>WRAP/2)delta-=WRAP;if(delta< -WRAP/2)delta+=WRAP;
                long candidate=Math.round(delta/90.0)-localBase;
                if(near(local,candidate,elapsed,duration))shift=candidate;
                else if(near(local,0,elapsed,duration))shift=0;
                else throw new IOException("字幕时间戳无法对齐");
            }else if(!near(local,0,elapsed,duration)){
                if(near(local,elapsed,elapsed,duration))shift=elapsed;
                else throw new IOException("字幕时间戳无法对齐");
            }
            JSONArray parsed=cues(body,shift);
            for(int i=0;i<parsed.length();i++){JSONObject c=parsed.getJSONObject(i);String id=c.getLong("start_ms")+"|"+c.getLong("end_ms")+"|"+c.getString("text");unique.put(id,c);}
            if(unique.size()>12000)throw new IOException("字幕条数超限");
            elapsed+=duration;duration=-1;
        }
        ArrayList<JSONObject> sorted=new ArrayList<>(unique.values());sorted.sort(Comparator.comparingLong(c->c.optLong("start_ms")));
        JSONArray result=new JSONArray();for(JSONObject c:sorted)result.put(c);return result;
    }
    Result read(String url,boolean wantEn,boolean wantZh,Map<String,List<String>> playerTracks){
        Result result=new Result();
        Map<String,LinkedHashSet<String>> found=new LinkedHashMap<>();
        try{
            for(Map.Entry<String,List<String>> entry:playerTracks.entrySet()){
                for(String resource:entry.getValue()){
                    try{found.computeIfAbsent(entry.getKey(),x->new LinkedHashSet<>()).add(safe(resource).toString());}
                    catch(IOException ignored){}
                }
                result.diagnostics.put(new JSONObject().put("language",entry.getKey()).put("kind","ExoPlayer manifest").put("status","原生主列表声明").put("count",entry.getValue().size()));
            }
            boolean needMaster=(wantEn&&!found.containsKey("en"))||(wantZh&&!found.containsKey("zh"));
            if(needMaster){
                try{
                    String master=get(url),base=effectiveUrl;
                    if(!master.contains("#EXTM3U"))throw new IOException("响应不是HLS列表");
                    result.diagnostics.put(new JSONObject().put("kind","HLS playlist").put("status",master.contains("#EXT-X-STREAM-INF")?"主播放列表":master.contains("#EXTINF")?"媒体分片列表无上级轨道信息":"其他HLS列表"));
                    for(String raw:master.split("\\r?\\n")){
                        String line=raw.trim();if(!line.startsWith("#EXT-X-MEDIA:"))continue;
                        Map<String,String>a=attrs(line);
                        String type=a.get("TYPE");
                        if(!"SUBTITLES".equals(type)&&!"CLOSED-CAPTIONS".equals(type))continue;
                        String lang=a.getOrDefault("LANGUAGE",""),name=a.getOrDefault("NAME",""),key=language(lang,name),uri=a.get("URI");
                        result.diagnostics.put(new JSONObject().put("language",lang).put("name",name).put("kind",type).put("status",uri==null?"内嵌或无独立资源":"已发现"));
                        if("SUBTITLES".equals(type)&&!key.isEmpty()&&uri!=null&&!uri.isBlank()){
                            try{found.computeIfAbsent(key,x->new LinkedHashSet<>()).add(resolve(base,uri));}catch(IOException ignored){}
                        }
                    }
                }catch(Exception e){result.diagnostics.put(new JSONObject().put("kind","HLS playlist").put("status",safeError(e)));}
            }
            for(String key:new String[]{"en","zh"}){
                if(key.equals("en")&&!wantEn||key.equals("zh")&&!wantZh)continue;
                Set<String> list=found.get(key);
                if(list==null||list.isEmpty()){result.diagnostics.put(new JSONObject().put("language",key).put("status","未发现可独立读取的字幕资源"));continue;}
                boolean ok=false;int tries=0;
                for(String resource:list){
                    if(++tries>3)break;
                    try{JSONArray rows=readTrack(resource);if(rows.length()==0)throw new IOException("无可读字幕");
                        result.tracks.put(new JSONObject().put("language",key).put("cues",rows));result.diagnostics.put(new JSONObject().put("language",key).put("status","读取成功").put("count",rows.length()));ok=true;break;
                    }catch(Exception e){result.diagnostics.put(new JSONObject().put("language",key).put("status",safeError(e)));}
                }
                if(!ok)result.diagnostics.put(new JSONObject().put("language",key).put("status","已发现轨道但字幕正文读取失败"));
            }
        }catch(Exception e){try{result.diagnostics.put(new JSONObject().put("status",safeError(e)));}catch(Exception ignored){}}
        return result;
    }
    private static String safeError(Exception e){String m=e.getMessage();return m!=null&&(m.matches("HTTP \\d{3}")||m.matches("[\\p{IsHan}A-Za-z0-9\\s]+"))&&m.length()<80?m:"字幕网络或解析错误";}
}
