package com.yqxyy.english;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * APK-owned read-only R2 proxy. Public catalogue JSON and image assets use a
 * bounded disk cache; HLS, video, audio and subtitle requests remain streaming.
 */
final class R2PublicDataProxy {
    private static final Set<String> REFRESHING = ConcurrentHashMap.newKeySet();
    private static final ExecutorService REFRESH_EXECUTOR = Executors.newFixedThreadPool(2, task -> {
        Thread thread = new Thread(task, "yqxyy-r2-cache-refresh");
        thread.setDaemon(true);
        return thread;
    });

    private R2PublicDataProxy() {}

    static WebResourceResponse intercept(WebResourceRequest request, String appHost,
                                         R2DiskCache diskCache) {
        if (request == null || appHost == null) return null;
        Uri uri = request.getUrl();
        if (!"https".equalsIgnoreCase(uri.getScheme()) ||
            !appHost.equalsIgnoreCase(uri.getHost())) return null;
        String path = uri.getEncodedPath();
        // Versioned public artwork migrated out of the APK. Original website path
        // remains a compatibility fallback if the new object is not available.
        boolean artwork = path != null &&
            (path.startsWith("/assets/covers/") || path.startsWith("/shiguang/assets/reference/")) &&
            path.toLowerCase(java.util.Locale.ROOT).matches(".*\\\\.(png|jpe?g|webp)$") &&
            "GET".equalsIgnoreCase(request.getMethod());
        if (artwork) path = "/data/app-assets/v1" + path + ".webp";
        // Only /data/ belongs to R2. Homepage, bundled scripts, CSS and APIs must fall through.
        if (!R2PathPolicy.isR2Request(path)) return null;
        if (!R2PathPolicy.allowed(path)) return failure(400, "Invalid R2 object path");
        String method = request.getMethod();
        if (!"GET".equalsIgnoreCase(method) && !"HEAD".equalsIgnoreCase(method))
            return failure(405, "Read only");

        String rangeHeader = request.getRequestHeaders().get("Range");
        boolean cacheable = diskCache != null && "GET".equalsIgnoreCase(method) &&
            (rangeHeader == null || rangeHeader.isEmpty()) && R2DiskCache.isCacheablePath(path);

        if (cacheable) {
            long now = System.currentTimeMillis();
            R2DiskCache.Entry cached = diskCache.get(path, now);
            if (cached != null) {
                if (cached.isFresh(now)) return cachedResponse(cached);
                if (R2DiskCache.isImagePath(path.toLowerCase(java.util.Locale.ROOT))) {
                    scheduleImageRefresh(path, diskCache, cached);
                    return cachedResponse(cached);
                }
                // Small catalogue JSON is synchronously revalidated after its
                // short TTL, so newly published lessons appear on this launch.
                return fetch(request, path, diskCache, cached, true);
            }
        }
        WebResourceResponse result = fetch(request, path, diskCache, null, cacheable);
        if (artwork && result != null && result.getStatusCode() >= 400) {
            try { if (result.getData() != null) result.getData().close(); } catch (IOException ignored) {}
            return null;
        }
        return result;
    }

    private static WebResourceResponse fetch(WebResourceRequest request, String path,
            R2DiskCache diskCache, R2DiskCache.Entry cached, boolean cacheable) {
        HttpURLConnection connection = null;
        try {
            String base = BuildConfig.R2_DATA_ORIGIN;
            URL url = new URL(base + path);
            connection = (HttpURLConnection) url.openConnection();
            connection.setRequestMethod(request.getMethod());
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(30000);
            connection.setRequestProperty("Accept-Encoding", "identity");
            if (cached != null) addValidators(connection, cached);
            for (String header : new String[]{"Range", "If-Range"}) {
                String value = request.getRequestHeaders().get(header);
                if (value != null && value.length() <= 180)
                    connection.setRequestProperty(header, value);
            }

            int status = connection.getResponseCode();
            if (status == HttpURLConnection.HTTP_NOT_MODIFIED && cached != null) {
                connection.disconnect();
                connection = null;
                diskCache.touch(path, System.currentTimeMillis());
                R2DiskCache.Entry updated = diskCache.get(path, System.currentTimeMillis());
                return updated == null ? cachedResponse(cached) : cachedResponse(updated);
            }
            if (status != HttpURLConnection.HTTP_OK && status != HttpURLConnection.HTTP_PARTIAL) {
                connection.disconnect();
                connection = null;
                if (cached != null && status >= 500 && !R2DiskCache.isMutableCatalogue(path)) return cachedResponse(cached);
                return failure(status == 404 ? 404 : status == 416 ? 416 : 503,
                    status == 404 ? "R2 object not found" : "R2 temporarily unavailable");
            }

            String type = mime(path, connection.getContentType());
            long contentLength = connection.getContentLengthLong();
            String etag = connection.getHeaderField("ETag");
            String lastModified = connection.getHeaderField("Last-Modified");

            if (cacheable && status == HttpURLConnection.HTTP_OK &&
                    matchesCacheMime(path, type) &&
                    (contentLength < 0 || contentLength <= R2DiskCache.maxEntryBytes(path))) {
                InputStream source = connection.getInputStream();
                CacheRead read = readBounded(source, R2DiskCache.maxEntryBytes(path));
                if (read.body != null) {
                    source.close();
                    connection.disconnect();
                    connection = null;
                    boolean stored = diskCache.put(path, read.body, type, etag, lastModified,
                        System.currentTimeMillis());
                    if (stored) {
                        R2DiskCache.Entry entry = diskCache.get(path, System.currentTimeMillis());
                        if (entry != null) return cachedResponse(entry);
                    }
                    return bodyResponse(read.body, type);
                }
                final HttpURLConnection openConnection = connection;
                InputStream stream = closeConnectionOnClose(read.stream, openConnection);
                connection = null;
                return streamedResponse(type, stream, status, contentLength, openConnection);
            }

            InputStream stream;
            if ("HEAD".equalsIgnoreCase(request.getMethod())) {
                stream = new ByteArrayInputStream(new byte[0]);
                connection.disconnect();
                connection = null;
            } else {
                final HttpURLConnection openConnection = connection;
                stream = closeConnectionOnClose(connection.getInputStream(), openConnection);
            }
            long responseLength = connection == null ? -1 : connection.getContentLengthLong();
            return streamedResponse(type, stream, status, responseLength, connection);
        } catch (Exception error) {
            if (connection != null) connection.disconnect();
            if (cached != null && !R2DiskCache.isMutableCatalogue(path)) return cachedResponse(cached);
            return failure(503, "R2 unavailable");
        }
    }

    private static void scheduleImageRefresh(String path, R2DiskCache diskCache,
                                             R2DiskCache.Entry cached) {
        if (!REFRESHING.add(path)) return;
        REFRESH_EXECUTOR.execute(() -> {
            HttpURLConnection connection = null;
            try {
                URL url = new URL(BuildConfig.R2_DATA_ORIGIN + path);
                connection = (HttpURLConnection) url.openConnection();
                connection.setRequestMethod("GET");
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(8000);
                connection.setReadTimeout(12000);
                connection.setRequestProperty("Accept-Encoding", "identity");
                addValidators(connection, cached);

                int status = connection.getResponseCode();
                if (status == HttpURLConnection.HTTP_NOT_MODIFIED) {
                    diskCache.touch(path, System.currentTimeMillis());
                    return;
                }
                if (status != HttpURLConnection.HTTP_OK) return;

                String type = mime(path, connection.getContentType());
                long length = connection.getContentLengthLong();
                if (!matchesCacheMime(path, type) ||
                        (length >= 0 && length > R2DiskCache.maxEntryBytes(path))) return;

                try (InputStream source = connection.getInputStream()) {
                    CacheRead read = readBounded(source, R2DiskCache.maxEntryBytes(path));
                    if (read.body != null) {
                        diskCache.put(path, read.body, type,
                            connection.getHeaderField("ETag"),
                            connection.getHeaderField("Last-Modified"),
                            System.currentTimeMillis());
                    } else if (read.stream != null) {
                        read.stream.close();
                    }
                }
            } catch (Exception ignored) {
                // Keep the previous image available if a background refresh fails.
            } finally {
                if (connection != null) connection.disconnect();
                REFRESHING.remove(path);
            }
        });
    }

    private static void addValidators(HttpURLConnection connection, R2DiskCache.Entry cached) {
        if (cached.etag != null) connection.setRequestProperty("If-None-Match", cached.etag);
        if (cached.lastModified != null)
            connection.setRequestProperty("If-Modified-Since", cached.lastModified);
    }

    private static boolean matchesCacheMime(String path, String type) {
        if (path.toLowerCase(java.util.Locale.ROOT).endsWith(".json"))
            return "application/json".equals(type);
        return type.startsWith("image/");
    }

    private static CacheRead readBounded(InputStream source, int maxBytes) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream(Math.min(maxBytes, 8192));
        byte[] buffer = new byte[8192];
        int amount;
        while ((amount = source.read(buffer)) != -1) {
            if (output.size() + amount > maxBytes) {
                int remaining = maxBytes - output.size();
                if (remaining > 0) output.write(buffer, 0, remaining);
                InputStream combined = new java.io.SequenceInputStream(
                    new ByteArrayInputStream(output.toByteArray()),
                    new java.io.SequenceInputStream(
                        new ByteArrayInputStream(buffer, remaining, amount - remaining), source));
                return new CacheRead(null, combined);
            }
            output.write(buffer, 0, amount);
        }
        return new CacheRead(output.toByteArray(), null);
    }

    private static InputStream closeConnectionOnClose(InputStream input,
                                                        HttpURLConnection connection) {
        return new FilterInputStream(input) {
            @Override public void close() throws IOException {
                try { super.close(); }
                finally { connection.disconnect(); }
            }
        };
    }

    private static WebResourceResponse cachedResponse(R2DiskCache.Entry entry) {
        try {
            WebResourceResponse response = new WebResourceResponse(entry.mime,
                entry.mime.startsWith("text/") || "application/json".equals(entry.mime)
                    ? "UTF-8" : null, entry.openStream());
            response.setStatusCodeAndReasonPhrase(200, "OK");
            Map<String, String> headers = new LinkedHashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("Content-Length", Long.toString(entry.sizeBytes()));
            headers.put("X-Content-Type-Options", "nosniff");
            if (entry.etag != null) headers.put("ETag", entry.etag);
            if (entry.lastModified != null) headers.put("Last-Modified", entry.lastModified);
            response.setResponseHeaders(headers);
            return response;
        } catch (IOException error) {
            return failure(503, "Cached R2 asset unavailable");
        }
    }

    private static WebResourceResponse bodyResponse(byte[] body, String type) {
        WebResourceResponse response = new WebResourceResponse(type,
            type.startsWith("text/") || "application/json".equals(type) ? "UTF-8" : null,
            new ByteArrayInputStream(body));
        response.setStatusCodeAndReasonPhrase(200, "OK");
        response.setResponseHeaders(java.util.Collections.singletonMap("Cache-Control", "no-store"));
        return response;
    }

    private static WebResourceResponse streamedResponse(
            String type, InputStream stream, int status, long contentLength,
            HttpURLConnection connection) {
        WebResourceResponse response = new WebResourceResponse(
            type, type.startsWith("text/") || "application/json".equals(type) ? "UTF-8" : null, stream);
        response.setStatusCodeAndReasonPhrase(status,
            status == 206 ? "Partial Content" : "OK");
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        if (contentLength >= 0) headers.put("Content-Length", Long.toString(contentLength));
        if (connection != null) for (String header : new String[]{"Content-Range", "Accept-Ranges",
                "ETag", "Last-Modified"}) {
            String value = connection.getHeaderField(header);
            if (value != null) headers.put(header, value);
        }
        response.setResponseHeaders(headers);
        return response;
    }

    static String mime(String path, String supplied) {
        String lower = path.toLowerCase(java.util.Locale.ROOT);
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".vtt")) return "text/vtt";
        if (lower.endsWith(".m3u8")) return "application/vnd.apple.mpegurl";
        if (lower.endsWith(".xml")) return "application/xml";
        if (lower.endsWith(".pdf")) return "application/pdf";
        if (lower.endsWith(".mp4")) return "video/mp4";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".avif")) return "image/avif";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (supplied != null) {
            String value = supplied.split(";", 2)[0].trim().toLowerCase(java.util.Locale.ROOT);
            if (!value.isEmpty() && value.indexOf('/') > 0) return value;
        }
        return "application/octet-stream";
    }

    private static WebResourceResponse failure(int status, String message) {
        WebResourceResponse response = new WebResourceResponse("text/plain", "UTF-8",
            new ByteArrayInputStream(message.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        String reason = status == 400 ? "Bad Request" : status == 404 ? "Not Found" :
            status == 405 ? "Method Not Allowed" : status == 416 ? "Range Not Satisfiable" :
            "Service Unavailable";
        response.setStatusCodeAndReasonPhrase(status, reason);
        response.setResponseHeaders(java.util.Collections.singletonMap("Cache-Control", "no-store"));
        return response;
    }

    private static final class CacheRead {
        final byte[] body;
        final InputStream stream;
        CacheRead(byte[] body, InputStream stream) {
            this.body = body;
            this.stream = stream;
        }
    }
}
