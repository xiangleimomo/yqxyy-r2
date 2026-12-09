package com.yqxyy.medialab;
import java.util.Set;
public final class HandoffPolicy {
    private HandoffPolicy(){}
    public static boolean canIdentify(String url,Set<String> observed,double duration,double position) {
        return MediaAddressPolicy.kind(url)!=null && observed.contains(url)
            && Double.isFinite(duration) && duration>0 && Double.isFinite(position)
            && position>=0 && position<=duration;
    }
    public static boolean durationMatches(long nativeMs,double webSeconds) {
        if(nativeMs<=0 || !Double.isFinite(webSeconds) || webSeconds<=0) return false;
        return Math.abs(nativeMs-webSeconds*1000)<=1500;
    }
}
