package com.yqxyy.medialab;
import java.util.List;
public final class CandidatePolicy {
    private CandidatePolicy() {}
    public static boolean matches(long duration,long target,boolean video) {
        if(!video || duration<=0 || target<=0) return false;
        long tolerance=Math.max(15000,Math.min(90000,target/50));
        return Math.abs(duration-target)<=tolerance;
    }
    public static String unique(List<String> matches,boolean incomplete) {
        return !incomplete && matches.size()==1 ? matches.get(0) : null;
    }
}
