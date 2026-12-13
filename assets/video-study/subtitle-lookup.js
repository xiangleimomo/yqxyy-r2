// SPDX-License-Identifier: AGPL-3.0-only
(function(root){
function createPublicSubtitles(read, fetcher = (...args) => fetch(...args), core, aliases = []) {
  const languageOf = raw => {
    const lang=String(raw||"").toLowerCase().replace(/_/g,"-");
    if(["en","eng"].includes(lang)||lang.startsWith("en-"))return "en";
    if(["zh","chi","zho","zht","zhs","cmn","chs","cht","yue"].includes(lang)||lang.startsWith("zh-"))return "zh";
    return "";
  };
  const requested=body=>body.language==="both"?["en","zh"]:[body.language==="zh"?"zh":"en"];
  const labelFor=lang=>lang==="zh"?"中文字幕":"English";
  const cache = new Map();
  async function json(url) {
    const old = cache.get(url);
    if (old && old.until > Date.now()) return old.value;
    const r = await fetcher(url, {
      signal: AbortSignal.timeout(8000),
      redirect: "error",
      headers: { Accept: "application/json" },
    });
    const value = JSON.parse(await read(r));
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(url, { until: Date.now() + 3600000, value });
    return value;
  }
  const imdbId = (id) => /^tt\d{5,12}$/.test(String(id || ""));
  const mediaType = (body) =>
    body.mediaType === "tv" || body.type === "series" ? "series" : "movie";
  const safeEpisode = (value) => {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 1 || n > 9999)
      throw Error("季数或集数无效");
    return n;
  };
  async function mediaSearch(body) {
    const type = mediaType(body);
    const query = String(body.query || "").trim();
    if (imdbId(body.imdbId) || imdbId(query)) {
      const id = imdbId(body.imdbId) ? body.imdbId : query;
      const result = await json(
        "https://v3-cinemeta.strem.io/meta/" + type + "/" + id + ".json",
      );
      if (!result.meta) throw Error("未找到该 IMDb 影片");
      return {
        film: {
          id,
          name: core.clean(result.meta.name),
          year: String(result.meta.releaseInfo || "").slice(0, 4),
        },
      };
    }
    const alias =
      type === "movie"
        ? aliases.find((m) =>
            [m.title, m.titleZh].some(
              (t) => core.normalize(t) === core.normalize(query),
            ),
          )
        : null;
    const title = alias?.title || query;
    const supplied = Number(body.year) || 0;
    const year =
      alias && (!supplied || Math.abs(supplied - alias.year) <= 1)
        ? alias.year
        : supplied;
    const result = await json(
      "https://v3-cinemeta.strem.io/catalog/" + type + "/top/search=" +
        encodeURIComponent(title) + ".json",
    );
    const films = (result.metas || [])
      .filter((m) => imdbId(m.id) && m.type === type)
      .map((m) => ({
        id: m.id,
        name: core.clean(m.name),
        year: String(m.releaseInfo || "").slice(0, 4),
      }));
    const exact = films.filter(
      (m) => core.normalize(m.name) === core.normalize(title),
    );
    const sameYear = exact.filter(
      (m) => !year || Number(m.year) === year,
    );
    if (sameYear.length === 1) return { film: sameYear[0] };
    return { films: (exact.length ? exact : films).slice(0, 12) };
  }
  async function listFor(id, type = "movie", season = 1, episode = 1, languages = ["en"]) {
    if (!imdbId(id)) throw Error("影片编号无效");
    const path =
      type === "series"
        ? "series/" + id + ":" + safeEpisode(season) + ":" + safeEpisode(episode) + "/*.json"
        : "movie/" + id + ".json";
    const data = await json(
      "https://opensubtitles-v3.strem.io/subtitles/" + path,
    );
    return (data.subtitles || []).filter(
      (s) =>
        languages.includes(languageOf(s.lang)) &&
        /^\d{1,20}$/.test(String(s.id)) &&
        validUrl(s.url),
    );
  }
  function validUrl(raw) {
    try {
      const u = new URL(raw);
      return (
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        !u.port &&
        /^subs\d*\.strem\.io$/.test(u.hostname) &&
        u.pathname.startsWith("/en/download/")
      );
    } catch {
      return false;
    }
  }
  return async (body) => {
    const type = mediaType(body);
    const season = type === "series" ? safeEpisode(body.season) : 1;
    const episode = type === "series" ? safeEpisode(body.episode) : 1;
    if (body.action === "subtitle-download") {
      if (body.provider !== "stremio")
        throw Error("请重新查找字幕并选择版本");
      const list = await listFor(body.imdbId, type, season, episode, requested(body));
      const file = list.find((s) => String(s.id) === String(body.fileId));
      if (!file) throw Error("字幕版本已不可用，请重新搜索");
      const response = await fetcher(file.url, {
        signal: AbortSignal.timeout(8000),
        redirect: "error",
      });
      const raw = await read(response);
      if (
        !/\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->/.test(raw) &&
        !raw.trimStart().startsWith("WEBVTT")
      )
        throw Error("字幕服务返回的文件格式无效");
      return {
        text: core.toVtt(raw),
        label: core.clean(
          file.subtitleFileName || file.movieReleaseName || labelFor(languageOf(file.lang)),
        ),
        provider: "stremio",
        language: languageOf(file.lang),
      };
    }
    const match = await mediaSearch(body);
    if (!match.film)
      return {
        configured: true,
        provider: "stremio",
        providerName: "公共外挂字幕",
        list: [],
        films: match.films,
        message: match.films.length
          ? "找到同名或相近影片，请先确认影片和年份。"
          : "未找到影片，请输入英文片名或 IMDb 编号（tt 开头）。",
      };
    const subtitles = await listFor(match.film.id, type, season, episode, requested(body));
    const seen = new Set();
    const list = subtitles
      .filter((s) => {
        const key=languageOf(s.lang)+":"+String(s.id);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort(
        (a, b) =>
          Number(/[-.]HI\b/i.test(a.subtitleFileName || "")) -
          Number(/[-.]HI\b/i.test(b.subtitleFileName || "")),
      )
      .filter((()=>{const counts={en:0,zh:0};return s=>++counts[languageOf(s.lang)]<=30;})())
      .map((s) => ({
        id: String(s.id),
        language: languageOf(s.lang),
        provider: "stremio",
        imdbId: match.film.id,
        mediaType: type === "series" ? "tv" : "movie",
        season,
        episode,
        label: core.clean(
          s.subtitleFileName || s.movieReleaseName || labelFor(languageOf(s.lang)),
        ),
        format: core.clean(s.releaseFormat || ""),
        fps: s.fpsMilli ? Number(s.fpsMilli) / 1000 : null,
      }));
    return {
      configured: true,
      provider: "stremio",
      providerName: "公共外挂字幕",
      film: match.film,
      list,
      message: list.length
        ? ""
        : "该影片暂未找到所需字幕，可更换影片匹配或导入文件。",
    };
  };
}
const api={createPublicSubtitles};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
else root.VSSubtitleLookup=api;
})(typeof globalThis!=="undefined"?globalThis:this);
