package com.yqxyy.medialab;
import org.junit.Test;
import static org.junit.Assert.*;
public class OfferPolicyTest {
 @Test public void acceptsExplicitMatchingPublicMedia(){
   assertTrue(OfferPolicy.accepts("MEDIALAB_AUTHORIZED_OFFER_V1",EmbeddedFixture.MP4,EmbeddedFixture.MP4,596,12));
 }
 @Test public void rejectsMissingAuthorityOrIdentity(){
   String t="MEDIALAB_AUTHORIZED_OFFER_V1",m=EmbeddedFixture.MP4;
   assertFalse(OfferPolicy.accepts("PLAYER_EVENT",m,m,596,12));
   assertFalse(OfferPolicy.accepts(t,m,EmbeddedFixture.HLS,596,12));
   assertFalse(OfferPolicy.accepts(t,"https://example.org/video.mp4","https://example.org/video.mp4",596,12));
   assertFalse(OfferPolicy.accepts(t,m,m,Double.NaN,12));
   assertFalse(OfferPolicy.accepts(t,m,m,596,597));
   assertFalse(OfferPolicy.accepts(t,null,m,596,12));
 }
}
