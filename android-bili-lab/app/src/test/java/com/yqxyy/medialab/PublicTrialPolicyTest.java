package com.yqxyy.medialab;
import org.junit.Test;
import static org.junit.Assert.*;
public class PublicTrialPolicyTest {
 @Test public void acceptsExactSampleWithoutDurationOrOffer(){
    assertTrue(PublicTrialPolicy.accepts(EmbeddedFixture.HLS,EmbeddedFixture.HLS));
    assertTrue(PublicTrialPolicy.accepts(EmbeddedFixture.MP4,EmbeddedFixture.MP4));
 }
 @Test public void rejectsOtherResources(){
    assertFalse(PublicTrialPolicy.accepts(EmbeddedFixture.HLS,EmbeddedFixture.MP4));
    assertFalse(PublicTrialPolicy.accepts(EmbeddedFixture.HLS,EmbeddedFixture.HLS+"?token=other"));
    assertFalse(PublicTrialPolicy.accepts("https://example.org/movie.m3u8","https://example.org/movie.m3u8"));
    assertFalse(PublicTrialPolicy.accepts(null,EmbeddedFixture.MP4));
    assertFalse(PublicTrialPolicy.accepts(EmbeddedFixture.MP4,null));
 }
}
