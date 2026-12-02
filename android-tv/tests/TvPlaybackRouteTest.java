package com.yqxyy.tv;
public final class TvPlaybackRouteTest {
    static void equal(String want,String actual){if(!want.equals(actual))throw new AssertionError(want+" != "+actual);}
    public static void main(String[] args){
        String base=TvPlaybackRoute.ORIGIN+"/#/movie/";
        equal(base+"tmdb-tv-240-s1-e1",TvPlaybackRoute.url("kids","","","tmdb-tv-240-s1-e1"));
        equal(base+"film-42",TvPlaybackRoute.url("animated","","film-42","legacy-movie-film-42"));
        equal(base+"film-42",TvPlaybackRoute.url("animated","","","legacy-movie-film-42"));
        equal("",TvPlaybackRoute.url("animation","three-kingdoms","","r2-story-three-kingdoms-17"));
        equal("",TvPlaybackRoute.url("animation","","","example"));
        equal("",TvPlaybackRoute.url("documentary","","","../../bad"));
        equal("",TvPlaybackRoute.url("kids","","","https://bad.invalid/"));
        if(!TvPlaybackRoute.validMovieUrl(base+"test_1"))throw new AssertionError("valid route rejected");
        if(TvPlaybackRoute.validMovieUrl("https://yqxxyy.netlify.app.evil/#/movie/test"))throw new AssertionError("external origin accepted");
        if(TvPlaybackRoute.validMovieUrl(base+"id?x=bad"))throw new AssertionError("invalid route accepted");
        System.out.println("TV website movie route and Little Fox isolation OK");
    }
}
