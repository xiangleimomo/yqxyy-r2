package com.yqxyy.medialab;
/** Snapshot of the project's source-lab/streamjuju-test.html labels; no fabricated endpoints. */
public final class ProviderRoster {
    private ProviderRoster(){}
    public static final int TMDB=671;
    public static final String[] IDS={"111moviesnet","vidfast","vidlink","vidbolt","2embed","vidsrcmov","vidsrcfyi","vidup","vidrock","vidnest","multiembed","mappletv","moviesapi","vidzee","vidrift","vidsrcsh","vidsrcsu","vidsrcbuzz","apiplayer","nontongo","vidapixyz","vidapiru","vidcoreorg","vidcoreio","vixsrc","embedbandit","vidlux","vidspark","embedapi","vidzen","cinextream","yapgrid","net79","embedmaster","screenscape","rivestream","autoembed","megaembed","frembed","vip"};
    public static final String[] NAMES={"111Movies.net","VidFast","VidLink","VidBolt","2Embed","vidsrc.mov","VidSrc.fyi","VidUp","VidRock","Vidnest","MultiEmbed","MappleTV","MoviesAPI","VidZee","VidRift","VidSrc.sh","VidSrc.su","VidSrc.buzz","APIPlayer","NontonGo","VidAPI.xyz","VidAPI.ru","VidCore.org","VidCore.io","VixSrc (Italian)","EmbedBandit","VidLux","VidSpark","Embed-API","VidZen","Cinextream","YapGrid","Net79","EmbedMaster","Screenscape","RiveStream","AutoEmbed","MegaEmbed","Frembed (French)","VIP (No ADS)"};
    public static final boolean[] EMBED={true,true,true,true,true,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false};

    /** Existing source-lab direct iframe entries and main Android provider entries.
     * Others remain aggregate navigation, not independently verified iframe formats. */
    public static boolean isDirectPreset(int index){
        if(index<0||index>=IDS.length)return false;
        switch(IDS[index]){
            case "111moviesnet":case "vidfast":case "vidlink":case "vidbolt":case "2embed":
            case "vidrock":case "vidsrcsh":case "vidcoreorg":case "autoembed":return true;
            default:return false;
        }
    }
    public static String defaultPage(int index){
        if(index<0||index>=IDS.length)return "";
        switch(IDS[index]){
            case "111moviesnet":return "https://111movies.net/movie/{tmdbId}";
            case "vidfast":return "https://vidfast.to/embed/movie/{tmdbId}";
            case "vidlink":return "https://vidlink.pro/movie/{tmdbId}";
            case "vidbolt":return "https://vidbolt.xyz/movie/{tmdbId}";
            case "2embed":return "https://www.2embed.cc/embed/{tmdbId}";
            case "vidrock":return "https://vidrock.net/movie/{tmdbId}";
            case "vidsrcsh":return "https://vidsrc.sh/embed/movie/{tmdbId}";
            case "vidcoreorg":return "https://vidcore.org/embed/movie/{tmdbId}";
            case "autoembed":return "https://autoembed.me/movie/tmdb/{tmdbId}";
            default:return "https://streamjuju.cyou/watch/movie/{tmdbId}#"+IDS[index];
        }
    }
}
