package com.yqxyy.medialab;

import org.junit.Test;
import static org.junit.Assert.*;

public class ProviderTemplateTest {
    @Test public void movie() {
        assertEquals("https://example.org/embed/movie/123",ProviderTemplate.resolve("https://example.org/embed/movie/{tmdbId}","123","",""));
    }
    @Test public void episode() {
        assertEquals("https://example.org/embed/tv/123/2/5",ProviderTemplate.resolve("https://example.org/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}","123","2","5"));
    }
    @Test public void invalidInputs() {
        assertNull(ProviderTemplate.resolve("http://example.org/{tmdbId}","123","",""));
        assertNull(ProviderTemplate.resolve("https://{tmdbId}.example.org/movie","123","",""));
        assertNull(ProviderTemplate.resolve("https://example.org/{tmdbId}","0","",""));
        assertNull(ProviderTemplate.resolve("https://example.org/{tmdbId}/{seasonNumber}/{episodeNumber}","123","2",""));
        assertNull(ProviderTemplate.resolve("https://example.org/{tmdbId}/{unknown}","123","",""));
        assertNull(ProviderTemplate.resolve("https://example.org/{tmdbId}","123","2","5"));
    }
}
