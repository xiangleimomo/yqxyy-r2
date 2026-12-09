package com.yqxyy.medialab;

import org.junit.Test;
import static org.junit.Assert.*;

public class MediaAddressPolicyTest {
    @Test public void recognizesActualMediaPaths() {
        assertEquals("HLS", MediaAddressPolicy.kind("https://example.com/live/main.m3u8?test=1"));
        assertEquals("MP4", MediaAddressPolicy.kind("https://example.com/clip.MP4"));
        assertNull(MediaAddressPolicy.kind("https://example.com/watch?name=movie.m3u8"));
        assertNull(MediaAddressPolicy.kind("https://example.com/main.m3u8/segment.ts"));
        assertNull(MediaAddressPolicy.kind("https://example.com/part.m4s"));
    }

    @Test public void restrictsToHttpsWithoutUserInfo() {
        assertNull(MediaAddressPolicy.httpsUri("http://example.com/clip.mp4"));
        assertNull(MediaAddressPolicy.httpsUri("https://user:secret@example.com/clip.mp4"));
        assertNull(MediaAddressPolicy.httpsUri("file:///clip.mp4"));
        assertNull(MediaAddressPolicy.httpsUri("https://example.com:8080/clip.mp4"));
        assertNull(MediaAddressPolicy.httpsUri("https:///clip.mp4"));
        assertNotNull(MediaAddressPolicy.httpsUri("https://example.com/watch#player"));
    }

    @Test public void displayDoesNotExposeQueryOrFragment() {
        assertEquals("example.com/main.m3u8", MediaAddressPolicy.display("https://example.com/main.m3u8?test=1#fragment"));
    }
}
