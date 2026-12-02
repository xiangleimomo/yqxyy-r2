package com.yqxyy.tv;

/** Exact website route shared with the existing catalogue. No media URL guessing. */
final class TvPlaybackRoute {
    static final String ORIGIN="https://yqxxyy.netlify.app";
    private TvPlaybackRoute(){}
    static String url(String category,String legacySeries,String legacyFilm,String episodeId){
        if("animation".equals(category)||(legacySeries!=null&&!legacySeries.isEmpty()))return "";
        String id=legacyFilm!=null&&!legacyFilm.isEmpty()?legacyFilm:episodeId;
        if(id==null)return "";
        if(id.startsWith("legacy-movie-"))id=id.substring("legacy-movie-".length());
        if(!id.matches("[A-Za-z0-9_-]{1,180}"))return "";
        return ORIGIN+"/#/movie/"+id;
    }
    static boolean validMovieUrl(String url){
        return url!=null&&url.startsWith(ORIGIN+"/#/movie/")&&
            url.substring((ORIGIN+"/#/movie/").length()).matches("[A-Za-z0-9_-]{1,180}");
    }
}
