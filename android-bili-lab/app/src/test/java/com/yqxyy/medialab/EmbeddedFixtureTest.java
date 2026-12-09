package com.yqxyy.medialab;
import org.junit.Test;
import static org.junit.Assert.*;
public class EmbeddedFixtureTest {
    @Test public void usesExplicitPublicSampleAndIframe(){
        for(String media:new String[]{EmbeddedFixture.HLS,EmbeddedFixture.MP4}){
            String html=EmbeddedFixture.html(media);
            assertTrue(html.contains("id='fixture'"));
            assertTrue(html.contains("srcdoc="));
            assertTrue(html.contains(media));
            assertTrue(html.contains("b.onclick"));
        }
    }
    @Test(expected=IllegalArgumentException.class)
    public void disallowsUnknownMedia(){EmbeddedFixture.html("https://example.org/other.m3u8");}
}
