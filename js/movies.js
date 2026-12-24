/* Movie catalogue supports media URLs and explicitly embedded player pages. */
window.MovieClassroom = {
  player: null, frame: null, hls: null, libraryPromise: null, generation: 0,
  // Backdrops are discovered automatically by TMDB ID; share requests across episodes.
  backdropRequests:new Map(), backdropMemory:new Map(),
  seriesCovers: {
    'harry-potter':'https://media.themoviedb.org/t/p/w500/wuMc08IPKEatf9rnMNXvIDxqP4W.jpg',
    'fantastic-beasts':'https://media.themoviedb.org/t/p/w500/h6NYfVUyM6CDURtZSnBpz647Ldd.jpg',
    'narnia':'https://media.themoviedb.org/t/p/w500/iREd0rNCjYdf5Ar0vfaW32yrkm.jpg',
    'paddington':'https://media.themoviedb.org/t/p/w500/wpchRGhRhvhtU083PfX2yixXtiw.jpg',
    'toy-story':'https://media.themoviedb.org/t/p/w500/sfQtVlIHljToOwYjhe21KPGzZWK.jpg',
    'how-to-train-your-dragon':'https://media.themoviedb.org/t/p/w500/53dsJ3oEnBhTBVMigWJ9tkA5bzJ.jpg',
    'kung-fu-panda':'https://media.themoviedb.org/t/p/w500/wWt4JYXTg5Wr3xBW2phBrMKgp3x.jpg',
    'zootopia':'https://media.themoviedb.org/t/p/w500/hlK0e0wAQ3VLuJcsfIYPvb4JVud.jpg',
    'inside-out':'https://media.themoviedb.org/t/p/w500/2H1TmgdfNtsKlU9jKdeNyYL5y8T.jpg',
    'finding-nemo':'https://media.themoviedb.org/t/p/w500/eHuGQ10FUzK1mdOY69wF5pGgEf5.jpg',
    'the-incredibles':'https://media.themoviedb.org/t/p/w500/2LqaLgk4Z226KkgPJuiOQ58wvrm.jpg',
    'monsters':'https://media.themoviedb.org/t/p/w500/wFSpyMsp7H0ttERbxY7Trlv8xry.jpg',
    'cars':'https://media.themoviedb.org/t/p/w500/2Touk3m5gzsqr1VsvxypdyHY5ci.jpg',
    'frozen':'https://media.themoviedb.org/t/p/w500/itAKcobTYGpYT8Phwjd8c9hleTo.jpg',
    'wreck-it-ralph':'https://media.themoviedb.org/t/p/w500/nrEupcBwf4O1zihCM34NoXusZDq.jpg',
    'despicable-me':'https://media.themoviedb.org/t/p/w500/b1BT309QWjtFUlJPLmXmrcHOWEL.jpg',
    'sing':'https://media.themoviedb.org/t/p/w500/rwopfpHqPCYBSgBuZwkaXXqHp14.jpg',
    'secret-life-of-pets':'https://media.themoviedb.org/t/p/w500/s9xg4V5EDKiphgIksVJ9gewBM11.jpg',
    'hotel-transylvania':'https://media.themoviedb.org/t/p/w500/eJGvzGrsfe2sqTUPv5IwLWXjVuR.jpg',
    'the-croods':'https://media.themoviedb.org/t/p/w500/27zvjVOtOi5ped1HSlJKNsKXkFH.jpg',
    'trolls':'https://media.themoviedb.org/t/p/w500/9VlK2j0THZWzhQPq0W3Oc0IIdBB.jpg',
    'the-bad-guys':'https://media.themoviedb.org/t/p/w500/7qop80YfuO0BwJa1uXk1DXUUEwv.jpg',
    'peter-rabbit':'https://media.themoviedb.org/t/p/w500/lugOvdaNpbVGQK9TyMRDiUbLtY6.jpg',
    'sonic':'https://media.themoviedb.org/t/p/w500/aQvJ5WPzZgYVDrxLX4R6cLJCEaQ.jpg',
    'ice-age':'https://media.themoviedb.org/t/p/w500/gLhHHZUzeseRXShoDyC4VqLgsNv.jpg'
  },
  filmCovers: {
    'harry-potter-philosophers-stone':'https://media.themoviedb.org/t/p/w500/wuMc08IPKEatf9rnMNXvIDxqP4W.jpg','harry-potter-chamber-of-secrets':'https://media.themoviedb.org/t/p/w500/sdEOH0992YZ0QSxgXNIGLq1ToUi.jpg','harry-potter-prisoner-of-azkaban':'https://media.themoviedb.org/t/p/w500/aWxwnYoe8p2d2fcxOqtvAtJ72Rw.jpg','harry-potter-goblet-of-fire':'https://media.themoviedb.org/t/p/w500/fECBtHlr0RB3foNHDiCBXeg9Bv9.jpg','harry-potter-order-of-phoenix':'https://media.themoviedb.org/t/p/w500/5aOyriWkPec0zUDxmHFP9qMmBaj.jpg','harry-potter-half-blood-prince':'https://media.themoviedb.org/t/p/w500/z7uo9zmQdQwU5ZJHFpv2Upl30i1.jpg','harry-potter-deathly-hallows-part-1':'https://media.themoviedb.org/t/p/w500/iGoXIpQb7Pot00EEdwpwPajheZ5.jpg','harry-potter-deathly-hallows-part-2':'https://media.themoviedb.org/t/p/w500/c54HpQmuwXjHq2C9wmoACjxoom3.jpg',
    'fantastic-beasts-1':'https://media.themoviedb.org/t/p/w500/h6NYfVUyM6CDURtZSnBpz647Ldd.jpg','fantastic-beasts-2':'https://media.themoviedb.org/t/p/w500/fMMrl8fD9gRCFJvsx0SuFwkEOop.jpg','fantastic-beasts-3':'https://media.themoviedb.org/t/p/w500/3c5GNLB4yRSLBby0trHoA1DSQxQ.jpg','narnia-1':'https://media.themoviedb.org/t/p/w500/iREd0rNCjYdf5Ar0vfaW32yrkm.jpg','narnia-2':'https://media.themoviedb.org/t/p/w500/qxz3WIyjZiSKUhaTIEJ3c1GcC9z.jpg','narnia-3':'https://media.themoviedb.org/t/p/w500/pP27zlm9yeKrCeDZLFLP2HKELot.jpg',
    'paddington-1':'https://media.themoviedb.org/t/p/w500/wpchRGhRhvhtU083PfX2yixXtiw.jpg','paddington-2':'https://media.themoviedb.org/t/p/w500/1OJ9vkD5xPt3skC6KguyXAgagRZ.jpg','paddington-3':'https://media.themoviedb.org/t/p/w500/1ffZAucqfvQu36x1C49XfOdjuOG.jpg','toy-story-1':'https://media.themoviedb.org/t/p/w500/sfQtVlIHljToOwYjhe21KPGzZWK.jpg','toy-story-2':'https://media.themoviedb.org/t/p/w500/4rbcp3ng8n1MKHjpeqW0L7Fnpzz.jpg','toy-story-3':'https://media.themoviedb.org/t/p/w500/AbbXspMOwdvwWZgVN0nabZq03Ec.jpg','toy-story-4':'https://media.themoviedb.org/t/p/w500/w9kR8qbmQ01HwnvK4alvnQ2ca0L.jpg','toy-story-5':'https://media.themoviedb.org/t/p/w500/sfQtVlIHljToOwYjhe21KPGzZWK.jpg',
    'dragon-1':'https://media.themoviedb.org/t/p/w500/53dsJ3oEnBhTBVMigWJ9tkA5bzJ.jpg','dragon-2':'https://media.themoviedb.org/t/p/w500/d13Uj86LdbDLrfDoHR5aDOFYyJC.jpg','dragon-3':'https://media.themoviedb.org/t/p/w500/xvx4Yhf0DVH8G4LzNISpMfFBDy2.jpg','kung-fu-panda-1':'https://media.themoviedb.org/t/p/w500/wWt4JYXTg5Wr3xBW2phBrMKgp3x.jpg','kung-fu-panda-2':'https://media.themoviedb.org/t/p/w500/mtqqD00vB4PGRt20gWtGqFhrkd0.jpg','kung-fu-panda-3':'https://media.themoviedb.org/t/p/w500/oajNi4Su39WAByHI6EONu8G8HYn.jpg','kung-fu-panda-4':'https://media.themoviedb.org/t/p/w500/kDp1vUBnMpe8ak4rjgl3cLELqjU.jpg',
    'zootopia-1':'https://media.themoviedb.org/t/p/w500/hlK0e0wAQ3VLuJcsfIYPvb4JVud.jpg','zootopia-2':'https://media.themoviedb.org/t/p/w500/oJ7g2CifqpStmoYQyaLQgEU32qO.jpg','inside-out-1':'https://media.themoviedb.org/t/p/w500/2H1TmgdfNtsKlU9jKdeNyYL5y8T.jpg','inside-out-2':'https://media.themoviedb.org/t/p/w500/vpnVM9B6NMmQpWeZvzLvDESb2QY.jpg','finding-nemo':'https://media.themoviedb.org/t/p/w500/eHuGQ10FUzK1mdOY69wF5pGgEf5.jpg','finding-dory':'https://media.themoviedb.org/t/p/w500/3UVe8NL1E2ZdUZ9EDlKGJY5UzE.jpg','incredibles-1':'https://media.themoviedb.org/t/p/w500/2LqaLgk4Z226KkgPJuiOQ58wvrm.jpg','incredibles-2':'https://media.themoviedb.org/t/p/w500/9lFKBtaVIhP7E2Pk0IY1CwTKTMZ.jpg',
    'monsters-inc':'https://media.themoviedb.org/t/p/w500/wFSpyMsp7H0ttERbxY7Trlv8xry.jpg','monsters-university':'https://media.themoviedb.org/t/p/w500/y7thwJ7z5Bplv6vwl6RI0yteaDD.jpg','cars-1':'https://media.themoviedb.org/t/p/w500/2Touk3m5gzsqr1VsvxypdyHY5ci.jpg','cars-2':'https://media.themoviedb.org/t/p/w500/okIz1HyxeVOMzYwwHUjH2pHi74I.jpg','cars-3':'https://media.themoviedb.org/t/p/w500/zg5RDxvIIAKsucjuU2EZJIHEIvz.jpg','frozen-1':'https://media.themoviedb.org/t/p/w500/itAKcobTYGpYT8Phwjd8c9hleTo.jpg','frozen-2':'https://media.themoviedb.org/t/p/w500/mINJaa34MtknCYl5AjtNJzWj8cD.jpg','wreck-it-ralph-1':'https://media.themoviedb.org/t/p/w500/nrEupcBwf4O1zihCM34NoXusZDq.jpg','wreck-it-ralph-2':'https://media.themoviedb.org/t/p/w500/iVCrhBcpDaHGvv7CLYbK6PuXZo1.jpg',
    'despicable-me-1':'https://media.themoviedb.org/t/p/w500/b1BT309QWjtFUlJPLmXmrcHOWEL.jpg','despicable-me-2':'https://media.themoviedb.org/t/p/w500/5Fh4NdoEnCjCK9wLjdJ9DJNFl2b.jpg','despicable-me-3':'https://media.themoviedb.org/t/p/w500/e72KCMHNkbZ6USRJmABeqwmaJ5n.jpg','despicable-me-4':'https://media.themoviedb.org/t/p/w500/wWba3TaojhK7NdycRhoQpsG0FaH.jpg','minions-1':'https://media.themoviedb.org/t/p/w500/4LwvU9SZc8QQzW1X1FAPhNbXnEU.jpg','minions-2':'https://media.themoviedb.org/t/p/w500/wKiOkZTN9lUUUNZLmtnwubZYONg.jpg','sing-1':'https://media.themoviedb.org/t/p/w500/rwopfpHqPCYBSgBuZwkaXXqHp14.jpg','sing-2':'https://media.themoviedb.org/t/p/w500/aWeKITRFbbwY8txG5uCj4rMCfSP.jpg',
    'pets-1':'https://media.themoviedb.org/t/p/w500/s9xg4V5EDKiphgIksVJ9gewBM11.jpg','pets-2':'https://media.themoviedb.org/t/p/w500/s9xg4V5EDKiphgIksVJ9gewBM11.jpg','hotel-transylvania-1':'https://media.themoviedb.org/t/p/w500/eJGvzGrsfe2sqTUPv5IwLWXjVuR.jpg','hotel-transylvania-2':'https://media.themoviedb.org/t/p/w500/3nFnrivNgipSKZ8LZJJbRSlAcTR.jpg','hotel-transylvania-3':'https://media.themoviedb.org/t/p/w500/lzE5BwGQea1nek7TPXUuC5AZ6rq.jpg','hotel-transylvania-4':'https://media.themoviedb.org/t/p/w500/teCy1egGQa0y8ULJvlrDHQKnxBL.jpg','croods-1':'https://media.themoviedb.org/t/p/w500/27zvjVOtOi5ped1HSlJKNsKXkFH.jpg','croods-2':'https://media.themoviedb.org/t/p/w500/tbVZ3Sq88dZaCANlUcewQuHQOaE.jpg',
    'trolls-1':'https://media.themoviedb.org/t/p/w500/9VlK2j0THZWzhQPq0W3Oc0IIdBB.jpg','trolls-2':'https://media.themoviedb.org/t/p/w500/7W0G3YECgDAfnuiHG91r8WqgIOe.jpg','trolls-3':'https://media.themoviedb.org/t/p/w500/3ySgD2xwasTHOK6R9bNZiEwKgYo.jpg','bad-guys-1':'https://media.themoviedb.org/t/p/w500/7qop80YfuO0BwJa1uXk1DXUUEwv.jpg','bad-guys-2':'https://media.themoviedb.org/t/p/w500/26oSPnq0ct59l07QOXZKyzsiRtN.jpg','peter-rabbit-1':'https://media.themoviedb.org/t/p/w500/lugOvdaNpbVGQK9TyMRDiUbLtY6.jpg','peter-rabbit-2':'https://media.themoviedb.org/t/p/w500/cycDz68DtTjJrDJ1fV8EBq2Xdpb.jpg',
    'sonic-1':'https://media.themoviedb.org/t/p/w500/aQvJ5WPzZgYVDrxLX4R6cLJCEaQ.jpg','sonic-2':'https://media.themoviedb.org/t/p/w500/6DrHO1jr3qVrViUO6s6kFiAGM7.jpg','sonic-3':'https://media.themoviedb.org/t/p/w500/d8Ryb8AunYAuycVKDp5HpdWPKgC.jpg','ice-age-1':'https://media.themoviedb.org/t/p/w500/gLhHHZUzeseRXShoDyC4VqLgsNv.jpg','ice-age-2':'https://media.themoviedb.org/t/p/w500/zDduhCHasKQ9YOTvlOreHem7Wbi.jpg','ice-age-3':'https://media.themoviedb.org/t/p/w500/cXOLaxcNjNAYmEx1trZxOTKhK3Q.jpg','ice-age-4':'https://media.themoviedb.org/t/p/w500/dfp1BZF7FxbBUyzHvMOI9t8NWDD.jpg','ice-age-5':'https://media.themoviedb.org/t/p/w500/tFzUkdhPOForVrEfvxydXfPLrZR.jpg','ice-age-buck-wild':'https://media.themoviedb.org/t/p/w500/9ginbMWmt9y7PIHW1c9hnbIVWPm.jpg'
  },
  // Genuine landscape backdrops; VidFast's poster toggle is not an image API.
  // These are TMDB backdrop images, keyed by the same numeric TMDB movie ID.
  tmdbBackdrops: {
    671:'https://image.tmdb.org/t/p/w1280/bfh9Z3Ghz4FOJAfLOAhmc3ccnHU.jpg',
    9502:'https://image.tmdb.org/t/p/w1280/364B8ohneoQSgIuYNRYZhjOCcEL.jpg',
    49444:'https://image.tmdb.org/t/p/w1280/7BdxZXbSkUiVeCRXKD3hi9KYeWm.jpg',
    140300:'https://image.tmdb.org/t/p/w1280/uT5G4fA7jKxlJNfwYPMm353f5AI.jpg'
  },
  cleanup() {
    this.generation++;
    this.disposeHandoff?.();this.disposeHandoff=null;
    try{window.YQXMovieHandoff?.postMessage(JSON.stringify({action:'clear'}));}catch(e){}
    this.cloudRequest?.abort(); this.cloudRequest = null;
    this.disposeControls?.(); this.disposeControls=null;
    this.disposeSources?.(); this.disposeSources=null;
    this.disposeEmbedMessages?.();this.disposeEmbedMessages=null;
    this.player?._disposeShelf?.();
    this.disposeSubtitles?.(); this.disposeSubtitles = null;
    if (this.nativeStartTimer) { clearTimeout(this.nativeStartTimer); this.nativeStartTimer = null; }
    this.disposeAdSkip?.(); this.disposeAdSkip = null;
    if (this.hls) { this.hls.destroy(); this.hls = null; }
    if (this.frame) { this.frame.src = 'about:blank'; this.frame.remove(); this.frame = null; }
    if (this.player) { this.player.pause(); this.player.removeAttribute('src'); this.player.load(); this.player = null; }
  },
  // These public provider endpoints use a TMDB numeric ID, never a scraped
  // filename or a fabricated .m3u8 URL. Keep this fallback list APK-only so
  // the deployed web site and R2 provider catalogue remain unchanged.
  androidTmdbProviders(sharedRoster=false){
    if(!sharedRoster&&!/YQXYYAndroid\//i.test(navigator.userAgent||''))return [];
    return [
      {id:'android-111movies',name:'111Movies',mode:'embed',movieUrl:'https://111movies.net/movie/{tmdbId}',tvUrl:'https://111movies.net/tv/{tmdbId}/{seasonNumber}/{episodeNumber}'},
      {id:'android-vidfast',name:'VidFast',mode:'embed',movieUrl:'https://vidfast.vc/movie/{tmdbId}?autoPlay=false&sub=en',tvUrl:'https://vidfast.vc/tv/{tmdbId}/{seasonNumber}/{episodeNumber}?autoPlay=false&sub=en'},
      {id:'android-vidlink',name:'VidLink',mode:'embed',movieUrl:'https://vidlink.pro/movie/{tmdbId}',tvUrl:'https://vidlink.pro/tv/{tmdbId}/{seasonNumber}/{episodeNumber}'},
      {id:'android-vidsrc',name:'VidSrc',mode:'embed',movieUrl:'https://vidsrc.sh/embed/movie/{tmdbId}',tvUrl:'https://vidsrc.sh/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}'},
      {id:'android-vidcore',name:'VidCore',mode:'embed',movieUrl:'https://vidcore.org/embed/movie/{tmdbId}',tvUrl:'https://vidcore.org/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}'},
      {id:'android-vidrock',name:'VidRock',mode:'embed',movieUrl:'https://vidrock.net/movie/{tmdbId}',tvUrl:'https://vidrock.net/tv/{tmdbId}/{seasonNumber}/{episodeNumber}'},
      {id:'android-2embed',name:'2Embed',mode:'embed',movieUrl:'https://www.2embed.cc/embed/{tmdbId}',tvUrl:'https://www.2embed.cc/embedtv/{tmdbId}&s={seasonNumber}&e={episodeNumber}'},
      {id:'android-autoembed',name:'AutoEmbed',mode:'embed',movieUrl:'https://autoembed.me/movie/tmdb/{tmdbId}',tvUrl:'https://autoembed.me/tv/tmdb/{tmdbId}-{seasonNumber}-{episodeNumber}'}
    ];
  },
  // Production Android-only policy; data and historical providers remain intact.
  // Only the three movie shelves use this roster. Explicit English-dub embeds
  // are edition-specific and must never be replaced with a generic TMDB source.
  androidProductionSources(movie,group,sharedRoster=false){
    if(!sharedRoster&&(!/YQXYYAndroid\//i.test(navigator.userAgent||'')||!window.YQXMovieHandoff))return null;
    const category=group?.dynamicCategory||group?.libraryCategory;
    const staticMovie=!category&&!group?.dynamicTv&&Array.isArray(group?.films)&&!String(movie.id||'').startsWith('tmdb-');
    if(!['animated','kids','documentary'].includes(category)&&!staticMovie)return null;
    const dub=(movie.originalEmbedSources||[]).filter(s=>/\bDUB\b/i.test(s.label||''));
    if(dub.length){
      const safe=dub.filter((s,i,a)=>{try{const u=new URL(s.url);return u.protocol==='https:'&&!u.username&&!u.password&&a.findIndex(x=>x.url===s.url)===i;}catch{return false;}});
      return safe.sort((a,b)=>Number(/HD-2/i.test(b.label||''))-Number(/HD-2/i.test(a.label||''))).map(s=>({...s,embedded:true,autoHandoff:false,englishDub:true,playbackMode:"webview"}));
    }
    const m=movie.directRuleMetadata||{},tmdb=Number(movie.tmdbId||m.tmdb_id),type=(movie.mediaType||m.media_type)==='tv'?'tv':'movie';
    const season=Number(m.season_number),episode=Number(m.episode_number);
    if(!Number.isSafeInteger(tmdb)||tmdb<1||(type==='tv'&&(!Number.isSafeInteger(season)||season<1||!Number.isSafeInteger(episode)||episode<1)))return [];
    const roster=[
      ["111moviesnet","111Movies.net",1,"android-111movies","",""],
      ["vidfast","VidFast",2,"android-vidfast","",""],
      ["vidlink","VidLink",3,"android-vidlink","",""],
      ["vidbolt","VidBolt",4,"","https://vidbolt.xyz/movie/{tmdbId}",""],
      ["2embed","2Embed",5,"android-2embed","",""],
      ["vidsrcmov","vidsrc.mov",6,"","https://vidsrc.mov/embed/movie/{tmdbId}","https://vidsrc.mov/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["vidsrcfyi","VidSrc.fyi",7,"","https://vidsrc.fyi/embed/movie/{tmdbId}","https://vidsrc.fyi/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["vidrock","VidRock",9,"android-vidrock","",""],
      ["vidnest","Vidnest",10,"","https://vidnest.streamy.org.uk/movie/{tmdbId}","https://vidnest.streamy.org.uk/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["mappletv","MappleTV",12,"","https://mapple.fun/watch/movie/{tmdbId}","https://mapple.fun/watch/tv/{tmdbId}-{seasonNumber}-{episodeNumber}"],
      ["vidzee","VidZee",14,"","https://player.vidzee.wtf/embed/movie/{tmdbId}","https://player.vidzee.wtf/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["vidrift","VidRift",15,"","https://embed.vidrift.net/embed/movie/{tmdbId}","https://embed.vidrift.net/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["vidsrcsh","VidSrc.sh",16,"android-vidsrc","",""],
      ["apiplayer","APIPlayer",19,"","https://apiplayer.ru/embed/movie/{tmdbId}","https://apiplayer.ru/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["nontongo","NontonGo",20,"","https://nontongo.win/embed/movie/{tmdbId}","https://nontongo.win/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["vidapiru","VidAPI.ru",22,"","https://vaplayer.ru/embed/movie/{tmdbId}","https://vaplayer.ru/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["vidcoreorg","VidCore.org",23,"android-vidcore","",""],
      ["vixsrc","VixSrc (Italian)",25,"","https://vixsrc.to/movie/{tmdbId}","https://vixsrc.to/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["embedbandit","EmbedBandit",26,"","https://embedbandit.com/embed/movie?tmdb={tmdbId}","https://embedbandit.com/embed/tv?tmdb={tmdbId}&season={seasonNumber}&episode={episodeNumber}"],
      ["vidlux","VidLux",27,"","https://vidlux.xyz/embed/movie/{tmdbId}","https://vidlux.xyz/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["embedapi","Embed-API",29,"","https://watch.embed-api.stream/embed/movie/{tmdbId}","https://watch.embed-api.stream/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["vidzen","VidZen",30,"","https://vidzen.fun/movie/{tmdbId}",""],
      ["cinextream","Cinextream",31,"","https://cinextream.net/api/embed/movie/{tmdbId}",""],
      ["yapgrid","YapGrid",32,"","https://yapgrid.com/embed/movie/{tmdbId}","https://yapgrid.com/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["embedmaster","EmbedMaster",34,"","https://embedmaster.link/movie/{tmdbId}","https://embedmaster.link/tv/{tmdbId}/{seasonNumber}/{episodeNumber}"],
      ["screenscape","Screenscape",35,"","https://web.screenscape.fun/embed?tmdb={tmdbId}&type=movie&lan=eng",""],
      ["autoembed","AutoEmbed",37,"android-autoembed","",""],
      ["frembed","Frembed (French)",39,"","https://frembed.rest/embed/movie/{tmdbId}",""]
    ];
    const old=new Map(this.androidTmdbProviders(sharedRoster).map(p=>[p.id,p]));
    // Keep catalogue definitions intact; expose only tested WebView lines and
    // the existing dedicated-protocol fallback group. Each mode is a separate choice.
    const groups=[
      ["native",[26,9],"原生播放器"],
      ["webview",[26,9,2,3,10,14,15,30],"WebView控制"],
      ["protocol",[2,3,4,12,15,16,22,37],"专用接口"]
    ];
    const byNumber=new Map(roster.map(row=>[row[2],row]));
    return groups.flatMap(([playbackMode,numbers,modeLabel])=>numbers.map(number=>{
      const [id,name,,builtIn,movieUrl,tvUrl]=byNumber.get(number);
      const p=builtIn?old.get(builtIn):{name,mode:'embed',movieUrl,tvUrl};
      if(!p)return null;
      const source=this.providerSource(p,{tmdb,mediaType:type,season,episode});
      return source?{...source,id:playbackMode==="native"?id:id+"-"+playbackMode,number,
        label:String(number).padStart(2,'0')+' · '+name+' · '+modeLabel,autoHandoff:playbackMode==="native",playbackMode}:null;
    }).filter(Boolean));
  },

  // The browser shares Android's exact numbered roster and group ordering.
  // Do not intersect it with the legacy catalogue or deduplicate across modes.
  // Browser capabilities are distinct from the configured playback mode.
  browserProductionSources(movie,group){
    const roster=this.androidProductionSources(movie,group,true);
    if(roster===null)return null;
    return roster.map(s=>({...s,autoHandoff:false,
      webUnavailable:s.playbackMode==="native",
      webHint:s.playbackMode==="native"?"仅 App 支持原生切换":s.playbackMode==="webview"?"网页嵌入 · 通用联动待适配":""
    }));
  },

  // PC ordinary viewing uses configured embed pages directly, without the
  // Android playback roster, local extraction assistant or study protocols.
  desktopWatchSources(movie){
    const originals=movie.originalEmbedSources||[];
    const dub=originals.filter(s=>/\bDUB\b/i.test(s.label||''));
    const configured=dub.length?[...dub].sort((a,b)=>Number(/HD-2/i.test(b.label||''))-Number(/HD-2/i.test(a.label||''))):[
      ...originals,...(movie.embeddedSources||[]),
      ...(movie.embedUrl?[{url:movie.embedUrl,label:movie.sourceLabel}]:[]),
      ...(movie.backupSources||[]).filter(s=>s.embedded)
    ];
    const seen=new Set();
    return configured.flatMap(s=>{
      const u=window.SFWebEmbedGuard?.validUrl(s.url);
      if(!u||seen.has(u.href))return [];
      // A historic movie-only default is not a valid episode source.
      if(movie.mediaType==='tv'&&u.hostname==='dulo.mov'&&u.pathname.startsWith('/watch/movie/'))return [];
      seen.add(u.href);
      return [{url:u.href,label:s.label||'第三方播放器',embedded:true,autoHandoff:false,englishDub:dub.length>0,playbackMode:'embed'}];
    });
  },

  // The local browser assistant uses the existing source pages as entry
  // points, once per URL. It does not grant new media access or change Android.
  localBrowserSources(movie,group){
    const roster=this.browserProductionSources(movie,group);
    const configured=roster&&roster.length?roster:[...(movie.embeddedSources||[]),...(movie.embedUrl?[{url:movie.embedUrl,label:movie.sourceLabel}]:[])];
    const seen=new Set();
    return configured.flatMap(s=>{
      try{
        const u=new URL(s.url);
        if(u.protocol!=='https:'||u.username||u.password||u.port||seen.has(u.href))return [];
        seen.add(u.href);
        return [{url:u.href,label:String(s.label||'已配置片源').replace(/ · (原生播放器|WebView控制|专用接口)$/,""),englishDub:!!s.englishDub}];
      }catch{return [];}
    });
  },

  // Ordinary Android viewing is a flat list of existing embed pages.
  // Keep DUB edition identity and existing numbered entry order, but never
  // attach native extraction or the study control protocol here.
  androidOrdinarySources(movie,group){
    const roster=this.androidProductionSources(movie,group,true);
    const originals=movie.originalEmbedSources||[];
    const dub=originals.filter(s=>/\bDUB\b/i.test(s.label||""));
    const configured=dub.length?dub:roster?.length?roster:[...originals,...(movie.embeddedSources||[]),...(movie.embedUrl?[{url:movie.embedUrl,label:movie.sourceLabel}]:[]),...(movie.backupSources||[]).filter(s=>s.embedded)];
    const ordered=dub.length?[...configured].sort((a,b)=>Number(/HD-2/i.test(b.label||""))-Number(/HD-2/i.test(a.label||""))):configured;
    const seen=new Set();
    return ordered.flatMap(s=>{
      try{
        const u=new URL(s.url);
        if(u.protocol!=='https:'||u.username||u.password||u.port||seen.has(u.href))return [];
        seen.add(u.href);
        return [{url:u.href,label:String(s.label||'第三方播放器').replace(/ · (原生播放器|WebView控制|专用接口)$/,""),embedded:true,autoHandoff:false,englishDub:!!s.englishDub||dub.length>0}];
      }catch{return [];}
    });
  },
  activeMovieLesson(id,resourceId,route){
    const lesson=this.movieLesson;
    return lesson?.route===route&&[id,resourceId].includes(lesson.id)&&lesson.pack?lesson:null;
  },

  providerSource(provider,metadata,automatic=false){
    const tmdb=Number(metadata.tmdb),tv=metadata.mediaType==='tv';
    if(!Number.isSafeInteger(tmdb)||tmdb<1)return null;
    const template=tv?provider.tvUrl:provider.movieUrl;
    if(provider.mode!=='embed'||typeof template!=='string')return null;
    const raw=template.replaceAll('{tmdbId}',String(tmdb)).replaceAll('{seasonNumber}',String(metadata.season||1)).replaceAll('{episodeNumber}',String(metadata.episode||1));
    try{const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password||/[{}]/.test(raw))return null;
      if(automatic&&url.hostname==='player.vidmario.net')url.searchParams.delete('server');
      return {url:url.href,label:automatic?'第三方播放器（自动选线）':provider.name||'第三方线路',embedded:true};
    }catch{return null;}
  },
  // Reuse the fully assembled directory while users move among genres,
  // seasons and playback pages. Database edits explicitly invalidate it.
  libraryCache:null,
  libraryPending:null,
  libraryEpoch:0,
  libraryTTL:90000,
  staticCache:null,
  staticPending:null,
  invalidateLibrary(){
    this.libraryEpoch++;
    this.libraryCache=null;
    this.libraryPending=null;
    this.staticCache=null;
    this.staticPending=null;
  },
  // A selected TV season reuses the fixed directory/provider JSON instead of
  // downloading the same configuration for each of its 40 episodes.
  async staticResources(app){
    if(this.staticCache?.app===app&&Date.now()<this.staticCache.expiresAt)
      return this.staticCache.value;
    if(this.staticPending?.app===app)return this.staticPending.promise;
    const epoch=this.libraryEpoch;
    const promise=(async()=>{
      const [catalog,settings,hub,configuredProviders,posters,managedProviders]=await Promise.all([
        app.getJSON('data/movie-series.json'),
        app.getJSON('data/movie-playback.json',{refresh:true}),
        app.getJSON('data/movie-hub-catalog.json'),
        app.getJSON('data/movie-hub-providers.json',{refresh:true}),
        app.getJSON('data/movie-posters.json').catch(()=>({})),
        window.MovieSourceAdmin?.providers?.()||Promise.resolve([])
      ]);
      const series=await Promise.all(catalog.map(async item=>({
        ...item,...(await app.getJSON(`data/movies/${item.id}/movies.json`))
      })));
      const value={series,settings,hub,configuredProviders,posters,managedProviders};
      if(epoch===this.libraryEpoch)
        this.staticCache={app,value,expiresAt:Date.now()+this.libraryTTL};
      return value;
    })().finally(()=>{
      if(this.staticPending?.promise===promise)this.staticPending=null;
    });
    this.staticPending={app,promise};
    return promise;
  },
  async getLibrary(app) {
    const client=window.SFCloud?.client||null;
    if(this.libraryCache?.client===client&&Date.now()<this.libraryCache.expiresAt)
      return this.libraryCache.value;
    if(this.libraryPending?.client===client)return this.libraryPending.promise;
    const epoch=this.libraryEpoch;
    const promise=this.buildLibrary(app).then(value=>{
      if(this.libraryEpoch===epoch)
        this.libraryCache={client,value,expiresAt:Date.now()+this.libraryTTL};
      return value;
    }).finally(()=>{
      if(this.libraryPending?.promise===promise)this.libraryPending=null;
    });
    this.libraryPending={client,promise};
    return promise;
  },
  async buildLibrary(app,extraRows=[],livePlayback=false) {
    const [staticData,catalogRows,directRule,liveProviders]=await Promise.all([
      this.staticResources(app),window.PublicCatalog?window.MovieLibrary.catalog():(window.MovieLibrary?.catalog?.().catch(()=>[])||[]),
      this.readDirectRule(livePlayback),
      livePlayback?(window.MovieSourceAdmin?.providers?.(true)||Promise.resolve([])):Promise.resolve(null)
    ]);
    const {settings,hub,configuredProviders,posters}=staticData;
    let series=staticData.series;
    const managedProviders=livePlayback?liveProviders:staticData.managedProviders;
    // A selected page can enrich the 52-item browse summary without loading
    // every published episode. Explicit episode rows override the summary row.
    const extraIds=new Set(extraRows.map(row=>row.id));
    const catalogIds=new Set(catalogRows.map(row=>row.id));
    const dynamicRows=[...catalogRows.filter(row=>!extraIds.has(row.id)),...extraRows];
    // Static shelves and the formal database share TMDB movie identities.
    // Keep the original shelf cards/routes/history, but use the formal row
    // for metadata, current playback settings, and course/subtitle linkage.
    // Television rows must never be deduplicated against a film.
    const formalMovies=new Map(dynamicRows.filter(row=>row.media_type==='movie'&&Number.isSafeInteger(Number(row.tmdb_id))&&Number(row.tmdb_id)>0).map(row=>[Number(row.tmdb_id),row]));
    const staticTmdb=new Map(hub.films.map(f=>[f.id,Number(f.tmdbId)]));
    // Legacy shelf files are presentation/aliases only in the unified public catalogue.
    // An unpublished/removed formal movie must not reappear from a static shelf.
    if(window.PublicCatalog)series=series.map(group=>{
      const films=group.films.filter(([id])=>formalMovies.has(staticTmdb.get(id)));
      const keep=new Set(films.map(([id])=>id));
      return {...group,films,sources:(group.sources||[]).filter(s=>keep.has(s.id))};
    }).filter(group=>group.films.length);
    const aliases=new Map(),matched=new Set(),dynamicInfo=window.MovieLibrary?.info?.(dynamicRows)||new Map();
    for(const group of series)for(const [id] of group.films||[]){
      const row=formalMovies.get(staticTmdb.get(id));
      if(!row)continue;
      matched.add(row.id);if(row.id!==id)aliases.set(id,row.id);dynamicInfo.set(id,row);
    }
    const dynamicGroups=window.MovieLibrary?.asGroups?.(dynamicRows.filter(row=>!matched.has(row.id)))||[],allSeries=[...dynamicGroups,...series];
    // Index original sources once. Previously every one of the thousands
    // of episodes rescanned every series (quadratic work on Android).
    const sourceById=new Map();
    for(const group of allSeries)for(const item of group.sources||[])
      if(item?.id&&!sourceById.has(item.id))sourceById.set(item.id,item);
    const builtInProviders=this.androidTmdbProviders();
    const autoEmbedProvider={id:'autoembed',name:'AutoEmbed',mode:'embed',movieUrl:'https://autoembed.me/movie/tmdb/{tmdbId}',tvUrl:'https://autoembed.me/tv/tmdb/{tmdbId}-{seasonNumber}-{episodeNumber}'};
    const providers=[...managedProviders,...builtInProviders.filter(provider=>!managedProviders.some(extra=>extra.name===provider.name||extra.movieUrl===provider.movieUrl)),...configuredProviders.filter(provider=>![...managedProviders,...builtInProviders].some(extra=>extra.name===provider.name||extra.movieUrl===provider.movieUrl))];
    if(!providers.some(provider=>provider.name==='AutoEmbed'||provider.movieUrl===autoEmbedProvider.movieUrl))providers.push(autoEmbedProvider);
    const legacy=settings.mode==='legacy'&&settings.legacyPrimaryEnabled===true,ids=new Map([...hub.films,...dynamicRows.map(row=>({id:row.id,tmdbId:Number(row.tmdb_id)}))].map(film=>[film.id,film.tmdbId])),useVidMario=settings.mode==='vidmario',embedProviders=providers.filter(provider=>provider.mode==='embed');
    const playable=legacy?allSeries.flatMap(item=>item.sources||[]).filter(item=>this.playbackSource(item).url):allSeries.flatMap(group=>group.films.map(([id,title,titleZh,year])=>{
      const dynamic=dynamicInfo.get(id),tmdb=ids.get(id),validTmdb=Number.isSafeInteger(tmdb)&&tmdb>0,mediaType=dynamic?.media_type==='tv'?'tv':'movie',seasonNumber=Math.max(1,Number(dynamic?.season_number)||1),episodeNumber=Math.max(1,Number(dynamic?.episode_number)||1);
      if(useVidMario){
        const embeddedSources=validTmdb?embedProviders.map(provider=>this.providerSource(provider,{tmdb,mediaType,season:seasonNumber,episode:episodeNumber},true)).filter(Boolean):[];
        return {...sourceById.get(id),id,title,titleZh,year,cover:dynamic?.poster_url||posters[id]||'',description:dynamic?.overview||'',playerMode:'embed-fallback',embedUrl:embeddedSources[0]?.url||'',sourceLabel:embeddedSources[0]?.label||'嵌入播放源',backupSources:[]};
      }
      return {...sourceById.get(id),id,title,titleZh,year,cover:dynamic?.poster_url||posters[id]||'',description:dynamic?.overview||'',playerMode:'dulo',embedUrl:validTmdb?'https://dulo.mov/watch/movie/'+tmdb:'',sourceLabel:'Dulo 播放器'};
    })).filter(item=>item.embedUrl);
    for(const movie of playable){
      const source=sourceById.get(movie.id)||movie;
      const metadata=dynamicInfo.get(movie.id)||source;
      const tmdb=Number(ids.get(movie.id)||metadata.tmdbId||metadata.tmdb_id);
      const tv=(metadata.media_type||metadata.mediaType)==='tv';
      const season=Number(metadata.season_number||metadata.seasonNumber||1),episode=Number(metadata.episode_number||metadata.episodeNumber||1);
      const validTmdb=Number.isSafeInteger(tmdb)&&tmdb>0&&(!tv||(Number.isSafeInteger(season)&&season>0&&Number.isSafeInteger(episode)&&episode>0));
      const savedSources=Array.isArray(metadata.playback_sources)?metadata.playback_sources:[];
      movie.originalEmbedSources=savedSources.filter(s=>s.kind==='embed');
      const providerSources=validTmdb?providers.map(provider=>this.providerSource(provider,{tmdb,mediaType:tv?'tv':'movie',season,episode})).filter(Boolean):[];
      movie.tmdbId=tmdb;
      movie.mediaType=tv?'tv':'movie';
      // Browse summaries intentionally omit source arrays and descriptions.
      // Fetch the selected movie by primary key before choosing actual sources.
      movie.movieResourceId=aliases.get(movie.id)||movie.id;
      movie.catalogSummary=catalogIds.has(movie.movieResourceId)&&!extraIds.has(movie.movieResourceId);
      movie.databaseRecord=dynamicInfo.has(movie.id);
      movie.tmdbTitle=String(metadata.title||source.title||movie.title||'').trim();
      movie.backdropUrl=metadata.backdropUrl||metadata.backdrop_url||source.backdropUrl||source.backdrop_url||this.tmdbBackdrops[tmdb]||'';
      movie.embeddedSources=[...savedSources.filter(source=>source.kind==='embed'),...providerSources].filter((source,index,all)=>{try{const url=new URL(source.url);return url.protocol==='https:'&&!url.username&&!url.password&&source.url!==movie.embedUrl&&all.findIndex(item=>item.url===source.url)===index;}catch{return false;}});
      const preferredTvSource=tv?savedSources.filter(source=>source.kind==='direct'&&source.label==='本集播放地址'):[];
      movie.directRuleMetadata={tmdb_id:tmdb,media_type:tv?'tv':'movie',season_number:season,episode_number:episode};
      const legacyAuto=url=>this.isRetiredAuto(url,movie.directRuleMetadata);
      // Only the exact retired generated URL is removed from legacy catalogue
      // fields. Explicit manual backups and all embed providers are retained.
      const historical=[{url:source.fullHlsUrl||source.hlsUrl,label:'原有备用直链'},...(source.backupSources||[]),{url:source.backupHlsUrl,label:'备用直链'}].filter(item=>!legacyAuto(item.url));
      for(const field of ['hlsUrl','fullHlsUrl','backupHlsUrl'])if(legacyAuto(movie[field]))movie[field]='';
      if(Array.isArray(movie.backupSources))movie.backupSources=movie.backupSources.filter(item=>!legacyAuto(item.url));
      movie.manualDirectSources=[...preferredTvSource,...savedSources.filter(item=>item.kind==='direct'&&!preferredTvSource.includes(item)),...historical];
      movie.directSources=this.resolveDirectSources(movie,directRule);
    }
    const playableById=new Map(playable.map(item=>[item.id,item]));
    for(const [oldId,formalId] of aliases){
      const movie=playableById.get(oldId);
      if(movie&&!playableById.has(formalId))playableById.set(formalId,movie);
    }
    return {series:allSeries,playable,playableById};
  },
  async readDirectRule(live=true){
    if(window.PublicCatalog)return (await window.MovieLibrary.r2Index()).playback.directRule||null;
    try{return await window.MovieLibrary?.directRule?.()||null;}
    catch(error){console.warn('Live direct rule unavailable',error);return null;}
  },
  isRetiredAuto(raw,row){
    try{
      const url=new URL(raw);
      if(!['api.obj2.top','api.obj3.top'].includes(url.hostname)||url.port||url.search||url.hash)return false;
      const path=row.media_type==='tv'?'/hls/tv/'+row.tmdb_id+'/'+row.season_number+'/'+row.episode_number+'/master.m3u8':'/hls/movie/'+row.tmdb_id+'/master.m3u8';
      return url.pathname===path;
    }catch{return false;}
  },
  resolveDirectSources(movie,rule){
    const primary=window.MovieLibrary?.automaticSource?.(movie.directRuleMetadata,rule);
    const candidates=[...(primary?[primary]:[]),...(movie.manualDirectSources||[])];
    return candidates.filter((item,index)=>{
      try{const url=new URL(item.url);return /^https?:$/.test(url.protocol)&&!url.username&&!url.password&&/\.(m3u8|mp4)$/i.test(url.pathname)&&candidates.findIndex(other=>other.url===item.url)===index;}catch{return false;}
    }).map((item,index)=>({...item,label:item.label||'备用直链 '+index}));
  },
  stars(rating) { return '★'.repeat(rating) + '☆'.repeat(5 - rating); },
  backupSources(movie) {
    if(['dulo','dulo-direct','catalog-direct'].includes(movie.playerMode))return [];
    const sources = [...(movie.backupSources || [])];
    if (movie.backupHlsUrl) sources.push({url: movie.backupHlsUrl});
    return sources.filter((item, index) => {
      try { const url = new URL(item.url); return /^https?:$/.test(url.protocol) && !url.username && !url.password && item.url !== movie.hlsUrl && sources.findIndex(other => other.url === item.url) === index; }
      catch { return false; }
    });
  },
  playbackSource(movie, backup = false) {
    const selected = backup && typeof backup === 'object' ? backup : null;
    const embed = selected ? selected.embedded && selected.url : !backup && movie.embedUrl;
    const raw = String(selected ? selected.url : embed || (backup ? movie.backupHlsUrl : movie.hlsUrl) || '').trim();
    try {
      const url = new URL(raw);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) return {url: '', embedded: false};
      // Older catalogue entries stored parser HTML pages in hlsUrl.
      const parserPage = /\/parse\/?$/i.test(url.pathname) && url.searchParams.has('url');
      return {url: window.SourceLabCore?.duloMediaUrl?.(url.href) || url.href, embedded: !!embed || parserPage};
    } catch { return {url: '', embedded: false}; }
  },
  mediaUrl(sourceUrl) {
    // Compatibility fallback for browsers that cannot play HLS natively.
    // HLS.js needs same-origin playlists and assets when upstream lacks CORS.
    try {
      const migrated=window.SourceLabCore?.duloMediaUrl?.(sourceUrl);
      if(migrated){const u=new URL(migrated);return '/_movie-media/bluevelvet/'+u.pathname.slice('/play/'.length)+u.search;}
      const url = new URL(sourceUrl);
      if (url.protocol === 'https:' && url.hostname === 'zcdn.bluevelvet.space' && !url.port && !url.username && !url.password && url.pathname.startsWith('/play/')) {
        return '/_movie-media/bluevelvet/' + url.pathname.slice('/play/'.length) + url.search;
      }
    } catch {}
    return sourceUrl;
  },
  escape(app, value) { return app.escapeHtml(String(value || '')); },
  poster(app, item, label, className='movie-poster') {
    const e = value => this.escape(app, value);
    const cover = item.cover || this.filmCovers[item.id] || this.seriesCovers[item.id];
    if (cover) return `<div class="${className}"><img src="${e(cover)}" alt="${e(label)}海报" loading="lazy" referrerpolicy="no-referrer"></div>`;
    return `<div class="${className} movie-poster-fallback" aria-label="${e(label)}待补充官方海报"><span>🎬</span><strong>${e(label)}</strong><small>Official poster coming soon</small></div>`;
  },
  seriesCard(app, series, playableById) {
    return window.MediaShelf.card(app,window.MediaShelf.movieSeries(series));
  },
  movieCard(app, series, film, playableById) {
    return window.MediaShelf.card(app,window.MediaShelf.movieFilm(series,film,playableById));
  },
  async renderList(app, query='', level='all') {
    return window.MediaShelf.render(app,'movies',{query,level});
  },
  async renderSeries(app, id, pageToken='') {
    const generation = this.generation;
    const { series, playableById } = await this.getLibrary(app);
    if (generation !== this.generation) return;
    const group = series.find(item => item.id === id);
    if (!group) { app.el().innerHTML = '<div class="empty">系列不存在。<p><a class="btn" href="#/movies">返回光影课堂</a></p></div>'; return; }
    const library={series,playableById};
    if(window.GuestContent?.guest()&&!window.GuestContent.movieGroupAllowed(group,library))return window.GuestContent.gate(app);
    if(group.dynamicTv)return this.renderTvSeries(app,group,pageToken,generation);
    const e = value => this.escape(app, value);
    app.el().innerHTML = window.MediaShelf.nav('movies') + `<div class="breadcrumb"><a href="#/movies">光影课堂</a> › ${e(group.titleZh)}</div><section class="media-catalog"><div class="book-grid">${group.films.filter(film=>!window.GuestContent?.guest()||window.GuestContent.movieAllowed(film[0],library,group)).map(film => this.movieCard(app, group, film, playableById)).join('')}</div></section>`;
    window.MediaShelf.bindCards(app);
  },
  async renderTvSeries(app,group,pageToken,generation){
    const match=/^library-tv-(\d+)-(animated|documentary|animation|kids)$/.exec(group.id);
    if(!match)return;
    const tmdbId=Number(match[1]),category=match[2],e=value=>this.escape(app,value);
    const seasons=await window.MovieLibrary.seasons(tmdbId,category);
    if(generation!==this.generation)return;
    const token=/^s(\d+)-p(\d+)$/.exec(pageToken||'');
    const selected=Number(token?.[1]||seasons[0]?.season_number||1);
    const chosen=seasons.find(item=>Number(item.season_number)===selected)||seasons[0];
    const season=Number(chosen?.season_number||1),pageSize=40;
    const total=Number(chosen?.episode_count||0),pageCount=Math.max(1,Math.ceil(total/pageSize));
    const page=selected===season?Math.min(Math.max(0,Number(token?.[2]||0)),pageCount-1):0;
    const rows=chosen?await window.MovieLibrary.episodePage(tmdbId,category,season,page,pageSize):[];
    if(generation!==this.generation)return;
    const details=rows.length?await this.buildLibrary(app,rows):null;
    if(generation!==this.generation)return;
    const expanded=details?.series.find(item=>item.id===group.id)||group;
    const navigate=(n,p=0)=>`#/movie-series/${encodeURIComponent(group.id)}/s${n}-p${p}`;
    const seasonPicker=seasons.length
      ?`<label>选择季 <select id="movieSeasonPicker" aria-label="选择季">${seasons.map(item=>`<option value="${Number(item.season_number)}"${Number(item.season_number)===season?' selected':''}>第 ${Number(item.season_number)} 季 · ${Number(item.episode_count)} 集</option>`).join('')}</select></label>`
      :'';
    const pager=`<nav class="movie-season-pagination" aria-label="剧集分页" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:16px 0">
      ${page>0?`<a class="btn secondary" href="${navigate(season,page-1)}">上一页</a>`:''}
      <span>第 ${page+1} / ${pageCount} 页 · 本季共 ${total} 集</span>
      ${page+1<pageCount?`<a class="btn secondary" href="${navigate(season,page+1)}">下一页</a>`:''}
    </nav>`;
    app.el().innerHTML=window.MediaShelf.nav('movies')
      +`<div class="breadcrumb"><a href="#/movies/${e(category)}">光影课堂</a> › ${e(group.titleZh)}</div>`
      +`<section class="media-catalog"><h2>${e(group.titleZh)}</h2><div class="movie-season-toolbar">${seasonPicker}</div>`
      +pager+`<div class="book-grid">${rows.map(row=>this.movieCard(app,expanded,[row.id,'Season '+season+' Episode '+row.episode_number,'第'+season+'季 · 第'+row.episode_number+'集',row.year],details.playableById)).join('')||'<p>本季暂无已发布剧集。</p>'}</div>`
      +pager+`</section>`;
    const picker=app.el().querySelector('#movieSeasonPicker');
    if(picker)picker.onchange=()=>{location.hash=navigate(Number(picker.value));};
    window.MediaShelf.bindCards(app);
  },
  async selectCloudSource(app, id, movie, button) {
    this.cloudRequest?.abort();
    const controller = new AbortController(), generation = this.generation;
    this.cloudRequest = controller;
    const current = () => generation === this.generation && this.cloudRequest === controller;
    const report = (message, failed = false) => {
      if (!current()) return;
      const status = document.getElementById('moviePlayerStatus');
      if (status) { status.textContent = message; status.classList.toggle('failed', failed); }
    };
    const read = async response => {
      let data;
      try { data = await response.json(); } catch { throw Error('云端解析服务暂时不可用。'); }
      if (!response.ok) throw Error(data.message || '云端解析请求失败。');
      return data;
    };
    const timeout = setTimeout(() => controller.abort(), 150000);
    button.disabled = true; button.textContent = '云端解析源 · 正在解析…';
    report('正在通过 EmbedBandit 云端解析本片，请稍候；当前播放源保持可用。');
    try {
      const tmdbId = Number(movie.tmdbId || movie.directRuleMetadata?.tmdb_id);
      let data = await read(await fetch('/.netlify/functions/movie-cloud', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ provider: 'embedbandit', tmdbId }), signal: controller.signal,
      }));
      if (!current()) return;
      if (data.start) {
        const started = await fetch('/.netlify/functions/movie-cloud-worker', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify(data.start), signal: controller.signal,
        });
        if (started.status !== 202) throw Error('云端解析任务未能启动。');
      }
      while (['queued', 'running'].includes(data.status)) {
        if (!current()) return;
        report(data.message || '正在获取最新播放地址…');
        await new Promise((resolve, reject) => {
          const abort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
          const timer = setTimeout(() => { controller.signal.removeEventListener('abort', abort); resolve(); }, 3000);
          controller.signal.addEventListener('abort', abort, { once: true });
          if (controller.signal.aborted) abort();
        });
        data = await read(await fetch('/.netlify/functions/movie-cloud?job=' + encodeURIComponent(data.id), { cache: 'no-store', signal: controller.signal }));
      }
      if (!current()) return;
      if (data.status !== 'ready') throw Error(data.message || '本次未获取到播放地址。');
      const url = new URL(data.source?.url);
      if (Number(data.tmdbId) !== tmdbId || data.source?.type !== 'hls' || url.protocol !== 'https:' || url.username || url.password) throw Error('云端未返回本片有效的 HLS 地址。');
      this.cleanup();
      await this.renderWatch(app, id, 'cloud', 'cloud', { tmdbId, url: url.href });
    } catch (error) {
      report(error.name === 'AbortError' ? '云端解析等待超时，当前播放源未切换，可稍后重试。' : error.message + ' 当前播放源未切换。', true);
    } finally {
      clearTimeout(timeout);
      if (current()) { this.cloudRequest = null; button.disabled = false; button.textContent = '云端解析源'; }
    }
  },
  async renderWatch(app, id, sourceChoice = 'primary', transportChoice = 'auto', cloudSource = null, classicWeb = false, webCompatibilityUrl = '') {
    const generation = this.generation;
    let embeddedOnly=transportChoice==='embed-only';
    let requestNativeHandoff=transportChoice==='native-handoff';
    const desktopWeb = !/Android|iPhone|iPad|iPod|Mobile|YQXYYAndroid|YQXYYTV/i.test(navigator.userAgent || '') &&
      navigator.userAgentData?.mobile !== true &&
      !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let library=await this.getLibrary(app),episode=null;
    if(generation!==this.generation)return;
    if(!library.playableById.has(id)||library.playableById.get(id)?.catalogSummary||library.playableById.get(id)?.databaseRecord){
      // Both a direct episode link and a clicked movie summary fetch only
      // the selected full row, preserving every manually managed source.
      episode=await window.MovieLibrary?.episode?.(library.playableById.get(id)?.movieResourceId||id,{refresh:true});
      if(generation!==this.generation)return;
      if(!episode&&(library.playableById.get(id)?.catalogSummary||library.playableById.get(id)?.databaseRecord)){
        // The R2 browse index can lag behind an administrator's unpublish.
        // The selected live published record is authoritative for playback.
        app.el().innerHTML='<div class="empty">这部影片暂未上架或已下架。<p><a class="btn" href="#/movies">返回光影课堂</a></p></div>';return;
      }
    }
    // Reuse static catalogues, but always resolve playback lines from live settings.
    library=await this.buildLibrary(app,episode?[episode]:[],true);
    if(generation!==this.generation)return;
    const {series,playableById}=library;
    let movie = playableById.get(id);
    // A newly refreshed browse snapshot must never substitute for a missing live row.
    if(movie?.databaseRecord&&!episode){
      app.el().innerHTML='<div class="empty">这部影片暂未上架或已下架。<p><a class="btn" href="#/movies">返回光影课堂</a></p></div>';return;
    }
    // Formal lesson deep links resolve to the retained original card/series.
    // Keep the old ID for history and existing navigation, the formal ID for data.
    const resourceId=movie?.movieResourceId||id;
    if(movie)id=movie.id;
    const group = series.find(item => item.films.some(([filmId]) => filmId === id));
    if (!movie || !group) { app.el().innerHTML = '<div class="empty">这部影片暂未添加授权播放源。<p><a class="btn" href="#/movies">返回光影课堂</a></p></div>'; return; }
    let nav=null;
    if(group.dynamicTv){
      try{nav=await this.episodeNavigation(movie,group);}catch(error){console.warn('Episode list unavailable',error);}
      if(generation!==this.generation)return;
      this.watchReturn='#/movie-series/'+group.id+'/s'+(movie.directRuleMetadata?.season_number||1)+'-p'+Math.max(0,Math.floor((nav?.rows.filter(row=>Number(row.season_number)===Number(movie.directRuleMetadata?.season_number)).findIndex(row=>row.id===id)||0)/40));
    }else this.watchReturn='#/movie-series/'+group.id;
    const watchMetadata={href:'#/movie/'+id,...(group.dynamicTv?{seriesKey:'film-series-'+group.id,seasonNumber:Number(movie.directRuleMetadata?.season_number||1),episodeId:Number(movie.directRuleMetadata?.episode_number||1)}:{})};
    const pending=this.pendingEpisode?.id===id?this.pendingEpisode:null;
    if(pending)this.pendingEpisode=null;
    const sharedLesson=this.activeMovieLesson(id,resourceId,location.hash);
    if(window.GuestContent?.guest()&&!sharedLesson&&!window.GuestContent.movieAllowed(resourceId,library,group))return window.GuestContent.gate(app);
    const androidApp=/YQXYYAndroid\//i.test(navigator.userAgent||'');
    // Experiment only: an authorized per-device Quark mount, never site/backend credentials.
    const quarkAvailable=androidApp&&!!window.YQXStudyNative&&!group.dynamicTv&&(movie.mediaType||movie.directRuleMetadata?.media_type||'movie')!=='tv';
    const openQuark=(reset=false)=>{if(generation!==this.generation)return;this.cleanup();this.renderWatch(app,id,'quark',reset?'quark-reset':'quark').catch(()=>{});};
    const quarkRow=()=>quarkAvailable?[{label:'夸克网盘（个人资源 · 实验）',mode:'native',group:'个人网盘',selected:false,capability:()=> '原生字幕交互',select:()=>openQuark()}]:[];
    if(quarkAvailable&&(transportChoice==='quark'||transportChoice==='quark-reset')){
      const child=document.createElement('iframe');child.className='video-study-frame';child.title='个人夸克网盘 · 视频精学';child.allow='autoplay; fullscreen; picture-in-picture; microphone';child.allowFullscreen=true;
      const fallback=()=>{if(generation!==this.generation)return;this.cleanup();this.renderWatch(app,id).catch(()=>{});};
      const reportFailure=()=>{if(generation!==this.generation)return;const panel=document.createElement('section');panel.className='empty';
        const msg=document.createElement('p');msg.textContent='个人网盘未能完成播放。请检查授权目录、匹配的影片版本及网盘跳转能力。';panel.append(msg);
        for(const [label,action] of [['重试匹配',()=>openQuark()],['重新配置网盘',()=>openQuark(true)],['返回原播放源',fallback]]){const b=document.createElement('button');b.className='btn secondary';b.textContent=label;b.onclick=action;panel.append(b);}
        this.disposeHandoff?.();app.el().replaceChildren(panel);
      };
      const context={frame:child,url:'https://quark-session.invalid/video.mp4',quark:{resourceId,tmdb:Number(movie.tmdbId||movie.directRuleMetadata?.tmdb_id)||0,zh:movie.titleZh||'',en:movie.title||'',reset:transportChoice==='quark-reset'},
        duration:null,position:0,movieResourceId:resourceId,offsetSource:'quark-personal',lessonPack:sharedLesson?.pack||null,
        meta:{id:'movie-study-'+String(id).replace(/[^a-zA-Z0-9_-]/g,'-'),title_en:movie.title||'',title_zh:movie.titleZh||movie.title||'',series:'光影课堂',tmdb_id:movie.tmdbId,source_label:'个人夸克网盘'},
        sources:[{...quarkRow()[0],selected:true,select:()=>openQuark()},{label:'重新配置个人网盘',select:()=>openQuark(true)},{label:'原有播放源',select:fallback}],
        ready:()=>generation===this.generation,failed:reportFailure,back:()=>{location.hash=sharedLesson?.back||this.watchReturn||'#/movies';}};
      this.movieStudyContext=context;this.disposeHandoff=()=>{if(this.movieStudyContext===context)this.movieStudyContext=null;child.remove();app.el().classList.remove('video-study-shell','vs-study-landscape-shell');};
      child.src='/assets/video-study/?embed=1&movie=1';app.el().classList.add('video-study-shell');app.el().replaceChildren(child);window.MediaShelf.record('film-'+id,watchMetadata);return;
    }
    const offerQuark=()=>{if(!quarkAvailable)return;const b=document.createElement('button');b.className='btn secondary';b.textContent='个人夸克网盘（实验）';b.onclick=()=>openQuark();app.el().append(b);};
    const pcWatch=desktopWeb&&!sharedLesson;
    if(pcWatch)classicWeb=true;
    const ordinaryAndroid=androidApp&&!sharedLesson;
    const productionSources=androidApp&&sharedLesson?this.androidProductionSources(movie,group):null;
    const production=productionSources!==null;
    const ordinarySources=ordinaryAndroid?this.androidOrdinarySources(movie,group):null;
    if(ordinaryAndroid&&!ordinarySources.length){app.el().innerHTML='<div class="empty">本片暂无已配置的第三方嵌入线路。<p><a class="btn" href="#/movies">返回光影课堂</a></p></div>';offerQuark();return;}
    const browserSources=desktopWeb&&!production&&!pcWatch?this.browserProductionSources(movie,group):null;
    const pcSources=pcWatch?this.desktopWatchSources(movie):null;
    const pcDub=pcWatch&&(movie.originalEmbedSources||[]).some(s=>/\bDUB\b/i.test(s.label||''));
    // Retain an existing configured browser catalogue if none of the curated
    // lines are present; never make a previously playable title disappear.
    const browserCurated=Array.isArray(browserSources)&&browserSources.length>0;
    if(production&&!productionSources.length){app.el().innerHTML='<div class="empty">本片尚无已配置的新版播放线路。<p><a class="btn" href="#/movies">返回光影课堂</a></p></div>';offerQuark();return;}
    const browserDub=browserCurated&&browserSources.some(s=>s.englishDub);
    const localWeb=desktopWeb&&!production&&!classicWeb;
    const localWaiting=localWeb&&(transportChoice==='local-wait'||sourceChoice==='primary'&&transportChoice==='auto');
    const localPlayback=localWeb&&transportChoice==='local-extension';
    const localCandidates=localWeb?this.localBrowserSources(movie,group):[];
    const localIndex=/^local-\d+$/.test(sourceChoice)?Number(sourceChoice.slice(6)):0;
    const localSelected=localCandidates[localIndex]||null;
    const directSources=production||browserDub||ordinaryAndroid||pcDub?[]:pcWatch?(movie.directSources||[]).filter(s=>window.SFWebEmbedGuard?.validUrl(s.url)):movie.directSources||[];
    const embeddedAlternatives=pcWatch?pcSources:ordinaryAndroid?ordinarySources:production?productionSources:browserCurated?browserSources:movie.embeddedSources||[];
    let providerIndex=/^provider-\d+$/.test(sourceChoice)?Number(sourceChoice.slice(9)):-1;
    if(ordinaryAndroid){
      if(providerIndex<0||providerIndex>=embeddedAlternatives.length)providerIndex=0;
      requestNativeHandoff=false;embeddedOnly=true;
      sourceChoice='provider-'+providerIndex;transportChoice='embed-only';
    }
    if(production){
      if(providerIndex<0||providerIndex>=embeddedAlternatives.length){
        let preferred=-1;
        if(!embeddedAlternatives[0]?.englishDub){
          try{const saved=JSON.parse(localStorage.getItem("yqx-movie-playback-mode")||"null");
            if(saved){preferred=embeddedAlternatives.findIndex(s=>s.playbackMode===saved.mode&&s.number===saved.number);
              if(preferred<0)preferred=embeddedAlternatives.findIndex(s=>s.playbackMode===saved.mode);}
          }catch{}
        }
        providerIndex=preferred>=0?preferred:0;
      }
      // The selected row, not a stale transport argument, owns the playback mode.
      const chosen=embeddedAlternatives[providerIndex];
      requestNativeHandoff=chosen.playbackMode==="native";
      embeddedOnly=!requestNativeHandoff;
      sourceChoice='provider-'+providerIndex;transportChoice=requestNativeHandoff?'native-handoff':'embed-only';
    }
    if(pcWatch){
      requestNativeHandoff=false;
      const requestedDirect=/^direct-\d+$/.test(sourceChoice)?Number(sourceChoice.slice(7)):-1;
      if(directSources[requestedDirect]||!pcSources.length&&directSources.length){
        sourceChoice='direct-'+(directSources[requestedDirect]?requestedDirect:0);
        providerIndex=-1;embeddedOnly=false;transportChoice='auto';
      }else if(pcSources.length){
        if(providerIndex<0||providerIndex>=pcSources.length)providerIndex=0;
        sourceChoice='provider-'+providerIndex;transportChoice='embed-only';embeddedOnly=true;
      }else{
        app.el().innerHTML='<div class="empty">本片暂无可用的已配置网页播放源。<p><a class="btn" href="#/movies">返回光影课堂</a></p></div>';return;
      }
    }
    if(browserCurated&&!localWaiting&&!localPlayback&&(browserDub||transportChoice!=="cloud"&&transportChoice!=="dulo-direct"&&!/^direct-\d+$/.test(sourceChoice))){
      if(providerIndex<0||providerIndex>=embeddedAlternatives.length||embeddedAlternatives[providerIndex].webUnavailable){
        let saved=null;try{saved=JSON.parse(localStorage.getItem("yqx-web-movie-playback-mode")||"null")}catch{}
        const preferred=browserDub?-1:embeddedAlternatives.findIndex(x=>!x.webUnavailable&&x.playbackMode===saved?.mode&&x.number===saved?.number);
        const firstProtocol=embeddedAlternatives.findIndex(x=>!x.webUnavailable&&x.playbackMode==="protocol");
        providerIndex=preferred>=0?preferred:firstProtocol>=0?firstProtocol:embeddedAlternatives.findIndex(x=>!x.webUnavailable);
      }
      requestNativeHandoff=false;embeddedOnly=true;sourceChoice='provider-'+providerIndex;transportChoice='embed-only';
    }
    const selectedProvider=embeddedAlternatives[providerIndex];
    const webviewIndex=production&&selectedProvider?.playbackMode==="native"?embeddedAlternatives.findIndex(s=>s.number===selectedProvider.number&&s.playbackMode==="webview"):-1;
    const fallbackProviderIndex=webviewIndex>=0?webviewIndex:providerIndex;
    if((transportChoice==='embed'||embeddedOnly||requestNativeHandoff)&&embeddedAlternatives[providerIndex])movie={...movie,embedUrl:embeddedAlternatives[providerIndex].url,sourceLabel:embeddedAlternatives[providerIndex].label,backupSources:[],playerMode:'embed-fallback'};
    const embedSources=(production||browserCurated||ordinaryAndroid||pcWatch?[]:movie.backupSources||[]).map((source,index)=>({...source,index})).filter(source=>source.embedded);
    const directIndex=/^direct-\d+$/.test(sourceChoice)?Number(sourceChoice.slice(7)):0;
    const direct=!localWaiting&&!localPlayback&&transportChoice!=='embed'&&!embeddedOnly&&!requestNativeHandoff&&transportChoice!=='dulo-direct'&&transportChoice!=='cloud'&&directSources[directIndex];
    if(direct)movie={...movie,embedUrl:'',hlsUrl:direct.url,backupHlsUrl:'',backupSources:[],playerMode:'catalog-direct',sourceLabel:direct.label};
    if(localPlayback){
      if(cloudSource?.resourceId!==resourceId)return;
      let u;try{u=new URL(cloudSource.url);if(u.protocol!=='https:'||u.username||u.password||u.port||!/\.(m3u8|mp4)$/i.test(u.pathname))throw Error()}catch{return;}
      movie={...movie,embedUrl:'',hlsUrl:u.href,backupHlsUrl:'',backupSources:[],playerMode:'local-extension',sourceLabel:localSelected?.label||'本地播放助手'};
    }
    if(transportChoice==='cloud'){
      if(!cloudSource||Number(movie.tmdbId||movie.directRuleMetadata?.tmdb_id)!==cloudSource.tmdbId)return;
      movie={...movie,embedUrl:'',hlsUrl:cloudSource.url,backupHlsUrl:'',backupSources:[],playerMode:'cloud-direct',sourceLabel:'云端解析源'};
    }
    if(transportChoice==='dulo-direct'){
      app.el().innerHTML='<section class="empty"><p role="status">正在获取本片当前可用线路…</p></section>';
      try{
        const response=await fetch('/.netlify/functions/movie-stream?id='+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(15000)}),data=await response.json();
        if(generation!==this.generation)return;
        if(!response.ok||!data.url)throw Error(data.error||'暂未获取到播放线路');
        movie={...movie,embedUrl:'',hlsUrl:data.url,playerMode:'dulo-direct',sourceLabel:'Dulo 实时直链'};
      }catch(error){
        if(generation!==this.generation)return;
        app.el().innerHTML=`<section class="empty"><h2>暂未获取到影片线路</h2><p>${this.escape(app,error.message)}</p><button type="button" class="btn" id="movieResolveRetry">重试获取</button> <button type="button" class="btn secondary" id="movieReturnDulo">使用 Dulo 播放器</button></section>`;
        document.getElementById('movieResolveRetry').onclick=()=>{this.cleanup();this.renderWatch(app,id,'primary','dulo-direct');};
        document.getElementById('movieReturnDulo').onclick=()=>{this.cleanup();this.renderWatch(app,id);};return;
      }
    }
    const backups = this.backupSources(movie);
    const hasBackup = backups.length > 0;
    const index = sourceChoice === 'backup' ? 0 : /^backup-\d+$/.test(sourceChoice) ? Number(sourceChoice.slice(7)) : -1;
    const usingBackup = index >= 0 && index < backups.length;
    const selectedChoice = direct ? `direct-${directIndex}` : usingBackup ? (index === 0 ? 'backup' : `backup-${index}`) : 'primary';
    const {url: sourceUrl, embedded} = localWaiting?{url:'',embedded:false}:localPlayback?{url:movie.hlsUrl,embedded:false}:this.playbackSource(movie, usingBackup ? backups[index] : false);
    // Compatibility is a transient explicit choice for this exact source URL.
    // A different source, film or ordinary route navigation starts protected.
    const webCompatibility=!!(desktopWeb&&embedded&&sourceUrl&&sourceUrl===webCompatibilityUrl);
    // Logical provider/line identity, not short-lived resolved HLS tokens.
    const offsetSource=[sourceChoice,transportChoice,movie.sourceLabel||"",movie.playerMode||""].join("|");
     const switchProvider=(n)=>{if(generation!==this.generation)return;const chosen=embeddedAlternatives[n];if(!chosen||chosen.webUnavailable)return;
      if((production||browserCurated)&&!chosen.englishDub){try{localStorage.setItem(browserCurated?"yqx-web-movie-playback-mode":"yqx-movie-playback-mode",JSON.stringify({mode:chosen.playbackMode,number:chosen.number}));}catch{}}
      this.cleanup();this.renderWatch(app,id,'provider-'+n,'embed-only').catch(()=>{});};
    const modeSources=(current,observed=()=> "待检测")=>[...quarkRow(),...embeddedAlternatives.map((s,n)=>({
      label:s.englishDub?s.label:s.label.replace(/ · (原生播放器|WebView控制|专用接口)$/,""),
      selected:n===current,mode:s.englishDub?"dub":s.playbackMode,
      disabled:!!s.webUnavailable,hint:s.webHint||"",
      group:s.englishDub?"英配线路":s.playbackMode==="native"?"原生播放":s.playbackMode==="webview"?"通用交互":s.playbackMode==="embed"?"网页嵌入":"专用接口",
      capability:()=>s.playbackMode==="native"?"原生模式":observed(s.url,s.playbackMode),select:()=>switchProvider(n)
    }))];
    // Full films and formal lessons use one subtitle workspace. The existing
    // browser guard remains mandatory; Android native handoff stays separate.
    const webDirectRows=()=>directSources.map((s,n)=>({label:s.label,mode:"direct",group:"网页直链",selected:!localWaiting&&!localPlayback&&!embedded&&directIndex===n,select:()=>{if(generation!==this.generation)return;this.cleanup();this.renderWatch(app,id,'direct-'+n,'auto').catch(()=>{});}}));
    const chooseLocal=n=>{if(generation!==this.generation)return;this.cleanup();this.renderWatch(app,id,'local-'+n,'local-wait').catch(()=>{});};
    const localRows=()=>localWeb?(localCandidates.length?localCandidates.map((s,n)=>({label:s.label,mode:'local',group:'动态直链',selected:(localWaiting||localPlayback)&&n===localIndex,select:()=>chooseLocal(n)})):[{label:'授权直链导入',mode:'local',group:'动态直链',selected:localWaiting||localPlayback,select:()=>chooseLocal(0)}]):[];
    const localContext=()=>localWeb?{localWaiting,localPlayback,localCandidates,localSelected,localIndex,chooseLocal,localImport:result=>{
      if(generation!==this.generation||result?.resourceId!==resourceId||result.sourcePage!==(localSelected?.url||""))return false;
      this.cleanup();this.renderWatch(app,id,'local-'+localIndex,'local-extension',{resourceId,url:result.url}).catch(()=>{});return true;
    }}:{};
    const webStudyRows=(current,observed)=>[...localRows(),...webDirectRows(),...modeSources(current,observed).filter(s=>s.mode!=="native").map(s=>({...s,mode:s.mode==="dub"?"dub":"embed",group:"第三方备用"}))];
    if(embedded&&sourceUrl&&!requestNativeHandoff&&!classicWeb&&(desktopWeb||androidApp&&!!sharedLesson)){
      const child=document.createElement('iframe');child.className='video-study-frame';child.title='光影课堂 · 第三方字幕学习';child.allow='autoplay; fullscreen; picture-in-picture; microphone';child.allowFullscreen=true;
      const switchTo=(choice,transport)=>{if(generation!==this.generation)return;this.cleanup();this.renderWatch(app,id,choice,transport).catch(()=>{});};
      const results=this.embedCapabilityResults||(this.embedCapabilityResults=new Map());
      const resultKey=(url,mode)=>JSON.stringify([resourceId,url,mode||"auto"]);
      const observed=(url,mode)=>results.get(resultKey(url,mode))||"待检测";
      const recordCapability=value=>{if(generation!==this.generation)return;const k=resultKey(sourceUrl,selectedProvider?.playbackMode);results.delete(k);results.set(k,value);while(results.size>120)results.delete(results.keys().next().value);};
      const reopen=(classic=false,compat=webCompatibility)=>{if(generation!==this.generation)return;this.cleanup();this.renderWatch(app,id,sourceChoice,transportChoice,null,classic,compat?sourceUrl:'').catch(()=>{});};
      const webGuard=desktopWeb?window.SFWebEmbedGuard:null;
      const context={frame:child,url:sourceUrl,embedded:true,duration:null,position:0,movieResourceId:resourceId,offsetSource,recordCapability,
        playbackMode:production?selectedProvider?.playbackMode:desktopWeb?"protocol":"auto",
        lessonPack:sharedLesson?.pack||null,
        ...localContext(),
        desktopWeb,secureEmbed:desktopWeb?(frame=>!!webGuard?.secure(frame,sourceUrl,window.location.origin,{strict:webGuard.strictMode(),compatibility:webCompatibility})):null,
        addGuardControls:desktopWeb?((host,frame,onClose)=>webGuard?.addControls(host,frame,()=>reopen(false),onClose,{inside:true,compatibility:webCompatibility,onCompatibility:enabled=>reopen(false,enabled)})):null,
        classicPlayback:desktopWeb&&!sharedLesson?()=>reopen(true):null,reloadEmbed:()=>reopen(false),
        subtitleLookup:{query:movie.mediaType==='tv'?(movie.directRuleMetadata?.series_title||group.titleEn||group.title||group.titleZh||''):(movie.title||movie.titleZh||''),year:movie.year||'',mediaType:movie.mediaType==='tv'?'tv':'movie',season:Number(movie.directRuleMetadata?.season_number||1),episode:Number(movie.directRuleMetadata?.episode_number||1)},
        meta:{id:'movie-study-'+String(id).replace(/[^a-zA-Z0-9_-]/g,'-'),title_en:movie.title||'',title_zh:movie.titleZh||movie.title||'',series:'光影课堂',tmdb_id:movie.tmdbId,source_label:movie.sourceLabel},
        sources:production?modeSources(providerIndex,observed):localWeb?webStudyRows(providerIndex,observed):[...directSources.map((s,n)=>({label:s.label,capability:()=>desktopWeb?"网页直链":"原生播放",select:()=>switchTo('direct-'+n,'auto')})),...(desktopWeb&&providerIndex<0&&index<0?[{label:movie.sourceLabel||"默认第三方播放器",selected:true,capability:()=>observed(sourceUrl),select:()=>reopen(false)}]:[]),...embeddedAlternatives.map((s,n)=>({label:s.label,selected:s.url===sourceUrl,capability:()=>observed(s.url),select:()=>switchTo('provider-'+n,'embed-only'),native:!desktopWeb&&s.autoHandoff?()=>switchTo('provider-'+n,'native-handoff'):null})),...embedSources.map(s=>({label:s.label,selected:s.url===sourceUrl,capability:()=>observed(s.url),select:()=>switchTo(s.index===0?'backup':'backup-'+s.index,'embed-only')}))],
        ready:()=>generation===this.generation,failed:()=>{},back:()=>{location.hash=sharedLesson?.back||this.watchReturn||'#/movies';},
        prev:!sharedLesson&&nav?.prev?()=>this.goEpisode(nav.prev.id):null,next:!sharedLesson&&nav?.next?()=>this.goEpisode(nav.next.id):null};
      this.movieStudyContext=context;
      this.disposeHandoff=()=>{if(this.movieStudyContext===context)this.movieStudyContext=null;child.remove();app.el().classList.remove('video-study-shell','vs-study-landscape-shell');};
      child.src='/assets/video-study/?embed=1&movie=1';app.el().classList.add('video-study-shell');app.el().replaceChildren(child);
      window.MediaShelf.record('film-'+id,watchMetadata);return;
    }
    if((sharedLesson||desktopWeb&&!classicWeb)&&!embedded&&(sourceUrl||localWaiting)){
      const child=document.createElement('iframe');child.className='video-study-frame';child.title='电影分集精学';child.allow='autoplay; fullscreen; picture-in-picture; microphone';child.allowFullscreen=true;
      const back=()=>{location.hash=sharedLesson?.back||this.watchReturn||'#/movies';};
      this.movieStudyContext={frame:child,url:localWaiting?'':new URL(sourceUrl,location.href).href,...localContext(),duration:null,position:(sharedLesson?.pack?.media?.segment_start_ms||0)/1000,movieResourceId:resourceId,offsetSource,lessonPack:sharedLesson?.pack||null,desktopWeb,
        meta:{id:'movie-study-'+String(id).replace(/[^a-zA-Z0-9_-]/g,'-'),title_en:movie.title||'',title_zh:movie.titleZh||movie.title||'',series:'光影课堂',tmdb_id:movie.tmdbId},
        sources:desktopWeb?webStudyRows(-1):null,
        ready:()=>generation===this.generation,failed:()=>{},back};
      this.disposeHandoff=()=>{if(this.movieStudyContext?.frame===child)this.movieStudyContext=null;child.remove();app.el().classList.remove('video-study-shell','vs-study-landscape-shell');};
      child.src='/assets/video-study/?embed=1&movie=1';app.el().classList.add('video-study-shell');app.el().replaceChildren(child);return;
    }
    const e = value => this.escape(app, value);
    const sourceControl = '';
    const directLink = !embedded && this.mediaUrl(sourceUrl) !== sourceUrl ? `<a class="btn secondary" href="${e(sourceUrl)}" target="_blank" rel="noopener noreferrer">直接打开播放</a>` : '';
    const subtitleTrack = movie.subtitleUrl ? `<track kind="subtitles" src="${e(movie.subtitleUrl)}" srclang="${e(movie.subtitleLang || 'en')}" label="${e(movie.subtitleLabel || 'English')}" default>` : '';
    app.el().innerHTML = `<div class="movie-watch-frame"><video controls playsinline preload="metadata" aria-label="${e(movie.titleZh)}">${subtitleTrack}</video></div><div class="movie-player-status" id="moviePlayerStatus" role="status" aria-live="polite"></div><div class="movie-section-heading"><h2>同系列影片</h2></div><div class="book-grid media-related-grid">${group.films.filter(([filmId]) => filmId !== id&&(!window.GuestContent?.guest()||window.GuestContent.movieAllowed(filmId,library,group))).map(film => this.movieCard(app, group, film, playableById)).join('')}</div>`;
    const player = app.el().querySelector('video');
    const lines=document.createElement('div');lines.className='movie-source-menu';lines.setAttribute('role','menu');lines.setAttribute('aria-label','播放源');lines.hidden=true;
    const heading=document.createElement('div');heading.className='movie-source-heading';heading.innerHTML='<strong>播放源</strong><button type="button" aria-label="关闭播放源">×</button>';lines.append(heading);
    directSources.forEach((source,n)=>{
      const button=document.createElement('button');button.type='button';button.className='btn secondary';button.textContent=source.label;
      button.setAttribute('aria-pressed',String(!!direct&&directIndex===n));
      button.onclick=()=>{this.cleanup();this.renderWatch(app,id,`direct-${n}`);};lines.append(button);
    });
    const embedButton=document.createElement('button');embedButton.type='button';embedButton.className='btn secondary';embedButton.textContent='第三方播放器';embedButton.setAttribute('aria-pressed',String(embedded&&!usingBackup&&providerIndex<0));
    embedButton.onclick=()=>{this.cleanup();this.renderWatch(app,id,'primary','embed');};
    const primaryDirect=lines.querySelector(':scope > button');
    if(!production&&!browserCurated&&!ordinaryAndroid&&!pcWatch)(primaryDirect||heading).after(embedButton);
    const cloudTmdb = Number(movie.tmdbId || movie.directRuleMetadata?.tmdb_id);
    if(desktopWeb&&!pcWatch&&!localWeb&&!browserCurated&&!group.dynamicTv&&(movie.mediaType||movie.directRuleMetadata?.media_type||'movie')!=='tv'&&Number.isSafeInteger(cloudTmdb)&&cloudTmdb>0){
      const cloudButton=document.createElement('button');cloudButton.type='button';cloudButton.className='btn secondary';cloudButton.textContent='云端解析源';cloudButton.dataset.movieCloudSource='true';
      cloudButton.setAttribute('aria-pressed',String(transportChoice==='cloud'));
      cloudButton.onclick=()=>this.selectCloudSource(app,id,movie,cloudButton);
      embedButton.after(cloudButton);
    }
    embedSources.forEach(source=>{const button=document.createElement('button');button.type='button';button.textContent=source.label||`第三方备用 ${source.index+1}`;button.setAttribute('aria-pressed',String(embedded&&index===source.index));button.onclick=()=>{this.cleanup();this.renderWatch(app,id,source.index===0?'backup':`backup-${source.index}`,'embed');};lines.append(button);});
    embeddedAlternatives.forEach((source,n)=>{const button=document.createElement('button');button.type='button';button.textContent=(source.label||`第三方线路 ${n+1}`)+(source.webHint?" · "+source.webHint:"");button.disabled=!!source.webUnavailable;button.setAttribute('aria-pressed',String(embedded&&providerIndex===n));button.onclick=()=>switchProvider(n);lines.append(button);});
    if(quarkAvailable){const b=document.createElement('button');b.type='button';b.textContent='夸克网盘（个人资源 · 实验）';b.onclick=()=>openQuark();lines.append(b);}
    window.MediaShelf.bindCards(app);
    const report = (message, failed=false) => { if (generation !== this.generation) return; const status = document.getElementById('moviePlayerStatus'); if (status) { status.textContent = message; status.classList.toggle('failed', failed); } };
    if (embedded) {
      const frame = document.createElement('iframe');
      frame.title = `${movie.titleZh} · 本站嵌入播放器`;
      frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'no-referrer';
      // PC: all third-party frames use the shared guard before any navigation.
      // Native Android/mobile behavior is deliberately unchanged.
      if (desktopWeb) {
        const guard=window.SFWebEmbedGuard;
        if(!guard?.secure(frame,sourceUrl,window.location.origin,{strict:guard.strictMode(),compatibility:webCompatibility})){
          report('已阻止不安全的第三方播放地址，请选择其他线路。',true);
          const stage=app.el().querySelector('.movie-watch-frame');
          stage.replaceChildren();this.attachSourceMenu(stage,lines,true);return;
        }
      }
      const stage=app.el().querySelector('.movie-watch-frame');
      stage.replaceChildren(frame);
      this.attachSourceMenu(stage,lines,true);
      if(requestNativeHandoff&&sharedLesson&&fallbackProviderIndex!==providerIndex){const openStudy=document.createElement('button');openStudy.type='button';openStudy.className='btn secondary';openStudy.textContent='使用本线路 WebView 字幕学习';openStudy.onclick=()=>switchProvider(fallbackProviderIndex);stage.after(openStudy);}
      if(desktopWeb){
        const reopenClassic=(compat=webCompatibility)=>{if(generation!==this.generation)return;this.cleanup();this.renderWatch(app,id,sourceChoice,transportChoice,null,classicWeb,compat?sourceUrl:'').catch(()=>{});};
        window.SFWebEmbedGuard.addControls(stage,frame,()=>reopenClassic(),null,{compatibility:webCompatibility,onCompatibility:enabled=>reopenClassic(enabled)});
      }
      if(nav)this.attachEpisodeNavigation(stage,nav,movie);
      this.frame=frame;
      const nextEmbeddedSource=()=>{
        if(generation!==this.generation)return;
        if(desktopWeb){report('当前第三方线路暂未就绪，可继续等待或手动选择其他播放源。',true);return;}
        if(hasBackup&&index+1<backups.length){
          const next=index+1,choice=next===0?'backup':`backup-${next}`;
          report(`当前嵌入线路未能加载，正在自动尝试 ${backups[next].label||'下一条备用线路'}…`);
          this.cleanup();this.renderWatch(app,id,choice,'embed').catch(()=>{});
        }else if(providerIndex+1<embeddedAlternatives.length){
          const next=providerIndex+1;this.cleanup();this.renderWatch(app,id,`provider-${next}`,'embed').catch(()=>{});
        }else{
          report('第三方线路未能加载，请使用画面内的“播放源”切换其他线路。',true);
        }
      };
      const handoffSource=production&&sharedLesson&&!embeddedOnly?embeddedAlternatives[providerIndex]:null;
      if(sharedLesson){const back=document.createElement('a');back.href=sharedLesson.back;back.className='btn secondary';back.textContent='返回分集目录';app.el().append(back);}
      const handoff=(action,extra={})=>{if(!handoffSource?.autoHandoff)return;try{window.YQXMovieHandoff?.postMessage(JSON.stringify({action,route:location.hash,revision:generation,host:new URL(sourceUrl).hostname,englishDub:!!handoffSource.englishDub,tv:movie.mediaType==='tv',...extra}));}catch(e){}};
      // Use the real video-study screen with its existing native player slot,
      // subtitle clock and learning controls. Keep the embed until native ready.
      if(handoffSource?.autoHandoff){
        const reuse09=handoffSource.number===9;
        const diagnostic=document.createElement('p');
        diagnostic.hidden=true;diagnostic.style.cssText='font-size:12px;line-height:1.5;color:var(--muted);margin:8px 12px';
        if(reuse09)stage.after(diagnostic);
        const details={NO_MEDIA:'未检测到符合条件的媒体',MEDIA_VALIDATION_REJECTED:'媒体时长、画面或音轨校验未通过',PREFLIGHT_ERROR:'原生预检播放失败',PREFLIGHT_TIMEOUT:'原生预检超时',STUDY_OFFER_REJECTED:'精学页面未接受交接',STUDY_ATTACH_TIMEOUT:'精学播放器交接超时',STUDY_ATTACH_FAILED:'精学播放器交接失败',PREPARED_NOT_READY:'已验证播放器不再就绪'};
        this.onNativeHandoffStatus=(key,state,detail)=>{
          if(!reuse09||generation!==this.generation||key!==location.hash+'|'+generation+'|'+new URL(sourceUrl).hostname||state!=='failed')return;
          diagnostic.hidden=false;diagnostic.textContent='09 · 原生切换未完成：'+(details[detail]||'媒体暂不可用')+'。保留第三方播放器。';
        };
        let attempt=null,studyFrame=null,switched=false,deadline=null;
        const disposeAttempt=()=>{
          clearTimeout(deadline);deadline=null;
          if(this.movieStudyContext?.frame===studyFrame)this.movieStudyContext=null;
          const old=studyFrame;studyFrame=null;attempt=null;
          old?.remove();
        };
        this.disposeHandoff=()=>{disposeAttempt();this.acceptWebHandoff=null;this.onNativeHandoffStatus=null;diagnostic.remove();app.el().classList.remove('video-study-shell','vs-study-landscape-shell');};
        this.acceptWebHandoff=(key,url,offer,duration,position)=>{
          if(generation!==this.generation||!frame.isConnected||switched||attempt!==null||
            key!==location.hash+'|'+generation+'|'+new URL(sourceUrl).hostname)return false;
          try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||!u.pathname.toLowerCase().endsWith('.m3u8'))return false;}catch{return false;}
          attempt=offer;
          const child=document.createElement('iframe');
          child.className='video-study-frame';child.title='光影课堂 · 视频精学';
          child.allow='autoplay; fullscreen; picture-in-picture; microphone';child.allowFullscreen=true;
          child.style.cssText='position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;';
          studyFrame=child;
          const fallback=()=>{
            if(generation!==this.generation)return;
            const retryNative=!!this.movieStudyContext?.reusedEpisode;
            this.cleanup();app.el().classList.remove('video-study-shell','vs-study-landscape-shell');
            this.renderWatch(app,id,'provider-'+(retryNative?providerIndex:fallbackProviderIndex),retryNative?'native-handoff':'embed-only').catch(()=>{});
          };
          const failed=()=>{
            if(generation!==this.generation||studyFrame!==child)return;
            if(switched){fallback();return;}
            disposeAttempt();handoff('result',{offer,ok:false});
          };
          const ready=()=>{
            if(generation!==this.generation||studyFrame!==child||switched||!frame.isConnected)return false;
            switched=true;clearTimeout(deadline);deadline=null;
            this.acceptWebHandoff=null;
            this.disposeEmbedMessages?.();this.disposeEmbedMessages=null;
            this.disposeSources?.();this.disposeSources=null;
            if(this.nativeStartTimer){clearTimeout(this.nativeStartTimer);this.nativeStartTimer=null;}
            frame.src='about:blank';this.frame=null;
            for(const element of [...app.el().children])if(element!==child)element.remove();
            child.removeAttribute('style');app.el().classList.add('video-study-shell');
            handoff('result',{offer,ok:true});
            return true;
          };
          this.movieStudyContext={frame:child,url,duration,position,movieResourceId:resourceId,offsetSource,englishDub:!!handoffSource.englishDub,lessonPack:sharedLesson?.pack||null,preparedOffer:reuse09?offer:null,
            subtitleLookup:{query:movie.mediaType==="tv"?(movie.directRuleMetadata?.series_title||group.titleEn||group.title||group.titleZh||""):(movie.title||movie.titleZh||""),year:movie.year||"",mediaType:movie.mediaType==="tv"?"tv":"movie",season:Number(movie.directRuleMetadata?.season_number||1),episode:Number(movie.directRuleMetadata?.episode_number||1)},
            meta:{id:'movie-study-'+String(id).replace(/[^a-zA-Z0-9_-]/g,'-'),title_en:movie.title||'',title_zh:movie.titleZh||movie.title||'',series:'光影课堂',tmdb_id:movie.tmdbId,season_number:movie.directRuleMetadata?.season_number,episode_number:movie.directRuleMetadata?.episode_number,source_label:handoffSource.label,english_dub:!!handoffSource.englishDub},
            sources:modeSources(providerIndex),
            ready,failed,back:sharedLesson?()=>{location.hash=sharedLesson.back;}:()=>{location.hash=this.watchReturn||'#/movies';}};
          deadline=setTimeout(failed,18000);
          child.src='/assets/video-study/?embed=1&movie=1';app.el().append(child);
          return true;
        };
      }
      const onMessage=event=>{
        if(generation!==this.generation||!frame.isConnected||event.source!==frame.contentWindow||event.origin!==new URL(sourceUrl).origin||event.data?.type!=='PLAYER_EVENT')return;
        const state=event.data.data?.event;
        if(['play','playing','timeupdate'].includes(state)){const duration=Number(event.data.data?.duration),position=Number(event.data.data?.currentTime);if(Number.isFinite(duration)&&duration>0)handoff('progress',{duration,position:Number.isFinite(position)?position:0});}
        if(state==='unavailable'||state==='error'){
          report('第三方报告本片暂不可用，请尝试备用线路。',true);
          if((hasBackup&&index+1<backups.length)||providerIndex+1<embeddedAlternatives.length)nextEmbeddedSource();
        }
        if(['play','playing','timeupdate'].includes(state))report('第三方播放器正在播放。');
      };
      window.addEventListener('message',onMessage);this.disposeEmbedMessages=()=>window.removeEventListener('message',onMessage);
      let frameLoaded=false;
      frame.addEventListener('load',()=>{
        if(generation!==this.generation||!frame.isConnected)return;
        frameLoaded=true;
        if(this.nativeStartTimer){clearTimeout(this.nativeStartTimer);this.nativeStartTimer=null;}
        report(`${usingBackup?(backups[index].label||'备用线路'):movie.sourceLabel}页面已打开，请在画面内播放。若无法播放，请使用“播放源”切换线路${desktopWeb?(webCompatibility?'（兼容播放已开启，请留意第三方弹窗与跳转）':'（安全隔离已开启；如播放器提示 Sandbox 拒播，可选择其他线路或使用下方兼容播放）'):''}。`);
        if(generation===this.generation)window.MediaShelf.record('film-'+id,watchMetadata);
      });
      frame.addEventListener('error',()=>{if(frame.isConnected)nextEmbeddedSource();});
      report('正在加载本站嵌入播放器…');
      this.nativeStartTimer=setTimeout(()=>{if(generation===this.generation&&!frameLoaded)nextEmbeddedSource();},18000);
      handoff('begin');
      frame.src=sourceUrl;
      return;
    }
    this.player = player;
    player.dataset.castUrl=sourceUrl;
    window.MediaShelf.bindPlayer(player,'film-'+id,watchMetadata,{resume:true});
    this.disposeSubtitles = window.MovieSubtitles?.mount(app.el(), player, movie, () => this.hls, app, sourceUrl);
    const fullscreen=this.attachMovieControls(app,player,movie,group,nav);
    if(pending?.fullscreen)void fullscreen?.toggle();
    if(pending?.autoplay)player.addEventListener('loadedmetadata',()=>{player.play()?.catch(()=>{});},{once:true});
    this.attachSourceMenu(player.closest('.movie-watch-frame'),lines,false);
    this.attachDirectPoster(player,movie);
    const mediaUrl = movie.playerMode==='dulo-direct'?sourceUrl:this.mediaUrl(sourceUrl);
    const native = player.canPlayType('application/vnd.apple.mpegurl');
    const safari = /Safari/i.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg|Android/i.test(navigator.userAgent);
    // Native media requests do not need fetch/XHR CORS access. On supported
    // browsers keep these sources direct, avoiding the overseas relay hop.
    const directNative = !!native && mediaUrl !== sourceUrl && transportChoice !== 'relay';
    const clearNativeTimer = () => {
      if (generation !== this.generation) return;
      if (this.nativeStartTimer) { clearTimeout(this.nativeStartTimer); this.nativeStartTimer = null; }
    };
    const nextAfterDirectFailure = () => {
      if (generation !== this.generation || !player.isConnected) return;
      clearNativeTimer();
      if(desktopWeb){report('当前线路暂不可用，请手动选择其他播放源。',true);return;}
      // One bad direct source must not strand the user. Continue through
      // saved direct URLs, then the TMDB iframe providers. Do not loop.
      const nextIndex=directIndex+1;
      if (direct && nextIndex<directSources.length) {
        report('当前直链不可用，正在尝试下一条直链…');
        this.cleanup();
        this.renderWatch(app,id,'direct-'+nextIndex).catch(()=>{});
      } else if (embeddedAlternatives.length) {
        report('直链播放失败，正在尝试 TMDB 备用播放器…');
        this.cleanup();
        this.renderWatch(app,id,'provider-0','embed').catch(()=>{});
      } else report('所有已配置播放线路均不可用，请稍后重试。',true);
    };
    const fallback = () => {
      if (generation !== this.generation || !player.isConnected) return;
      if(desktopWeb){report('当前直连线路暂未就绪，可继续等待或手动选择其他播放源。',true);return;}
      this.cleanup();
      this.renderWatch(app, id, selectedChoice, 'relay').catch(() => {});
    };
    player.addEventListener('loadedmetadata', () => {
      clearNativeTimer();
      report(usingBackup ? '备用片源已就绪，点击播放开始观看。' : '影片已就绪，点击播放开始观看。');
    });
    // Android WebView can leave a rejected cross-origin HLS request pending
    // without surfacing a timely media error. Continue to the next direct
    // line or embedded provider rather than leaving the first source spinning.
    if (!desktopWeb && direct && !embedded) {
      this.nativeStartTimer = setTimeout(() => {
        if (generation === this.generation && player.isConnected && player.readyState < 1)
          nextAfterDirectFailure();
      }, 18000);
    }
    player.addEventListener('playing', () => report('正在播放 · 可使用播放器控制倍速、音量和全屏。'));
    player.addEventListener('waiting', () => { if (!player.paused) report(directLink ? '正在缓冲，请稍候；若持续转圈，可点击“直接打开播放”。' : '正在缓冲，请稍候…'); });
    player.addEventListener('error', () => {
      if (directNative) { fallback(); return; }
      report(desktopWeb?'当前视频无法加载，请手动选择其他播放源。':'当前视频无法加载，尝试备用线路…',true);
      if(movie.playerMode!=='dulo-direct')nextAfterDirectFailure();
    });
    const useNative = url => { player.src = url; this.disposeAdSkip = window.DyttAdSkip?.attach(player, sourceUrl); };
    if(/\.mp4(?:$|[?#])/i.test(sourceUrl)){useNative(sourceUrl);return;}
    if (directNative) {
      report('正在直连加载影片，请稍候…');
      if(!desktopWeb)this.nativeStartTimer = setTimeout(fallback, 15000);
      useNative(sourceUrl);
      return;
    }
    // Retain the previous playback path for other upstreams and old backups.
    if (native && (safari || movie.playerMode==='dulo-direct')) { useNative(mediaUrl); return; }
    try {
      if (!window.Hls) {
        if (!this.libraryPromise) this.libraryPromise = new Promise((resolve, reject) => { const script = document.createElement('script'); script.src = 'assets/vendor/hlsjs-1.5.20/hls.min.js'; script.onload = resolve; script.onerror = () => reject(new Error('播放器组件加载失败')); document.head.append(script); }).catch(error => { this.libraryPromise = null; throw error; });
        await this.libraryPromise;
      }
      if (generation !== this.generation || !player.isConnected) return;
      if (!window.Hls?.isSupported()) {
        if (native) { useNative(mediaUrl); return; }
        throw new Error('当前浏览器不支持 HLS 播放');
      }
      const hls = new window.Hls(movie.playerMode==='dulo-direct'
        ? {renderTextTracksNatively:false,xhrSetup:(xhr,url)=>{try{const source=new URL(sourceUrl),target=new URL(url,sourceUrl),token=source.searchParams.get('_rb'),prefix=source.pathname.slice(0,source.pathname.lastIndexOf('/')+1);if(token&&target.origin===source.origin&&target.pathname.startsWith(prefix)){target.searchParams.set('_rb',token);if(target.href!==url)xhr.open('GET',target.href,true);}}catch{}}}
        : {renderTextTracksNatively:false,manifestLoadingTimeOut:12000,levelLoadingTimeOut:12000,fragLoadingTimeOut:20000});
      this.hls = hls; player._hls=hls;
      hls.on(window.Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        console.warn('Movie HLS fatal error:', data.type, data.details, data.response?.code || '');
        hls.stopLoad();
        report(desktopWeb?'当前视频线路加载失败，请手动选择其他播放源。':'当前视频线路加载失败，尝试备用线路…',true);
        if(movie.playerMode!=='dulo-direct')nextAfterDirectFailure();
      });
      this.disposeAdSkip = window.DyttAdSkip?.attach(player, sourceUrl, hls);
      hls.loadSource(mediaUrl); hls.attachMedia(player);
    } catch (error) {
      report(error.message + '，正在尝试其他播放线路。', true);
      if (!desktopWeb && movie.playerMode !== 'dulo-direct') nextAfterDirectFailure();
    }
  },
  attachSourceMenu(stage,menu,embedded){
    const controller=new AbortController(),buttons=[];
    const toggle=()=>{menu.hidden=!menu.hidden;buttons.forEach(b=>b.setAttribute('aria-expanded',String(!menu.hidden)));stage.classList.add('subtitle-settings-visible');if(!menu.hidden){stage.classList.remove('subtitle-settings-open');stage.querySelector('.subtitle-settings-trigger')?.setAttribute('aria-expanded','false');}};
    const close=()=>{menu.hidden=true;buttons.forEach(b=>b.setAttribute('aria-expanded','false'));};
    const hosts=embedded?[stage]:[stage.querySelector('.sf-desktop-player-controls'),stage.closest('.sf-full-movie-player')?.querySelector('.sf-lesson-toolbar')].filter(Boolean);
    for(const host of hosts){const button=document.createElement('button');button.type='button';button.className='movie-source-trigger';button.setAttribute('aria-label','播放源');button.setAttribute('aria-haspopup','menu');button.setAttribute('aria-expanded','false');button.title='播放源';button.innerHTML=host.classList.contains('sf-lesson-toolbar')?'<span>▤</span><small>播放源</small>':'▤';button.onclick=toggle;host.append(button);buttons.push(button);}
    const browser=!/YQXYYAndroid\/|YQXYYTV/i.test(navigator.userAgent||'');
    let webBar=null;
    if(browser){
      webBar=document.createElement('div');webBar.className='web-movie-source-bar';
      const sourceButton=document.createElement('button');sourceButton.type='button';sourceButton.className='btn secondary';sourceButton.textContent='播放源';sourceButton.setAttribute('aria-haspopup','menu');sourceButton.setAttribute('aria-expanded','false');sourceButton.onclick=toggle;webBar.append(sourceButton);buttons.push(sourceButton);stage.after(webBar);
    }
    stage.append(menu);menu.querySelector('[aria-label="关闭播放源"]').onclick=close;
    document.addEventListener('pointerdown',event=>{if(!menu.contains(event.target)&&!buttons.some(b=>b.contains(event.target)))close();},{signal:controller.signal});
    document.addEventListener('keydown',event=>{if(event.key==='Escape')close();},{signal:controller.signal});
    this.disposeSources=()=>{controller.abort();webBar?.remove();};
  },

  // VidFast-style loading artwork for the first-party HLS player. This is
  // presentation only: the selected media URL, HLS instance and controls are
  // unchanged. Use known cover art rather than downloading frames from a stream.
  attachDirectPoster(player,movie){
    const stage=player.closest('.movie-watch-frame');
    if(!stage)return;
    const showArtwork=raw=>{
      if(!stage.isConnected || !player.isConnected || !player.paused)return;
      let url;
      try{
        url=new URL(String(raw||'').trim());
        if(url.protocol!=='https:'||url.username||url.password)return;
      }catch{return;}
      player.poster=url.href;
      stage.querySelector('.movie-start-poster')?.remove();
      const overlay=document.createElement('div');overlay.className='movie-start-poster';
      const image=document.createElement('img');image.className='movie-start-artwork';
      image.src=url.href;image.alt='';image.decoding='async';
      image.onerror=()=>{overlay.remove();player.removeAttribute('poster');};
      const shade=document.createElement('div');shade.className='movie-start-shade';
      const title=document.createElement('strong');title.className='movie-start-title';
      title.textContent=movie.titleZh||movie.title||'';
      const start=document.createElement('button');start.type='button';
      start.className='movie-start-play';start.textContent='▶';
      start.setAttribute('aria-label','播放'+(movie.titleZh||movie.title||'影片'));
      start.onclick=()=>{player.play()?.catch?.(()=>{});};
      overlay.append(image,shade,title,start);stage.append(overlay);
      const hide=()=>overlay.remove();
      player.addEventListener('play',hide,{once:true});
      player.addEventListener('playing',hide,{once:true});
    };
    // Never stretch a vertical catalogue poster into a 16:9 video frame.
    // Explicit editorial background takes precedence. The old fixed image
    // mappings are only fallback artwork; ALL TMDB titles are auto-looked-up.
    const explicit=movie.backdropUrl||movie.backdrop_url;
    if(explicit){showArtwork(explicit);return;}
    const fallback=this.tmdbBackdrops[movie.tmdbId]||'';
    const id=Number(movie.tmdbId),type=movie.mediaType==='tv'?'tv':'movie';
    if(!Number.isSafeInteger(id)||id<1){if(fallback)showArtwork(fallback);return;}
    const key=type+':'+id;
    const cacheKey='sf-movie-backdrop-v1-'+key;
    const cached=this.backdropMemory.get(key);
    if(cached?.url && cached.expires>Date.now()){showArtwork(cached.url);return;}
    try{
      const saved=JSON.parse(localStorage.getItem(cacheKey)||'null');
      if(saved?.expires>Date.now() && /^https:\/\/image\.tmdb\.org\/t\/p\/w1280\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/.test(saved.url||'')){
        this.backdropMemory.set(key,saved);showArtwork(saved.url);return;
      }
    }catch{}
    // Avoid a blank first view while refreshing legacy backgrounds.
    if(fallback)showArtwork(fallback);
    const title=String(movie.tmdbTitle||movie.title||'').trim().slice(0,160);
    const existing=this.backdropRequests.get(key);
    const request=existing||fetch('/.netlify/functions/movie-backdrop?'+new URLSearchParams({
      id:String(id),type,title
    }),{cache:'force-cache',signal:AbortSignal.timeout(10000)})
      .then(response=>response.ok?response.json():null)
      .then(data=>{
        // Accept only the TMDB image CDN, never an arbitrary remote image host.
        const value=String(data?.url||'');
        if(!/^https:\/\/image\.tmdb\.org\/t\/p\/w1280\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/.test(value))return null;
        const entry={url:value,expires:Date.now()+14*24*60*60*1000};
        this.backdropMemory.set(key,entry);
        try{localStorage.setItem(cacheKey,JSON.stringify(entry));}catch{}
        return value;
      }).catch(()=>null).finally(()=>this.backdropRequests.delete(key));
    if(!existing)this.backdropRequests.set(key,request);
    request.then(url=>{if(url)showArtwork(url);});
  },
  // Keep the entry route stable while switching episodes, including across seasons.
  watchOrigin:'', lastRoute:'', watchReturn:'', pendingEpisode:null,
  trackRoute(hash){
    const previous=this.lastRoute;this.lastRoute=hash;if(this.movieLesson?.route!==hash)this.movieLesson=null;
    if(hash.startsWith('#/movie/')&&!previous.startsWith('#/movie/'))this.watchOrigin=previous;
    if(!hash.startsWith('#/movie/')){this.watchOrigin='';this.watchReturn='';this.pendingEpisode=null;}
  },
  exitWatch(){
    if(!location.hash.startsWith('#/movie/'))return false;
    const target=(this.movieLesson?.route===location.hash&&this.movieLesson.back)||this.watchOrigin||this.watchReturn||'#/movies';
    this.pendingEpisode=null;location.replace(target);return true;
  },
  goEpisode(id,player,panel){
    if(!id||location.hash==='#/movie/'+id)return;
    this.pendingEpisode={id,fullscreen:!!panel?.classList.contains('subtitle-page-fullscreen'),autoplay:true};
    player?.pause();location.replace('#/movie/'+id);
  },
  async episodeNavigation(movie,group){
    if(!group.dynamicTv)return null;
    const rows=await window.MovieLibrary.episodeIndex(movie.tmdbId,group.libraryCategory);
    const index=rows.findIndex(row=>row.id===movie.id);
    return {rows,index,prev:index>0?rows[index-1]:null,next:index>=0?rows[index+1]||null:null};
  },
  // Keep all programme navigation OUTSIDE the video rectangle and its controls.
  attachEpisodeNavigation(stage,nav,movie,player=null,panel=null){
    if(!nav)return;
    const anchor=panel||stage;
    const wrapper=document.createElement('section');wrapper.className='movie-episode-navigation';wrapper.setAttribute('aria-label','剧集导航');
    const host=document.createElement('div');host.className='movie-episode-actions';host.setAttribute('role','group');host.setAttribute('aria-label','上一集、下一集和选集');
    wrapper.append(host);anchor.after(wrapper);
    for(const [label,target] of [['上一集',nav.prev],['下一集',nav.next]]){
      const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=!target;b.onclick=()=>{if(target)this.goEpisode(target.id,player,panel);};host.append(b);
    }
    this.attachEpisodePicker(wrapper,host,nav,movie,player,panel);
    return wrapper;
  },
  attachEpisodePicker(stage,host,nav,movie,player,panel){
    if(!nav)return;
    const menu=document.createElement('div');menu.className='movie-episode-picker';menu.hidden=true;
    const heading=document.createElement('div');heading.className='movie-episode-heading';
    const title=document.createElement('strong');title.textContent='选集';
    const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','关闭选集');
    const select=document.createElement('select');select.setAttribute('aria-label','选择季');
    const grid=document.createElement('div');grid.className='movie-episode-grid';
    const seasons=[...new Set(nav.rows.map(row=>Number(row.season_number)))];
    for(const season of seasons){const option=document.createElement('option');option.value=season;option.textContent='第 '+season+' 季';select.append(option);}
    select.value=String(movie.directRuleMetadata?.season_number||nav.rows[nav.index]?.season_number||seasons[0]);
    const draw=()=>{grid.replaceChildren();for(const row of nav.rows.filter(row=>Number(row.season_number)===Number(select.value))){
      const b=document.createElement('button');b.type='button';b.textContent='第 '+row.episode_number+' 集';b.setAttribute('aria-current',row.id===movie.id?'true':'false');b.onclick=()=>this.goEpisode(row.id,player,panel);grid.append(b);
    }};
    select.onchange=draw;heading.append(title,select,close);menu.append(heading,grid);stage.append(menu);draw();
    const trigger=document.createElement('button');trigger.type='button';trigger.className='movie-episode-trigger';trigger.textContent='选集';trigger.setAttribute('aria-label','选集');trigger.setAttribute('aria-expanded','false');
    const hide=()=>{menu.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();};
    close.onclick=hide;trigger.onclick=()=>{menu.hidden=!menu.hidden;trigger.setAttribute('aria-expanded',String(!menu.hidden));if(!menu.hidden){const active=grid.querySelector('[aria-current=true]');if(active)grid.scrollTop=Math.max(0,active.offsetTop-grid.offsetTop);}};
    host.append(trigger);
  },
  attachMovieControls(app,player,movie,group,nav=null){
    const stage=player.closest('.movie-watch-frame');
    const panel=document.createElement('section');panel.className='direct-video-panel sf-movie-lesson-player sf-full-movie-player';
    stage.before(panel);panel.append(stage);stage.classList.add('video-wrap');
    const bar=document.createElement('div');bar.className='sf-lesson-toolbar';bar.setAttribute('role','toolbar');bar.setAttribute('aria-label','电影播放操作');
    const actions=[['prev','⏮','上一部'],['play','▶','播放'],['next','⏭','下一部'],['speed','⚡','1x'],['quiz','📖','分集学习'],['captions','CC','字幕'],['mute','🔊','声音'],['fullscreen','⛶','全屏']];
    bar.innerHTML=actions.map(([act,icon,label])=>`<button type="button" data-act="${act}"><span>${icon}</span><small>${label}</small></button>`).join('');panel.append(bar);
    const button=act=>bar.querySelector(`[data-act="${act}"]`);
    const films=group.films,index=films.findIndex(([id])=>id===movie.id);
    for(const [act,delta] of [['prev',-1],['next',1]]){
      const target=group.dynamicTv?nav?.[act]?.id:films[index+delta]?.[0];
      button(act).disabled=!target;button(act).onclick=()=>{if(target)this.goEpisode(target,player,panel);};
    }
    if(group.dynamicTv){
      panel.classList.add('sf-tv-player');
      panel._sfMovieNav={
        prev:!button('prev').disabled?()=>button('prev').click():null,
        next:!button('next').disabled?()=>button('next').click():null
      };
    }
    button('play').onclick=()=>player.paused?player.play().catch(()=>{}):player.pause();
    const update=()=>{button('play').querySelector('span').textContent=player.paused?'▶':'⏸';button('play').querySelector('small').textContent=player.paused?'播放':'暂停';button('speed').querySelector('small').textContent=player.playbackRate+'x';button('mute').querySelector('span').textContent=player.muted?'🔇':'🔊';};
    for(const event of ['play','pause','ratechange','volumechange'])player.addEventListener(event,update);
    button('speed').onclick=()=>{const speeds=[1,1.25,1.5,2,.75];player.playbackRate=speeds[(speeds.indexOf(player.playbackRate)+1)%speeds.length];};
    button('mute').onclick=()=>{player.muted=!player.muted;};
    button('quiz').disabled=!movie.studyCourse?.seriesId;button('quiz').onclick=()=>{this.cleanup();location.hash='#/series/'+movie.studyCourse.seriesId;};
    button('captions').onclick=()=>stage.querySelector('.subtitle-settings-trigger,.movie-cc-button')?.click();
    let timer;
    const show=()=>{clearTimeout(timer);stage.classList.add('subtitle-settings-visible');};
    const hideLater=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!stage.matches(':focus-within')&&!stage.classList.contains('subtitle-settings-open')&&!stage.querySelector('.movie-source-menu:not([hidden]),.movie-episode-picker:not([hidden])'))stage.classList.remove('subtitle-settings-visible');},2200);};
    for(const event of ['pointerenter','pointermove','pointerdown','keydown'])stage.addEventListener(event,()=>{show();hideLater();});
    stage.addEventListener('pointerleave',hideLater);
    const fullscreen=window.SFCaptionFullscreen?.attach({stage:panel,player,trigger:button('fullscreen'),showControls:show});
    if(!window.SFCaptionFullscreen)button('fullscreen').onclick=()=>panel.requestFullscreen?.().catch(()=>{});
    window.SFDesktopPlayer?.attach({stage,player,showControls:show,hideControlsLater:hideLater,lesson:{seriesId:'full-movie',ep:{episodeId:1}}});
    const controls=stage.querySelector('.sf-desktop-player-controls');
    if(nav){this.attachEpisodeNavigation(stage,nav,movie,player,panel);
      if(nav.next)player.addEventListener('ended',()=>this.goEpisode(nav.next.id,player,panel),{once:true});
    }
    // Full movies use the in-picture controls on touch devices as well.
    if(stage.querySelector('.sf-desktop-player-controls')){player.controls=false;player.addEventListener('pause',()=>{player.controls=player.dataset.browserControls==='true';});}
    for(const act of ['captions','settings']){const control=stage.querySelector(`[data-desktop-act="${act}"]`);if(control)control.onclick=()=>{if(act==='captions'&&stage.querySelector('.subtitle-toggle'))stage.querySelector('.subtitle-toggle').click();else button('captions').click();};}
    const study=stage.querySelector('[data-desktop-act="quiz"]');if(study){study.title='分集学习';study.setAttribute('aria-label','分集学习');study.disabled=button('quiz').disabled;}
    const fullscreenControl=stage.querySelector('[data-desktop-act="fullscreen"]');
    if(fullscreenControl)fullscreenControl.onclick=()=>button('fullscreen').click();
    // Do not leave a lesson toolbar in the full-film DOM: fullscreen styles
    // can reveal hidden lesson controls on both phone orientations.
    bar.remove();
    this.disposeControls=()=>{clearTimeout(timer);void fullscreen?.exit();};update();return fullscreen;
  }
};
