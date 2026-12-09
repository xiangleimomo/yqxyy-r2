package com.yqxyy.english;

import java.io.File;
import java.nio.file.Files;
import java.util.Arrays;

public final class R2DiskCacheTest {
    public static void main(String[] args) throws Exception {
        File root = Files.createTempDirectory("yqxyy-r2-cache-test").toFile();
        R2DiskCache cache = new R2DiskCache(root);
        try {
            byte[] json = "{\"lessons\":3}".getBytes("UTF-8");
            check(cache.put("/data/series-list.json", json, "application/json",
                "\"etag-1\"", "Fri, 04 Dec 2026 10:00:00 GMT", 1_000L),
                "JSON should be persisted");
            R2DiskCache.Entry entry = cache.get("/data/series-list.json", 2_000L);
            check(entry != null, "persisted JSON should be readable");
            check(entry.isFresh(2_000L), "new JSON should be fresh");
            check(Arrays.equals(entry.readBytes(), json), "cached bytes should match source");
            check("\"etag-1\"".equals(entry.etag), "ETag should be retained");
            check(!entry.isFresh(1_000L + R2DiskCache.JSON_TTL_MILLIS + 1),
                "JSON should become stale after its TTL");

            cache.touch("/data/series-list.json", 50_000L);
            entry = cache.get("/data/series-list.json", 50_001L);
            check(entry != null && entry.isFresh(50_001L),
                "304 revalidation should extend the freshness window");

            String mutable = "/data/public-catalog/v1/movies-kids.json";
            check(cache.put(mutable, json, "application/json", "\"etag-mutable\"", null, 51_000L),
                "mutable catalogue should retain bytes and validators");
            check(!cache.get(mutable, 51_000L).isFresh(51_000L),
                "public snapshots require native revalidation every request");
            check(R2DiskCache.isMutableCatalogue("/data/video-study/catalog-v2.json"),
                "formal study registry is mutable too");
            check(!R2DiskCache.isMutableCatalogue("/data/series-list.json"),
                "Little Fox retains its existing native cache TTL");

            byte[] image = new byte[]{1, 2, 3, 4, 5};
            check(cache.put("/data/covers/poster.webp", image, "image/webp",
                null, null, 60_000L), "cover image should be persisted");
            check(cache.get("/data/covers/poster.webp", 60_001L) != null,
                "cover image should be readable");
            check(!cache.get("/data/covers/poster.webp",
                60_000L + R2DiskCache.IMAGE_TTL_MILLIS + 1).isFresh(
                60_000L + R2DiskCache.IMAGE_TTL_MILLIS + 1),
                "image should become stale after its TTL");

            check(!R2DiskCache.isCacheablePath("/data/video/master.m3u8"),
                "HLS manifests must not be cached");
            check(!R2DiskCache.isCacheablePath("/data/video/segment.mp4"),
                "video segments must not be cached");
            check(!R2DiskCache.isCacheablePath("/data/subtitles/001.vtt"),
                "subtitle files must not be cached");
            check(!cache.put("/data/wrong.json", json, "text/plain",
                null, null, 70_000L), "incorrect MIME must not be cached");

            cache.clear();
            check(cache.entryCount() == 0 && cache.sizeBytes() == 0,
                "clear should remove cached files");

            // Catalogue JSON is protected while old images are evicted first.
            check(cache.put("/data/essential-catalogue.json", json, "application/json",
                null, null, 99_999L), "catalogue should be cached before images");

            // Fill the cache beyond its 150 MiB budget using individually
            // valid image entries and verify least-recently-used eviction.
            byte[] largeImage = new byte[R2DiskCache.MAX_IMAGE_ENTRY_BYTES];
            for (int i = 0; i < 13; i++) {
                check(cache.put("/data/covers/" + i + ".jpg", largeImage,
                    "image/jpeg", null, null, 100_000L + i),
                    "valid image should be cached: " + i);
            }
            check(cache.sizeBytes() <= R2DiskCache.MAX_TOTAL_BYTES,
                "total cache size must never exceed 150 MiB");
            check(cache.get("/data/essential-catalogue.json", 200_000L) != null,
                "catalogue JSON should be retained while old images are evicted");
            check(cache.get("/data/covers/0.jpg", 200_000L) == null,
                "least-recently-used image should be evicted first");
            check(cache.get("/data/covers/12.jpg", 200_000L) != null,
                "newest image should remain in cache");

            System.out.println("R2DiskCacheTest: OK");
        } finally {
            cache.clear();
            root.delete();
        }
    }

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }
}
