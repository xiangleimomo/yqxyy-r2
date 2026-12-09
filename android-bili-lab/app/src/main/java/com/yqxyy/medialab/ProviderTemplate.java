package com.yqxyy.medialab;

import java.net.URI;

/** Resolve an administrator-supplied, authorized HTTPS embed template. */
public final class ProviderTemplate {
    private ProviderTemplate() {}
    private static boolean positive(String s) {
        if(s==null || !s.matches("[1-9][0-9]{0,9}")) return false;
        try { return Long.parseLong(s)<=Integer.MAX_VALUE; }
        catch(NumberFormatException e) { return false; }
    }
    public static String resolve(String template,String id,String season,String episode) {
        if(template==null || id==null || !positive(id.trim())) return null;
        String t=template.trim(), s=season==null?"":season.trim(), e=episode==null?"":episode.trim();
        if(t.length()>2048 || !t.contains("{tmdbId}")) return null;
        int authorityEnd=t.indexOf('/',8);
        if(!t.startsWith("https://") || authorityEnd<0 || t.substring(0,authorityEnd).contains("{")) return null;
        boolean tv=t.contains("{seasonNumber}") || t.contains("{episodeNumber}");
        if(tv && (!t.contains("{seasonNumber}") || !t.contains("{episodeNumber}") || !positive(s) || !positive(e))) return null;
        if(!tv && (!s.isEmpty() || !e.isEmpty())) return null;
        String url=t.replace("{tmdbId}",id.trim()).replace("{seasonNumber}",s).replace("{episodeNumber}",e);
        if(url.contains("{") || url.contains("}")) return null;
        URI u=MediaAddressPolicy.httpsUri(url);
        return u==null?null:url;
    }
}
