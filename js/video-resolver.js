/* Opt-in client shared by PC/mobile and APK WebView. No automatic source switching. */
(function () {
  const configuration = () => window.STORYFOX_VIDEO_RESOLVER;
  const endpoint = () => {
    const value = configuration()?.endpoint;
    if (!value) return null;
    try {
      const url = new URL(value);
      if (url.username || url.password || url.search || url.hash || url.pathname !== '/') return null;
      if (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) return url.origin;
    } catch {}
    return null;
  };
  async function request(path, signal) {
    const base = endpoint(); if (!base) throw Error('动态解析服务尚未配置');
    const session = await window.SFCloud?.client?.auth.getSession();
    if (session?.error || !session?.data?.session?.access_token) throw Error('请先登录再使用动态解析服务');
    const response = await fetch(base + path, {headers:{Authorization:'Bearer '+session.data.session.access_token},
      signal:signal && AbortSignal.any ? AbortSignal.any([signal,AbortSignal.timeout(12000)]) : signal || AbortSignal.timeout(12000),
      cache:'no-store', credentials:'omit', redirect:'error'});
    const data = await response.json();
    if (!response.ok || !data.success) throw Error('动态解析暂不可用：'+(data.error?.code || 'SERVICE_UNAVAILABLE'));
    return data;
  }
  window.VideoResolver = {
    get enabled() { return !!endpoint(); },
    async providers() { if (!endpoint()) return []; return (await request('/api/providers')).providers || []; },
    async resolve(movie, provider, signal) {
      const p = new URLSearchParams({tmdb:String(movie.tmdbId),provider,media_type:movie.mediaType || 'movie'});
      if (p.get('media_type') === 'tv') {
        p.set('season',String(movie.directRuleMetadata?.season_number || movie.seasonNumber || 1));
        p.set('episode',String(movie.directRuleMetadata?.episode_number || movie.episodeNumber || 1));
      }
      const result = await request('/api/resolve?'+p, signal);
      let url; try { url = new URL(result.url); } catch { throw Error('解析服务未返回有效地址'); }
      if (url.protocol !== 'https:' || url.username || url.password || result.provider !== provider ||
          !['hls','mp4'].includes(result.type) || result.native_playable !== true || result.headers_required)
        throw Error(result.type === 'embed' ? '这条线路仅支持第三方嵌入播放器' : '当前线路不支持原生播放');
      if (result.expires_at && (!Number.isFinite(Date.parse(result.expires_at)) || Date.parse(result.expires_at) <= Date.now()+10000)) throw Error('播放授权已过期，请重新选择本线路');
      return result;
    },
    // Refresh the same authorized provider only. Never fall back to another source.
    watch(movie, provider, initial, apply, onError) {
      const controller = new AbortController(); let timer;
      const schedule = result => {
        if (!result.refreshable || !result.expires_at || controller.signal.aborted) return;
        timer = setTimeout(async () => {
          try {
            const next = await this.resolve(movie, provider, controller.signal);
            if (controller.signal.aborted) return;
            await apply(next); schedule(next);
          } catch (error) { if (!controller.signal.aborted) onError(error); }
        }, Math.max(1000, Math.min(2147483647, Date.parse(result.expires_at)-Date.now()-30000)));
      };
      schedule(initial);
      return () => { clearTimeout(timer); controller.abort(); };
    }
  };
})();
