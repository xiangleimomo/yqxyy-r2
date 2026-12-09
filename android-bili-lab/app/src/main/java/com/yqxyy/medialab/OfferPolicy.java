package com.yqxyy.medialab;

/** Explicit offer from the app-owned public test player, not inferred from requests. */
public final class OfferPolicy {
    private OfferPolicy(){}
    public static boolean accepts(String type,String expected,String url,double duration,double position){
        return "MEDIALAB_AUTHORIZED_OFFER_V1".equals(type)
            && (EmbeddedFixture.HLS.equals(expected)||EmbeddedFixture.MP4.equals(expected))
            && expected.equals(url) && MediaAddressPolicy.kind(url)!=null
            && Double.isFinite(duration)&&duration>0
            && Double.isFinite(position)&&position>=0&&position<=duration;
    }
}
