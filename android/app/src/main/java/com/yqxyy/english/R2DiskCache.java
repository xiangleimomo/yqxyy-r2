package com.yqxyy.english;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Properties;

/**
 * Bounded, persistent cache for public R2 catalogue JSON and image assets.
 * It deliberately excludes video/audio streams, HLS manifests, subtitles,
 * account data and all Supabase responses.
 */
final class R2DiskCache {
    static final long MAX_TOTAL_BYTES = 150L * 1024L * 1024L;
    static final int MAX_JSON_ENTRY_BYTES = 8 * 1024 * 1024;
    static final int MAX_IMAGE_ENTRY_BYTES = 12 * 1024 * 1024;
    static final long JSON_TTL_MILLIS = 10L * 60L * 1000L;
    static final long IMAGE_TTL_MILLIS = 30L * 24L * 60L * 60L * 1000L;

    private final File directory;

    R2DiskCache(File directory) {
        this.directory = directory;
    }

    static boolean isCacheablePath(String path) {
        if (path == null) return false;
        String lower = path.toLowerCase(java.util.Locale.ROOT);
        return lower.endsWith(".json") || isImagePath(lower);
    }

    static boolean isImagePath(String lowerPath) {
        return lowerPath != null && (lowerPath.endsWith(".jpg") ||
            lowerPath.endsWith(".jpeg") || lowerPath.endsWith(".png") ||
            lowerPath.endsWith(".webp") || lowerPath.endsWith(".gif") ||
            lowerPath.endsWith(".avif") || lowerPath.endsWith(".svg"));
    }

    static int maxEntryBytes(String path) {
        return isImagePath(path == null ? null : path.toLowerCase(java.util.Locale.ROOT))
            ? MAX_IMAGE_ENTRY_BYTES : MAX_JSON_ENTRY_BYTES;
    }

    // Mutable publication manifests have their own browser-level short cache.
    // Revalidate every native request to avoid stacking a ten-minute TTL on it.
    static boolean isMutableCatalogue(String path) {
        if (path == null) return false;
        return (path.startsWith("/data/public-catalog/v1/") && path.endsWith(".json")) ||
            "/data/reading/v2/index.json".equals(path) || "/data/announcements/v1/index.json".equals(path) || "/data/movie-library/v2/index.json".equals(path) || "/data/video-study/catalog-v2.json".equals(path) || (path.startsWith("/data/video-study/movie-tracks/") && path.endsWith("/bundle.json"));
    }

    static long ttlMillis(String path) {
        if (isMutableCatalogue(path)) return 0L;
        return isImagePath(path == null ? null : path.toLowerCase(java.util.Locale.ROOT))
            ? IMAGE_TTL_MILLIS : JSON_TTL_MILLIS;
    }

    synchronized Entry get(String key, long nowMillis) {
        if (key == null || !isCacheablePath(key)) return null;
        String id = idFor(key);
        File body = new File(directory, id + ".bin");
        File metadata = new File(directory, id + ".meta");
        if (!body.isFile() || !metadata.isFile()) {
            deletePair(body, metadata);
            return null;
        }
        try {
            Properties properties = readProperties(metadata);
            if (!key.equals(properties.getProperty("key"))) {
                deletePair(body, metadata);
                return null;
            }
            String mime = properties.getProperty("mime", "");
            long fetchedAt = Long.parseLong(properties.getProperty("fetchedAt", "0"));
            String etag = emptyToNull(properties.getProperty("etag"));
            String lastModified = emptyToNull(properties.getProperty("lastModified"));
            if (body.length() <= 0 || body.length() > maxEntryBytes(key)) {
                deletePair(body, metadata);
                return null;
            }
            body.setLastModified(nowMillis);
            return new Entry(key, body, mime, etag, lastModified, fetchedAt);
        } catch (Exception error) {
            deletePair(body, metadata);
            return null;
        }
    }

    synchronized boolean put(String key, byte[] body, String mime,
                             String etag, String lastModified, long nowMillis) {
        if (key == null || body == null || body.length == 0 ||
            !isCacheablePath(key) || body.length > maxEntryBytes(key) ||
            !matchesMime(key, mime)) return false;
        if (!directory.exists() && !directory.mkdirs()) return false;

        String id = idFor(key);
        File targetBody = new File(directory, id + ".bin");
        File targetMeta = new File(directory, id + ".meta");
        File tempBody = new File(directory, id + ".tmp");
        File tempMeta = new File(directory, id + ".meta.tmp");
        deletePair(targetBody, targetMeta);
        if (!evictUntilFits(body.length)) return false;

        Properties properties = new Properties();
        properties.setProperty("key", key);
        properties.setProperty("mime", mime);
        properties.setProperty("fetchedAt", Long.toString(nowMillis));
        if (etag != null && !etag.isEmpty()) properties.setProperty("etag", etag);
        if (lastModified != null && !lastModified.isEmpty())
            properties.setProperty("lastModified", lastModified);

        try {
            try (FileOutputStream output = new FileOutputStream(tempBody)) {
                output.write(body);
                output.getFD().sync();
            }
            try (FileOutputStream output = new FileOutputStream(tempMeta)) {
                properties.store(output, "YQXYY R2 cache");
                output.getFD().sync();
            }
            if (!tempBody.renameTo(targetBody) || !tempMeta.renameTo(targetMeta)) {
                deletePair(targetBody, targetMeta);
                tempBody.delete();
                tempMeta.delete();
                return false;
            }
            targetBody.setLastModified(nowMillis);
            return true;
        } catch (IOException error) {
            tempBody.delete();
            tempMeta.delete();
            deletePair(targetBody, targetMeta);
            return false;
        }
    }

    synchronized void touch(String key, long nowMillis) {
        if (key == null) return;
        String id = idFor(key);
        File body = new File(directory, id + ".bin");
        File metadata = new File(directory, id + ".meta");
        if (!body.isFile() || !metadata.isFile()) return;
        try {
            Properties properties = readProperties(metadata);
            if (!key.equals(properties.getProperty("key"))) return;
            properties.setProperty("fetchedAt", Long.toString(nowMillis));
            File temp = new File(directory, id + ".meta.tmp");
            try (FileOutputStream output = new FileOutputStream(temp)) {
                properties.store(output, "YQXYY R2 cache");
                output.getFD().sync();
            }
            File backup = new File(directory, id + ".meta.bak");
            if (backup.exists()) backup.delete();
            if (metadata.exists() && !metadata.renameTo(backup)) {
                temp.delete();
                return;
            }
            if (!temp.renameTo(metadata)) {
                if (backup.exists()) backup.renameTo(metadata);
                temp.delete();
                return;
            }
            if (backup.exists()) backup.delete();
            body.setLastModified(nowMillis);
        } catch (IOException ignored) {
            // The body remains usable even if its freshness timestamp cannot update.
        }
    }

    synchronized long sizeBytes() {
        long total = 0;
        File[] files = directory.listFiles((dir, name) -> name.endsWith(".bin"));
        if (files != null) for (File file : files) total += file.length();
        return total;
    }

    synchronized int entryCount() {
        File[] files = directory.listFiles((dir, name) -> name.endsWith(".bin"));
        return files == null ? 0 : files.length;
    }

    synchronized void clear() {
        File[] files = directory.listFiles();
        if (files != null) for (File file : files) file.delete();
    }

    private boolean evictUntilFits(long incomingBytes) {
        List<File> entries = new ArrayList<>();
        File[] files = directory.listFiles((dir, name) -> name.endsWith(".bin"));
        if (files != null) Collections.addAll(entries, files);
        long total = 0;
        for (File file : entries) total += file.length();
        if (incomingBytes > MAX_TOTAL_BYTES) return false;
        entries.sort((left, right) -> {
            boolean leftImage = isImageCacheFile(left);
            boolean rightImage = isImageCacheFile(right);
            if (leftImage != rightImage) return leftImage ? -1 : 1;
            return Long.compare(left.lastModified(), right.lastModified());
        });
        for (File file : entries) {
            if (total + incomingBytes <= MAX_TOTAL_BYTES) break;
            String name = file.getName();
            String id = name.substring(0, name.length() - 4);
            File metadata = new File(directory, id + ".meta");
            long bytes = file.length();
            deletePair(file, metadata);
            total -= bytes;
        }
        return total + incomingBytes <= MAX_TOTAL_BYTES;
    }

    private boolean isImageCacheFile(File body) {
        String name = body.getName();
        String id = name.substring(0, name.length() - 4);
        File metadata = new File(directory, id + ".meta");
        try {
            String key = readProperties(metadata).getProperty("key", "");
            return isImagePath(key.toLowerCase(java.util.Locale.ROOT));
        } catch (Exception ignored) {
            return false;
        }
    }

    private static boolean matchesMime(String key, String mime) {
        if (mime == null) return false;
        String lower = key.toLowerCase(java.util.Locale.ROOT);
        if (lower.endsWith(".json")) return "application/json".equals(mime);
        return isImagePath(lower) && mime.startsWith("image/");
    }

    private static Properties readProperties(File file) throws IOException {
        Properties properties = new Properties();
        try (FileInputStream input = new FileInputStream(file)) {
            properties.load(input);
        }
        return properties;
    }

    private static String idFor(String key) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest(key.getBytes(StandardCharsets.UTF_8));
            StringBuilder result = new StringBuilder(digest.length * 2);
            for (byte value : digest) result.append(String.format("%02x", value & 0xff));
            return result.toString();
        } catch (Exception impossible) {
            throw new IllegalStateException("SHA-256 is unavailable", impossible);
        }
    }

    private static String emptyToNull(String value) {
        return value == null || value.isEmpty() ? null : value;
    }

    private static void deletePair(File body, File metadata) {
        if (body != null && body.exists()) body.delete();
        if (metadata != null && metadata.exists()) metadata.delete();
    }

    static final class Entry {
        final String key;
        final File body;
        final String mime;
        final String etag;
        final String lastModified;
        final long fetchedAtMillis;

        Entry(String key, File body, String mime, String etag,
              String lastModified, long fetchedAtMillis) {
            this.key = key;
            this.body = body;
            this.mime = mime;
            this.etag = etag;
            this.lastModified = lastModified;
            this.fetchedAtMillis = fetchedAtMillis;
        }

        boolean isFresh(long nowMillis) {
            return nowMillis < fetchedAtMillis + ttlMillis(key);
        }

        java.io.InputStream openStream() throws IOException {
            return new FileInputStream(body);
        }

        byte[] readBytes() throws IOException {
            try (FileInputStream input = new FileInputStream(body);
                 ByteArrayOutputStream output = new ByteArrayOutputStream((int) body.length())) {
                byte[] buffer = new byte[8192];
                int amount;
                while ((amount = input.read(buffer)) != -1) output.write(buffer, 0, amount);
                return output.toByteArray();
            }
        }

        long sizeBytes() { return body.length(); }
    }
}
