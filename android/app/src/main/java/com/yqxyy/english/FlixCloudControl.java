package com.yqxyy.english;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebView;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.LinkedHashSet;
import org.json.JSONObject;

/** Only the embedded, user-started HTML5 player; no native object or network access is exposed. */
final class FlixCloudControl {
    private FlixCloudControl() {}
    static void install(Context context, WebView web) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
        Uri app = Uri.parse(BuildConfig.APP_URL);
        if (!"https".equals(app.getScheme()) || app.getHost() == null) return;
        String origin = app.getScheme() + "://" + app.getAuthority();
        try {
            String policy = readAsset(context, "site/assets/video-study/embed-control-policy.js");
            String script = policy + "\n" + readAsset(context, "site/assets/video-study/flixcloud-control.js")
                .replace("\"__YQX_APP_ORIGIN__\"", JSONObject.quote(origin));
            WebViewCompat.addDocumentStartJavaScript(web, script, new LinkedHashSet<>(Arrays.asList(
                "https://flixcloud.cc",
                "https://111movies.net",
                "https://vidfast.vc",
                "https://vidlink.pro",
                "https://vidbolt.xyz",
                "https://www.2embed.cc",
                "https://vidsrc.mov",
                "https://vidsrc.fyi",
                "https://vidrock.net",
                "https://vidnest.streamy.org.uk",
                "https://mapple.fun",
                "https://player.vidzee.wtf",
                "https://embed.vidrift.net",
                "https://vidsrc.sh",
                "https://apiplayer.ru",
                "https://nontongo.win",
                "https://vaplayer.ru",
                "https://vidcore.org",
                "https://vixsrc.to",
                "https://embedbandit.com",
                "https://vidlux.xyz",
                "https://watch.embed-api.stream",
                "https://vidzen.fun",
                "https://cinextream.net",
                "https://yapgrid.com",
                "https://embedmaster.link",
                "https://web.screenscape.fun",
                "https://autoembed.me",
                "https://frembed.rest"
            )));
        } catch (Exception ignored) {
            // Older WebView or missing asset: existing public-protocol fallback remains active.
        }
    }
    private static String readAsset(Context context, String path) throws Exception {
        try (InputStream in = context.getAssets().open(path);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) != -1) {
                if (out.size() + n > 65536) throw new java.io.IOException("Script too large");
                out.write(buf, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
