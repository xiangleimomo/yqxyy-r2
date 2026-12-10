package com.yqxyy.english;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

/** Same-origin streaming PDF for the packaged app, independent of website deployments. */
final class R2BookPdfProxy {
    private static final int MAX_INDEX=8*1024*1024;
    private static HttpURLConnection open(String address,String method) throws Exception {
        HttpURLConnection c=(HttpURLConnection)new URL(address).openConnection();
        c.setInstanceFollowRedirects(false);c.setRequestMethod(method);
        c.setConnectTimeout(12000);c.setReadTimeout(30000);
        c.setRequestProperty("Accept-Encoding","identity");return c;
    }
    private static String readJson(String path) throws Exception {
        HttpURLConnection c=open(BuildConfig.R2_DATA_ORIGIN+path,"GET");
        try {
            if(c.getResponseCode()!=200)throw new IOException("R2 index unavailable");
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buf=new byte[8192];int n;
                while((n=in.read(buf))!=-1){if(out.size()+n>MAX_INDEX)throw new IOException("Index too large");out.write(buf,0,n);}
                return new String(out.toByteArray(),StandardCharsets.UTF_8);
            }
        } finally { c.disconnect(); }
    }
    private static String lookup(String id) throws Exception {
        JSONObject index=new JSONObject(readJson("/data/reading/v2/index.json"));
        if(index.getInt("schemaVersion")!=2)throw new IOException("Invalid reading catalogue");
        JSONObject data=index.getJSONObject("data");
        JSONArray shelf=data.getJSONArray("shelf"),rows=data.getJSONArray("rows");
        for(int i=0;i<shelf.length();i++){
            JSONObject s=shelf.getJSONObject(i);
            if(id.equals(s.optString("id"))&&s.getBoolean("deleted"))return null;
        }
        String url=null;
        boolean seen=false;
        for(int i=0;i<rows.length();i++){
            JSONObject row=rows.getJSONObject(i);
            if(!id.equals(row.optString("id")))continue;
            if(seen)throw new IOException("Duplicate resource");seen=true;url=row.optString("source_url");
        }
        if(seen)return BookPdfSourcePolicy.pone(url)?url:null;
        String official=BookPdfSourcePolicy.official(id);if(official!=null)return official;
        JSONArray bundled=new JSONArray(readJson("/data/books.json"));
        for(int i=0;i<bundled.length();i++){
            JSONObject row=bundled.getJSONObject(i);
            if(id.equals(row.optString("id"))){String s=row.optString("sourceUrl");return BookPdfSourcePolicy.pone(s)?s:null;}
        }
        return null;
    }
    static WebResourceResponse intercept(WebResourceRequest request,String host){
        if(request==null||host==null)return null;
        Uri u=request.getUrl();
        if(!"https".equalsIgnoreCase(u.getScheme())||!host.equalsIgnoreCase(u.getHost())||u.getEncodedPath()==null||!u.getEncodedPath().startsWith("/book-download/"))return null;
        String id=BookPdfSourcePolicy.id(u.getEncodedPath()),method=request.getMethod();
        if(id==null)return error(404,"Not Found");
        if(!"GET".equals(method)&&!"HEAD".equals(method))return error(405,"Method Not Allowed");
        HttpURLConnection c=null;
        try {
            String source=lookup(id);if(source==null)return error(404,"Not Found");
            boolean official=source.equals(BookPdfSourcePolicy.official(id));
            for(int i=0;i<4;i++){
                if(!BookPdfSourcePolicy.redirectAllowed(source,official))return error(502,"Bad Gateway");
                c=open(source,method);int status=c.getResponseCode();
                if(status>=300&&status<400){
                    String loc=c.getHeaderField("Location");if(loc==null)throw new IOException("Missing redirect");
                    source=new URL(new URL(source),loc).toString();c.disconnect();c=null;continue;
                }
                if(status!=200||c.getHeaderField("Content-Range")!=null)return error(status==404?404:502,status==404?"Not Found":"Bad Gateway");
                String type=c.getContentType();
                if(type==null||!type.toLowerCase(java.util.Locale.ROOT).matches("application/(pdf|octet-stream)(;.*)?"))return error(502,"Bad Gateway");
                Map<String,String> headers=new LinkedHashMap<>();headers.put("Cache-Control","no-store");headers.put("X-Content-Type-Options","nosniff");
                long length=c.getContentLengthLong();if(length>=0&&c.getHeaderField("Content-Encoding")==null)headers.put("Content-Length",Long.toString(length));
                if("HEAD".equals(method))return new WebResourceResponse("application/pdf",null,200,"OK",headers,new ByteArrayInputStream(new byte[0]));
                InputStream raw=c.getInputStream();byte[] prefix=new byte[1024];int count=0,n;
                while(count<prefix.length&&(n=raw.read(prefix,count,prefix.length-count))!=-1){if(n>0)count+=n;}
                if(!BookPdfSourcePolicy.pdf(prefix,count)){raw.close();return error(404,"Not Found");}
                HttpURLConnection connected=c;
                InputStream stream=new FilterInputStream(new SequenceInputStream(new ByteArrayInputStream(prefix,0,count),raw)){
                    @Override public void close() throws IOException {try{super.close();}finally{connected.disconnect();}}
                };
                c=null;return new WebResourceResponse("application/pdf",null,200,"OK",headers,stream);
            }
            return error(502,"Bad Gateway");
        }catch(Exception e){return error(503,"Service Unavailable");}
        finally{if(c!=null)c.disconnect();}
    }
    private static WebResourceResponse error(int status,String reason){
        return new WebResourceResponse("text/plain","UTF-8",status,reason,java.util.Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(new byte[0]));
    }
}
