package com.yqxyy.english;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;

final class BookPdfSourcePolicy {
    private static final Pattern PATH=Pattern.compile("^/book-download/([a-z0-9-]{1,100})\\.pdf$");
    private static final Pattern OFFICIAL=Pattern.compile("^littlefox-c([0-9]{7})$");
    static String id(String path) {
        java.util.regex.Matcher m=PATH.matcher(path==null?"":path);
        return m.matches()?m.group(1):null;
    }
    static String official(String id) {
        java.util.regex.Matcher m=OFFICIAL.matcher(id==null?"":id);
        return m.matches()?"https://res.littlefox.com/en/supplement/load_pdf/C"+m.group(1):null;
    }
    static boolean pone(String url) { return url!=null&&url.matches("^https://u\\.pone\\.rs/[A-Za-z0-9]+\\.pdf$"); }
    static boolean redirectAllowed(String url,boolean official) {
        try {
            URI u=URI.create(url);
            String h=u.getHost(),p=u.getRawPath();
            if (!"https".equals(u.getScheme())||h==null||u.getUserInfo()!=null||u.getPort()!=-1||u.getRawFragment()!=null||p==null||p.isEmpty()) return false;
            // Only the original trusted file service / official publisher family.
            return official?(h.equals("littlefox.com")||h.endsWith(".littlefox.com")):pone(url);
        } catch (RuntimeException e) { return false; }
    }
    static boolean pdf(byte[] prefix,int count) {
        return new String(prefix,0,Math.max(0,Math.min(count,prefix.length)),StandardCharsets.ISO_8859_1).contains("%PDF-");
    }
}
