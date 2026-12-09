package com.yqxyy.medialab;

import java.net.URI;
import java.util.Objects;

/** Tracks first-party route, generation and outer player mode, not iframe internals. */
public final class LineSession {
    private volatile long epoch;
    private String route="",mode="idle",host="";
    private long revision=-1;
    public long epoch(){return epoch;}
    public String mode(){return mode;}
    public String host(){return host;}
    public void reset(){route="";revision=-1;mode="idle";host="";epoch++;}
    public boolean update(String r,long rev,String m,String h){
        String nextMode="embed".equals(m)?"embed":"direct".equals(m)?"direct":"idle";
        String nextHost="embed".equals(nextMode)&&h!=null&&h.matches("[A-Za-z0-9.-]{1,253}")?h:"";
        if(Objects.equals(route,r)&&revision==rev&&mode.equals(nextMode)&&host.equals(nextHost))return false;
        route=r;revision=rev;mode=nextMode;host=nextHost;epoch++;return true;
    }
    public static boolean isClassroom(String raw){
        URI u=MediaAddressPolicy.httpsUri(raw);
        return u!=null && "yqxxyy.netlify.app".equalsIgnoreCase(u.getHost());
    }
}
