package com.yqxyy.english;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;

/** Ephemeral, per-embed-session observations. No persistence or networking. */
final class MovieLabCandidates {
    private String session="";
    private final LinkedHashSet<String> addresses=new LinkedHashSet<>();
    synchronized String current(){return session;}
    synchronized boolean begin(String next){
        if(next==null)next="";
        if(session.equals(next))return false;
        session=next;addresses.clear();return true;
    }
    synchronized boolean add(String expected,String raw){
        return !session.isEmpty()&&session.equals(expected)&&MovieLabPolicy.kind(raw)!=null
            &&addresses.size()<30&&addresses.add(raw);
    }
    synchronized List<String> snapshot(String expected){
        return session.equals(expected)?new ArrayList<>(addresses):new ArrayList<>();
    }
    synchronized boolean contains(String expected,String raw){
        return !session.isEmpty()&&session.equals(expected)&&addresses.contains(raw);
    }
}
