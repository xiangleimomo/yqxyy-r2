package com.yqxyy.medialab;

/** Automatic direct trial is scoped to the selected public sample. No credentials,
 * unknown third-party URL, playlist segment or alternate title is replayed. */
public final class PublicTrialPolicy {
    private PublicTrialPolicy(){}
    public static boolean accepts(String selected,String observed){
        return (EmbeddedFixture.HLS.equals(selected)||EmbeddedFixture.MP4.equals(selected))
            && selected.equals(observed) && MediaAddressPolicy.kind(observed)!=null;
    }
}
