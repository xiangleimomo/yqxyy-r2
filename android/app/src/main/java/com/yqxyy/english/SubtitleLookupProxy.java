package com.yqxyy.english;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URI;
import java.net.HttpURLConnection;
import java.util.Collections;
/** Fixed public subtitle hosts only; no credentials, arbitrary proxying or redirects. */
final class SubtitleLookupProxy {
    private static final String PATH="/.netlify/functions/native-subtitle-fetch";
    private static final int MAX_BYTES=4*1024*1024;
    private SubtitleLookupProxy() {}
    static boolean allowed(URI u) {
        if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost()==null ||
            u.getUserInfo()!=null || u.getPort()!=-1 || u.getRawFragment()!=null ||
            u.getRawQuery()!=null) return false;
        String host=u.getHost().toLowerCase(java.util.Locale.ROOT);
        String path=u.getRawPath();
        if(path==null || path.length()>1600 || path.contains(".."))return false;
        if(host.equals("v3-cinemeta.strem.io"))
            return path.matches("/meta/(movie|series)/tt[0-9]{5,12}[.]json") ||
                path.matches("/catalog/(movie|series)/top/search=[^/]+[.]json");
        if(host.equals("opensubtitles-v3.strem.io"))
            return path.matches("/subtitles/movie/tt[0-9]{5,12}[.]json") ||
                path.matches("/subtitles/series/tt[0-9]{5,12}:[1-9][0-9]{0,3}:[1-9][0-9]{0,3}/[*][.]json");
        return host.matches("subs[0-9]*[.]strem[.]io") &&
            path.matches("/en/download/[A-Za-z0-9._~%/-]+");
    }
    static WebResourceResponse intercept(WebResourceRequest request,String appHost) {
        Uri uri=request.getUrl();
        if(appHost==null || !"https".equalsIgnoreCase(uri.getScheme()) ||
            !appHost.equalsIgnoreCase(uri.getHost()) || !PATH.equals(uri.getPath()))return null;
        if(!"GET".equals(request.getMethod()))return reply(405,"Method Not Allowed",new byte[0]);
        try {
            String raw=uri.getQueryParameter("url");
            if(raw==null || raw.length()>2048)return reply(400,"Bad Request",new byte[0]);
            URI upstream=new URI(raw);
            if(!allowed(upstream))return reply(403,"Forbidden",new byte[0]);
            HttpURLConnection connection=(HttpURLConnection)upstream.toURL().openConnection();
            try {
                connection.setRequestMethod("GET");
                connection.setConnectTimeout(8000);
                connection.setReadTimeout(8000);
                connection.setInstanceFollowRedirects(false);
                connection.setRequestProperty("Accept","application/json,text/plain,*/*");
                if(connection.getResponseCode()!=200)return reply(502,"Bad Gateway",new byte[0]);
                try(InputStream input=connection.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                    byte[] buf=new byte[8192];int n;
                    while((n=input.read(buf))!=-1){
                        if(out.size()+n>MAX_BYTES)return reply(413,"Payload Too Large",new byte[0]);
                        out.write(buf,0,n);
                    }
                    return reply(200,"OK",out.toByteArray());
                }
            }finally{connection.disconnect();}
        }catch(Exception e){return reply(502,"Bad Gateway",new byte[0]);}
    }
    private static WebResourceResponse reply(int code,String reason,byte[] body){
        WebResourceResponse r=new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(body));
        r.setStatusCodeAndReasonPhrase(code,reason);
        r.setResponseHeaders(Collections.singletonMap("Cache-Control","no-store"));
        return r;
    }
}
