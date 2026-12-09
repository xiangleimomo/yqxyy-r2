package com.yqxyy.medialab;

import java.net.URI;
import java.util.Locale;

/** Classifies already visible HTTPS request URLs, not credentials or media bytes. */
public final class MediaAddressPolicy {
    private MediaAddressPolicy() {}

    public static URI httpsUri(String raw) {
        if (raw == null || raw.length() > 8192) return null;
        try {
            URI u = new URI(raw.trim());
            return "https".equalsIgnoreCase(u.getScheme()) && u.getHost() != null
                    && u.getRawUserInfo() == null && (u.getPort() == -1 || u.getPort() == 443) ? u : null;
        } catch (Exception e) { return null; }
    }

    public static String kind(String raw) {
        URI u = httpsUri(raw);
        if (u == null || u.getPath() == null) return null;
        String p = u.getPath().toLowerCase(Locale.ROOT);
        if (p.endsWith(".m3u8")) return "HLS";
        if (p.endsWith(".mp4")) return "MP4";
        return null;
    }

    public static String display(String raw) {
        URI u = httpsUri(raw);
        return u == null ? "" : u.getHost() + u.getRawPath();
    }
}
