package com.yqxyy.english;

public final class R2PathPolicyTest {
    private static void expect(String path, boolean valid) {
        if (R2PathPolicy.allowed(path) != valid) {
            throw new AssertionError("R2 path policy disagrees for: " + path);
        }
    }
    public static void main(String[] args) {
        for (String path : new String[]{null, "", "/", "/index.html", "/js/app.js",
                "/css/style.css", "/assets/cover.png", "/source-lab/core.js",
                "/.netlify/functions/movie-backdrop", "/data", "/database/test.json"}) {
            if (R2PathPolicy.isR2Request(path))
                throw new AssertionError("Non-R2 request must fall through: " + path);
        }
        for (String path : new String[]{"/data/series-list.json", "/data/", "/data/../secret"}) {
            if (!R2PathPolicy.isR2Request(path))
                throw new AssertionError("R2 request must be checked: " + path);
        }
        expect("/data/series-list.json", true);
        expect("/data/s01/subtitles/001.vtt", true);
        expect("/data/%E4%B8%89%E5%9B%BD/episodes.json", true);
        expect("/data/movies/part-1/master.m3u8", true);
        expect("/data/", false);
        expect("/data//series.json", false);
        expect("/data/../secret", false);
        expect("/data/%2e%2e/secret", false);
        expect("/data/%2F..%2Fsecret", false);
        expect("/data/file%00.json", false);
        expect("/data/c%5ctoken", false);
        expect("/data/file?key=1", false);
        expect("/not-data/x.json", false);
        System.out.println("PASS: direct R2 path policy protects learning resource prefix.");
    }
}
