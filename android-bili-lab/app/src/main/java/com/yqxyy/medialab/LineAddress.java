package com.yqxyy.medialab;
/** Resolves only user-supplied authorized templates, not provider endpoints. */
public final class LineAddress {
 private LineAddress(){}
 public static String resolve(String raw,int tmdb){
    if(raw==null||tmdb<=0)return null;
    String result=raw.trim().replace("{tmdbId}",Integer.toString(tmdb));
    if(result.contains("{")||result.contains("}")||MediaAddressPolicy.httpsUri(result)==null)return null;
    return result;
 }
 public static String embedHtml(String url){
    if(MediaAddressPolicy.httpsUri(url)==null||MediaAddressPolicy.kind(url)!=null)throw new IllegalArgumentException("Expected HTTPS embed page");
    String safe=url.replace("&","&amp;").replace("\"","&quot;").replace("<","&lt;").replace(">","&gt;");
    return "<!doctype html><html><meta name='viewport' content='width=device-width,initial-scale=1'><body style='margin:0;background:#111'><iframe title='Authorized embedded player' src=\""+safe+"\" allow='autoplay; fullscreen; encrypted-media; picture-in-picture' allowfullscreen referrerpolicy='strict-origin-when-cross-origin' sandbox='allow-scripts allow-same-origin allow-presentation' style='border:0;width:100vw;height:100vh'></iframe></body></html>";
 }
}
