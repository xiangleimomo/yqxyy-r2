package com.yqxyy.english;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebView;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import org.json.JSONObject;

/** Only the embedded, user-started HTML5 player; no native object or network access is exposed. */
final class FlixCloudControl {
    private FlixCloudControl() {}
    static void install(Context context, WebView web) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
        Uri app = Uri.parse(BuildConfig.APP_URL);
        if (!"https".equals(app.getScheme()) || app.getHost() == null) return;
        String origin = app.getScheme() + "://" + app.getAuthority();
        try (InputStream in = context.getAssets().open("site/assets/video-study/flixcloud-control.js");
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) != -1) {
                if (out.size() + n > 65536) return;
                out.write(buf, 0, n);
            }
            String script = new String(out.toByteArray(), StandardCharsets.UTF_8)
                .replace("\"__YQX_APP_ORIGIN__\"", JSONObject.quote(origin));
            WebViewCompat.addDocumentStartJavaScript(web, script,
                Collections.singleton("https://flixcloud.cc"));
        } catch (Exception ignored) {
            // Older WebView or missing asset: existing public-protocol fallback remains active.
        }
    }
}
