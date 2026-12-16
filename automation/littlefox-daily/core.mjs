import {normalizeLittleFoxVttText} from './subtitle-timeline.mjs';
import {uploadAuthorizedPdfToPone} from './pone.mjs';
/**
 * Little Fox daily *incremental* course pipeline.
 * No historic quality scans, no guessing M3U8 paths, and no overwriting existing episodes.
 * Public adapters are intentionally separated from side effects for tests and safe re-runs.
 */
const CONTENT_ID = /^C\d{7}$/;
const VIDEO_DOMAINS = new Set(['cdn.littlefox.com', 'cdn.littlefox.co.kr']);
const OFFICIAL_DOMAINS = new Set(['www.littlefox.com','res.littlefox.com','cn.littlefox.com','cdn.littlefox.com','cdn.littlefox.co.kr']);
const MONTH_SCHEDULE = 'https://res.littlefox.com/en/forum/publishing_schedule/';
const PLAYER = 'https://www.littlefox.com/en/player_h5/view';
const CAPTION = id => `https://cdn.littlefox.com/contents/caption/${id}.xml`;
const BOOK = id => `https://res.littlefox.com/en/supplement/load_pdf/${id}`;
export const ORIGINAL_TEXT = id => `https://cn.littlefox.com/cn/supplement/org/${id}`;
export const TRANSLATED_TEXT = id => `https://cn.littlefox.com/cn/supplement/trans/${id}`;

export function chinaDate(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short'}).formatToParts(now).map(x=>[x.type,x.value]));
  return {date:`${parts.year}-${parts.month}-${parts.day}`, yearMonth:`${parts.year}${parts.month}`, day:Number(parts.day), weekday:parts.weekday};
}
export function normalize(s) {return String(s||'').replace(/&(?:nbsp|amp);/gi,' ').replace(/[^a-z0-9]+/gi,'').toLowerCase();}
export function decodeHtml(s) {
  return String(s||'').replace(/&#(x[\da-f]+|\d+);/gi,(_,v)=>String.fromCodePoint(v.toLowerCase().startsWith('x')?parseInt(v.slice(1),16):Number(v)))
    .replace(/&(amp|quot|apos|lt|gt|nbsp|#39);/gi,(_,v)=>({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ', '#39':"'"})[v.toLowerCase()]||' ');
}
export function cleanHtml(html) {return decodeHtml(String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')).trim();}
export function safeUrl(url, allow=OFFICIAL_DOMAINS) {const u=new URL(url);if(u.protocol!=='https:'||!allow.has(u.hostname)||u.username||u.password)throw Error('Unapproved official host: '+u.hostname);return u.href;}
export function scheduleReleases(html, date, seriesList) {
  // Read the official monthly calendar's day cells. Match the date anywhere
  // in the cell's date/header text instead of assuming a fixed first-35-char layout.
  const source=String(html);
  const cells=[...source.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)].map(m=>{
    const attrs=m[1]||'',inner=m[2]||'';
    return {attrs,html:inner,text:cleanHtml(inner)};
  });
  const matches=[];
  const day=String(Number(date.day));
  const hasDay=cell=>{
    const attrDate=(cell.attrs.match(/\b(?:data-date|datetime|data-day|title)\s*=\s*["']([^"']+)["']/i)||[])[1]||'';
    if(attrDate && new RegExp('(?:^|[^0-9])0?'+day+'(?:[^0-9]|$)').test(attrDate))return true;
    return new RegExp('(?:^|[^0-9])0?'+day+'(?:[^0-9]|$)').test(cell.text.slice(0,120));
  };
  const episodeFromText=(text,seriesTitle)=>{
    const titleAt=text.toLowerCase().indexOf(String(seriesTitle).toLowerCase());
    if(titleAt<0)return null;
    const tail=text.slice(titleAt+String(seriesTitle).length).trim();
    // The schedule sometimes inserts a subtitle between series name and episode.
    const labeled=tail.match(/(?:chapter|episode|ep\.?|#)\s*0?(\d+)\s*[:：.\-]?\s*(.+)$/i);
    const numbered=tail.match(/(?:^|[\s,;])0?(\d+)\s*[:：]\s*(.+)$/);
    const m=labeled||numbered;
    if(!m||!m[2]?.trim())return null;
    return {number:Number(m[1]),title:m[2].trim().replace(/^[-,:：\s]+/,''),keyword:(String(seriesTitle)+tail).replace(/\s+/g,' ').trim()};
  };
  for(const cell of cells){
    if(!hasDay(cell))continue;
    const candidates=(seriesList||[]).filter(s=>{
      if(!s.seriesId||!s.title)return false;
      const names=[s.title,...(Array.isArray(s.aliases)?s.aliases:[])];
      return names.some(name=>name&&cell.text.toLowerCase().includes(String(name).toLowerCase()));
    }).sort((a,b)=>String(b.title).length-String(a.title).length);
    for(const series of candidates){
      const names=[series.title,...(Array.isArray(series.aliases)?series.aliases:[])].sort((a,b)=>String(b).length-String(a).length);
      let parsed=null;
      for(const name of names){parsed=episodeFromText(cell.text,name);if(parsed)break;}
      if(!parsed)continue;
      const directIds=[...cell.html.matchAll(/C\d{7}/g)].map(m=>m[0]);
      matches.push({
        seriesId:series.seriesId,seriesTitle:series.title,level:Number(series.level),
        calendarEpisodeNumber:parsed.number,title:parsed.title,calendarKeyword:parsed.keyword,date:date.date,
        directId:[...new Set(directIds)].length===1?directIds[0]:null
      });
      break;
    }
  }
  return matches;
}
function jsonArrayAfter(html,name) {
  const mark=new RegExp(`\\bvar\\s+${name}\\s*=\\s*`).exec(html);
  if(!mark)return null;
  const start=mark.index+mark[0].length;if(html[start]!=='[')return null;
  let depth=0,quote=false,esc=false;
  for(let i=start;i<Math.min(html.length,start+300000);i++){
    const c=html[i];if(quote){if(esc)esc=false;else if(c==='\\')esc=true;else if(c==='"')quote=false;continue;}
    if(c==='"'){quote=true;continue;}
    if(c==='[')depth++;if(c===']'&&--depth===0)return JSON.parse(html.slice(start,i+1));
  }
  return null;
}
export function playerItem(html,id){const x=jsonArrayAfter(html,'contents_info');return Array.isArray(x)?x.find(v=>v&&v.fc_id===id)||null:null;}
export function contentIdOffset(id,delta) {
  if(!CONTENT_ID.test(id)||!Number.isSafeInteger(delta))return null;
  const number=Number(id.slice(1))+delta;
  return number>=0&&number<=9999999?'C'+String(number).padStart(7,'0'):null;
}
export function nextIdFromEpisodes(episodes,targetEpisodeNumber) {
  // R2 fallback: only the newest verified episode BEFORE the requested episode.
  // No assumption about the last three episodes being consecutive.
  const ordered=[...(episodes||[])].filter(e=>Number.isSafeInteger(Number(e.episodeId))&&Number(e.episodeId)>0&&CONTENT_ID.test(e.sourceContentId||e.storyBook?.contentId||'')).sort((a,b)=>Number(a.episodeId)-Number(b.episodeId));
  if(!ordered.length)return null;
  const requested=targetEpisodeNumber==null?Number(ordered.at(-1).episodeId)+1:Number(targetEpisodeNumber);
  if(!Number.isSafeInteger(requested)||requested<1)return null;
  const previous=ordered.filter(e=>Number(e.episodeId)<requested).at(-1);
  return previous?contentIdOffset(previous.sourceContentId||previous.storyBook.contentId,requested-Number(previous.episodeId)):null;
}
function cookiesFor(id){return Buffer.from(JSON.stringify({fc_ids:id,w:1000,h:700})).toString('base64');}
export async function readPlayer(id, http, requireVideo=true) {
  if(!CONTENT_ID.test(id))throw Error('Invalid C ID');
  const r=await http(PLAYER,{headers:{'User-Agent':'Mozilla/5.0','Cookie':'h5play_info='+cookiesFor(id)}});
  if(!r.ok)throw Error('Little Fox player HTTP '+r.status);
  const html=await r.text();const item=playerItem(html,id);if(!item)throw Error(`Player did not return ${id}`);
  const raw=String(item.video_url||'').trim();
  const host=html.match(/\bPLAYER_CDN_HOST\s*=\s*["']([^"']+)/);
  const hostRaw=host?.[1]?.trim()||'';
  let base='https://cdn.littlefox.com/';
  // Official HTML may use protocol-relative CDN hosts (//cdn...) or a bare
  // hostname (cdn.littlefox.com). `new URL(x,'https:')` is not a valid base.
  if(hostRaw){
    const resolved=/^https:\/\//i.test(hostRaw)?hostRaw:
      hostRaw.startsWith('//')?'https:'+hostRaw:
      /^cdn\.littlefox\.(?:com|co\.kr)(?:\/|$)/i.test(hostRaw)?'https://'+hostRaw:
      new URL(hostRaw,PLAYER).href;
    base=safeUrl(resolved,VIDEO_DOMAINS);
  }
  if(!raw && requireVideo)throw Error('Official player has no video URL');
  if(!raw)return {item,video:null,links:discoverTextLinks(html,id)};
  const absolute=/^cdn\.littlefox\.(?:com|co\.kr)\//i.test(raw)?'https://'+raw:
    raw.startsWith('//')?'https:'+raw:new URL(raw,base).href;
  const video=safeUrl(absolute,VIDEO_DOMAINS);
  const links=discoverTextLinks(html,id);
  return {item,video,links};
}
export function isEpisodeMatch(officialTitle, releaseTitle){
  const a=normalize(officialTitle),b=normalize(releaseTitle);
  return Boolean(a&&b&&(a===b||a.endsWith(b)||b.endsWith(a)));
}
export async function verifyPlaylist(url,http,depth=0){
  if(depth>3)throw Error('M3U8 nested too deeply');safeUrl(url,VIDEO_DOMAINS);
  const r=await http(url);if(!r.ok)throw Error('M3U8 HTTP '+r.status);
  const s=(await r.text()).slice(0,1_000_000);
  if(!s.trimStart().startsWith('#EXTM3U'))throw Error('Not an M3U8');
  const lines=s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const choices=[];
  for(let i=0;i<lines.length-1;i++) if(lines[i].startsWith('#EXT-X-STREAM-INF:')){
    const res=lines[i].match(/RESOLUTION=\d+x(\d+)/);choices.push({height:Number(res?.[1]||0),url:new URL(lines[i+1],url).href});
  }
  if(choices.length){choices.sort((a,b)=>b.height-a.height);return verifyPlaylist(safeUrl(choices[0].url,VIDEO_DOMAINS),http,depth+1);}
  if(!lines.some(x=>x&&!x.startsWith('#'))||!lines.some(x=>x.startsWith('#EXTINF:')))throw Error('Empty media playlist');
  return url;
}
export function discoverTextLinks(html,id){
  const found=[];
  for(const m of String(html).matchAll(/\b(?:href|data-url)\s*=\s*["']([^"']+)["']/gi)){
    try{const u=safeUrl(new URL(decodeHtml(m[1]),PLAYER).href);if(u.includes(id)&&/(?:\/read|\/text|\/script|supplement)/i.test(new URL(u).pathname))found.push(u);}catch{}
  }
  return found;
}
/** Official Little Fox Read markup uses .original_cont_box and div.talk > span.
 * A strict, source-scoped parser avoids swallowing navigation or advertising text. */
function officialTalkBlocks(html, section='original_cont_box') {
  const clean=String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'');
  const marker=new RegExp(`<div\\b[^>]*class=["'][^"']*\\b${section}\\b[^"']*["'][^>]*>`,'i');
  const start=marker.exec(clean);
  if(!start)return [];
  const after=clean.slice(start.index+start[0].length);
  const boundary=after.search(/<div\b[^>]*class=["'][^"']*\boriginal_cont_box2\b[^"']*["'][^>]*>/i);
  const chunk=section==='original_cont_box'&&boundary>=0?after.slice(0,boundary):after;
  const parts=[...chunk.matchAll(/<div\b[^>]*class=["'][^"']*\btalk\b[^"']*["'][^>]*>\s*<span\b[^>]*>([\s\S]*?)<\/span>/gi)]
    .map(m=>cleanHtml(m[1])).filter(Boolean);
  return parts;
}
export function textParagraphs(html){
  const renderedTalk=officialTalkBlocks(html);
  // Official /org sometimes renders the same reading in two identical panels.
  // Collapse only an exact duplicate half; never merge merely similar text.
  const half=renderedTalk.length/2;
  const talk=renderedTalk.length>=8 && Number.isInteger(half) &&
    renderedTalk.slice(0,half).every((line,i)=>line===renderedTalk[i+half])
      ?renderedTalk.slice(0,half):renderedTalk;
  // Punctuation-only talk nodes are visual separators, not bilingual paragraphs.
  // Keep all substantive English lines in original order for exact /trans checks.
  const englishTalk=talk.filter(t=>/[a-z]/i.test(t) && !/[\u3400-\u9fff]/u.test(t));
  if(englishTalk.length>=4)return englishTalk.map((text,i)=>({id:`p${i+1}`,text,translation:''}));
  // Fallback for a verified plain <p> format in editions without .talk nodes.
  const source=String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'');
  const scoped=source.match(/<div\b[^>]*class=["'][^"']*\boriginal_cont_box\b[^"']*["'][^>]*>([\s\S]*?)(?:<div\b[^>]*class=["'][^"']*\boriginal_cont_box2\b|$)/i)?.[1] || source;
  const blocks=[...scoped.matchAll(/<(?:p|li)\b[^>]*>([\s\S]*?)<\/(?:p|li)>/gi)].map(m=>cleanHtml(m[1]));
  const meaningful=blocks.filter(t=>t.length>=8&&/[a-z]{4}/i.test(t)&&!/^(print|download|read|next|previous|login|little fox)/i.test(t));
  return meaningful.length>=4?meaningful.map((text,i)=>({id:`p${i+1}`,text,translation:''})):[];
}
/** Abort on ambiguous alignment instead of publishing misleading translations. */
export function textPageShape(html){
  const s=String(html);
  const classes=[...s.matchAll(/<div\b[^>]*class=["']([^"']+)["'][^>]*>/gi)].slice(0,32).map(m=>m[1]);
  const talks=[...s.matchAll(/<div\b[^>]*class=["'][^"']*\btalk\b[^"']*["'][^>]*>\s*<span\b[^>]*>([\s\S]*?)<\/span>/gi)].map(x=>cleanHtml(x[1]));
  return JSON.stringify({length:s.length,classes:classes.slice(0,20),tags:{p:(s.match(/<p\b/gi)||[]).length,li:(s.match(/<li\b/gi)||[]).length,span:(s.match(/<span\b/gi)||[]).length,talk:talks.length},talkKinds:talks.map(t=>/[\u3400-\u9fff]/u.test(t)?(/[a-z]{3}/i.test(t)?'M':'Z'):(/[a-z]/i.test(t)?'E':'O')).join(''),talkLengths:talks.map(t=>t.length).join(',')});
}
export function bilingualTextParagraphs(originalHtml, translatedHtml){
  const originals=textParagraphs(originalHtml);
  if(originals.length<4)throw Error('Official /org Text paragraphs could not be identified');
  // Little Fox CN supplement can split the same sentence across visual
  // blocks in the English toggle. Validate all English anchors, in order,
  // and require one official Chinese row per canonical Read paragraph.
  const grouped=[...String(translatedHtml).matchAll(/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi)];
  if(grouped.length){
    if(grouped.length%2||grouped.some((m,i)=>m[1].toLowerCase()!==(i%2?'k':'e')))throw Error('Official bilingual panels are not paired');
    const flatten=k=>grouped.filter(m=>m[1].toLowerCase()===k)
      .flatMap(m=>[...m[2].matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(x=>cleanHtml(x[1])).filter(Boolean));
    const es=flatten('e'), zs=flatten('k');let j=0;
    if(zs.length!==originals.length||!zs.every(z=>/[\u3400-\u9fff]/u.test(z)))throw Error('Official translated rows do not match original Read');
    const aligned=originals.map((p,i)=>{
      let e=es[j++]||'';
      if(normalize(e)!==normalize(p.text)&&j<es.length)e+=' '+es[j++];
      if(!normalize(p.text)||normalize(e)!==normalize(p.text))throw Error('Official English anchor mismatch '+p.id);
      return {...p,translation:zs[i]};
    });
    if(j!==es.length)throw Error('Extra official English translation anchors');
    return aligned;
  }
  const enInTrans=officialTalkBlocks(translatedHtml,'original_cont_box');
  const zhInTrans=officialTalkBlocks(translatedHtml,'original_cont_box2');
  if(enInTrans.length===originals.length&&zhInTrans.length===originals.length){
    if(!enInTrans.every((x,i)=>normalize(x)===normalize(originals[i].text)))throw Error('Original text differs between /org and /trans');
    if(!zhInTrans.every(x=>/[\u3400-\u9fff]/u.test(x)))throw Error('Missing Chinese translations in /trans');
    return originals.map((x,i)=>({...x,translation:zhInTrans[i]}));
  }
  // Some Little Fox /trans layouts keep all Chinese lines in their own talk
  // elements, independently of the English list. Require exact 1:1 count and
  // (when present) the same ordered English anchors; never approximate counts.
  const allTalk=[...String(translatedHtml).matchAll(/<div\b[^>]*class=["'][^"']*\btalk\b[^"']*["'][^>]*>\s*<span\b[^>]*>([\s\S]*?)<\/span>/gi)]
    .map(m=>cleanHtml(m[1])).filter(Boolean);
  const exactEnglish=allTalk.filter(x=>/[a-z]/i.test(x)&&!/[\u3400-\u9fff]/u.test(x));
  const pureChinese=allTalk.filter(x=>/[\u3400-\u9fff]/u.test(x)&&!/[a-z]{3}/i.test(x));
  if(pureChinese.length===originals.length && (!exactEnglish.length || (exactEnglish.length===originals.length&&exactEnglish.every((x,i)=>normalize(x)===normalize(originals[i].text)))))
    return originals.map((p,i)=>({...p,translation:pureChinese[i]}));
  // Another observed layout presents each English anchor followed by the Chinese
  // translation in p/span blocks. Exact original anchors are required.
  const cleaned=String(translatedHtml).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'');
  function blocksFor(tag){
    const rx=new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`,'gi');
    return [...cleaned.matchAll(rx)].map(m=>cleanHtml(m[1])).filter(t=>t.length>=2);
  }
  let blocks=[...blocksFor('p'),...blocksFor('li')];
  if(blocks.length<originals.length*2){const spans=blocksFor('span');if(spans.length>blocks.length)blocks=spans;}
  if(blocks.length<originals.length)throw Error('Official /trans bilingual paragraphs are incomplete');
  const matchOriginal=(block,en)=>normalize(block)===normalize(en)||(block.startsWith(en)&&/[\u3400-\u9fff]/u.test(block.slice(en.length)));
  let cursor=0;
  return originals.map((p,i)=>{
    const at=blocks.findIndex((b,j)=>j>=cursor&&matchOriginal(b,p.text));
    if(at<cursor)throw Error(`Cannot align official English anchor p${i+1}`);
    const end=i+1===originals.length?blocks.length:blocks.findIndex((b,j)=>j>at&&matchOriginal(b,originals[i+1].text));
    if(end<0)throw Error(`Next official English anchor missing after p${i+1}`);
    const embedded=blocks[at].startsWith(p.text)?blocks[at].slice(p.text.length).trim():'';
    const chinese=[embedded,...blocks.slice(at+1,end)].filter(x=>/[\u3400-\u9fff]/u.test(x));
    if(chinese.length!==1)throw Error(`Cannot safely identify unique Chinese translation p${i+1}`);
    cursor=at+1;return {...p,translation:chinese[0]};
  });
}
/** Discover content IDs from the official series catalog, not guessed C ranges. */
export function officialCatalogEntries(html) {
  const result=[];const seen=new Set();
  for(const tag of String(html).match(/<[^>]+>/g)||[]){
    const id=tag.match(/\bdata-fcid\s*=\s*(?:"(C\d{7})"|'(C\d{7})')/i);
    const name=tag.match(/\bdata-contname\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const contentId=id?.[1]??id?.[2];
    const title=cleanHtml(name?.[1]??name?.[2]??'');
    if(!contentId||!title||seen.has(contentId))continue;
    result.push({id:contentId,title,seriesEpisodeNumber:result.length+1});seen.add(contentId);
  }
  return result;
}
export async function resolveOfficialSeriesEpisode(release,http=fetch){
  const sid=catalogSeriesId(release.seriesId);
  if(!sid)throw Error('Official series catalog ID unavailable; cannot resolve absolute episode number');
  const section=sid.startsWith('SRV')?'songs':'readers';
  const response=await http(`https://www.littlefox.com/en/${section}/contents_list_v2/${sid}`);
  if(!response.ok)throw Error('Official series catalog HTTP '+response.status);
  const entries=officialCatalogEntries(await response.text());
  const wanted=normalize(release.title);
  let matches=entries.filter(x=>normalize(x.title)===wanted);
  // For this exact release, China may list the episode before the English catalog.
  // Require agreement for the published prefix and an exact next-episode identity.
  if(matches.length===0&&release.seriesId==='three-kingdoms'&&sid==='FS0182'&&
    wanted===normalize('A True Hero')&&entries.length===18&&!entries.some(x=>x.id==='C0013415')){
    const cn=await http('https://cn.littlefox.com/cn/readers/contents_list_v2/FS0182');
    if(!cn.ok)throw Error('Official Chinese series catalog HTTP '+cn.status);
    const localized=officialCatalogEntries(await cn.text());
    const localizedMatches=localized.filter(x=>normalize(x.title)===wanted);
    const [candidate]=localizedMatches;
    if(localizedMatches.length!==1||candidate.id!=='C0013415'||candidate.seriesEpisodeNumber!==19||
      !entries.every((x,i)=>localized[i]?.id===x.id&&normalize(localized[i]?.title)===normalize(x.title)))
      throw Error('Official Chinese catalog does not verify the exact Three Kingdoms episode 19');
    matches=localizedMatches;
  }
  if(matches.length!==1)throw Error(matches.length?'Ambiguous official series title':'Title not found in official series catalog; absolute episode number unverified');
  return {seriesEpisodeNumber:matches[0].seriesEpisodeNumber,contentId:matches[0].id};
}
export function catalogSeriesId(seriesId){
  const known={'three-kingdoms':'FS0182','journey-to-the-west':'FS0078'};
  return known[seriesId]||seriesId.match(/-(FS\d+|SRV\d+)$/i)?.[1]?.toUpperCase()||null;
}
// Confirmed by official Little Fox Text (the 2026-11-10 user-verified example).
// Store only vetted anchors. Additional series can be discovered from official catalog
// first-episode data; never treat an unverified search result as an anchor.
const FIRST_EPISODE_ANCHORS={
  'little-fox-the-happy-prince-fs0181':'C0013521'
};
function firstEpisodeFromCatalog(catalog) {
  const matches=catalog.filter(e=>/(?:^|[\s,:;])(?:chapter\s*)?0?1\s*[:.\-]?\s*\S/i.test(e.title));
  return matches.length===1?matches[0].id:null;
}
async function verifiesOfficialEpisode(id,release,http,exactOfficialCatalogMatch=false){
  try {
    const player=await readPlayer(id,http,false);
    if(isEpisodeMatch(player.item.cont_title,release.title))return true;
    // A conflicting official title is stronger evidence than a catalog guess.
    return false;
  } catch {
    // Prior to video launch the player may omit the episode entirely, while
    // the official catalog already supplies this exact C ID and title.
    // In that case validate the actual English Text independently.
    if(!exactOfficialCatalogMatch)return false;
    try {
      const response=await http(ORIGINAL_TEXT(id));
      if(!response.ok)return false;
      return textParagraphs(await response.text()).length>=3;
    } catch {return false;}
  }
}
/** Search Bing for the exact episode and extract only Little Fox official Text URLs.
 * Search is a discovery aid, never sufficient proof by itself: the C ID must also
 * extract the C-ID directly from the matching official Text URL returned by Bing.
 */
function unwrapBingHref(href){
  let value=decodeHtml(String(href||'')).replace(/&amp;/g,'&');
  try{
    let u=new URL(value,'https://www.bing.com');
    if(/(^|\.)bing\.com$/i.test(u.hostname)){
      const token=u.searchParams.get('u')||u.searchParams.get('url')||'';
      if(token.startsWith('a1'))value=Buffer.from(token.slice(2),'base64').toString('utf8');
      else if(token)value=decodeURIComponent(token);
      else return null;
      u=new URL(value);
    }
    return u;
  }catch{return null;}
}
export async function searchBingOfficialTextId(release,http=fetch){
  const fullSeries=String(release.seriesTitle||release.seriesId||'').replace(/[-_]+/g,' ').trim();
  const subSeries=String(release.subSeriesTitle||fullSeries.split(',').pop()||fullSeries).trim();
  const title=String(release.title||'').trim();
  const chapter=Number(release.calendarEpisodeNumber);
  if(!title||!Number.isInteger(chapter)||chapter<1)throw Error('Missing official sub-series chapter/title for Bing C-ID search');
  // Little Fox Text pages are indexed by the displayed sub-series title, e.g.
  // "The New Heroes 13: Racing the Wind", NOT the absolute R2 episode number 213.
  const exactKeyword=String(release.calendarKeyword||(fullSeries+' '+chapter+': '+title)).replace(/\s+/g,' ').trim();
  // Search the exact phrase shown in the official monthly calendar.
  const queries=[
    '"'+exactKeyword+'"',
    '"'+exactKeyword+'" site:littlefox.com',
    '"'+exactKeyword+'" Little Fox Text'
  ];
  const diagnostics=[];
  for(let qi=0;qi<queries.length;qi++){
    const response=await http('https://www.bing.com/search?q='+encodeURIComponent(queries[qi]),{headers:{'User-Agent':'Mozilla/5.0 (compatible; LittleFoxCourseBot/1.0)'}});
    if(!response.ok){diagnostics.push('HTTP '+response.status);continue;}
    const html=await response.text(),matches=new Map(),hosts=new Set(),foundIds=new Set();
    const anchors=[...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
    for(const m of anchors){
      const u=unwrapBingHref(m[1]);
      if(!u)continue;
      hosts.add(u.hostname.toLowerCase());
      if(!/(^|\.)littlefox\.com$/i.test(u.hostname))continue;
      const id=u.pathname.match(/\/supplement\/(?:trans|org)\/(C\d{7})(?:\/|$)/i)?.[1]?.toUpperCase();
      if(!id)continue;
      foundIds.add(id);
      const anchorTitle=normalize(cleanHtml(m[2]));
      if(anchorTitle.includes(normalize(exactKeyword))||anchorTitle.includes(normalize(title)))matches.set(id,{id,url:u.href});
    }
    diagnostics.push('q='+(qi+1)+',keyword='+exactKeyword+',anchors='+anchors.length+',hosts='+[...hosts].slice(0,8).join(',')+',officialCids='+[...foundIds].join(','));
    if(matches.size===1)return [...matches.keys()][0];
    if(matches.size>1)throw Error('Bing returned multiple official Text C-IDs for keyword '+exactKeyword+': '+[...matches.keys()].join(', '));
  }
  throw Error('Bing found no unique official Little Fox Text C-ID for '+exactKeyword+'. '+diagnostics.join(' | '));
}
export async function identifyCId(release, episodes, http){
  // Sole discovery source: the C-ID embedded in the matching official Little Fox Text URL found by Bing.
  return searchBingOfficialTextId(release,http);
}
/** Log only XML structure/attribute names (never copyrighted transcript lines). */
export function captionShape(xml){
  const tags=[...String(xml).matchAll(/<([A-Za-z][\w:-]*)([^<>]*)>/g)].slice(0,10).map(m=>({tag:m[1],attrs:[...m[2].matchAll(/([\w:-]+)\s*=/g)].map(a=>a[1]).slice(0,8)}));
  return JSON.stringify({length:String(xml).length,first:String(xml).slice(0,20).replace(/[^<>()A-Za-z0-9?!=]/g,'_'),tags});
}
export function parseCaptions(xml){
  if(String(xml).length>2_500_000||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Invalid caption XML');
  // Verified 2026-11-10 online: <Subtitle><Paragraph><StartMilliseconds>
  //  ...</StartMilliseconds><EndMilliseconds>...</EndMilliseconds><Text>...
  //  </Text></Paragraph></Subtitle>. Times are milliseconds, not seconds.
  const byParagraph=[];
  for(const m of String(xml).matchAll(/<Paragraph\b[^>]*>([\s\S]*?)<\/Paragraph>/gi)){
    const chunk=m[1];
    const take=name=>chunk.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+name+'>','i'))?.[1]||'';
    const start=Number(take('StartMilliseconds').trim())/1000;
    const end=Number(take('EndMilliseconds').trim())/1000;
    const value=take('Text').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1');
    const text=cleanHtml(value);
    if(!value||!text)continue;
    byParagraph.push({start,end,text});
  }
  if(byParagraph.length){
    if(byParagraph.length>1500||byParagraph.some((v,i)=>!Number.isFinite(v.start)||!Number.isFinite(v.end)||v.end<=v.start||v.start<0||v.end>7200||(i&&v.start<byParagraph[i-1].start)))throw Error('Invalid Little Fox Paragraph millisecond timing');
    return byParagraph;
  }
  const rows=[];
  const attrMap=s=>Object.fromEntries([...String(s).matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
    .map(m=>[m[1].toLowerCase().replace(/[-_]/g,''),m[2]??m[3]]));
  for(const m of String(xml).matchAll(/<(caption|item|subtitle|line|entry|p|text)\b([^<>]*)>([\s\S]*?)<\/\1>/gi)){
    const attrs=attrMap(m[2]);
    const start=attrs.begin??attrs.start??attrs.startms??attrs.starttime??attrs.stime;
    const end=attrs.end??attrs.stop??attrs.endms??attrs.endtime??attrs.etime;
    const dur=attrs.dur??attrs.duration;
    if(start==null||(end==null&&dur==null))continue;
    const text=cleanHtml(m[3]);if(text.length>800||!text)continue;
    rows.push({start,end,dur,text});
  }
  if(rows.length<3){
    for(const m of String(xml).matchAll(/<(caption|item|subtitle|line|entry|p)\b[^>]*>([\s\S]*?)<\/\1>/gi)){
      const body=m[2];if(body.length>1500)continue;
      const val=names=>{for(const x of names){const v=body.match(new RegExp('<'+x+'(?:\\s[^>]*)?>([^<]+)</'+x+'>','i'));if(v)return cleanHtml(v[1]);}return null;};
      const start=val(['begin','start','start_ms','start_time']),end=val(['end','stop','end_ms','end_time']),text=val(['text','sentence','captiontext','caption_str']);
      if(start&&end&&text)rows.push({start,end,text});
    }
  }
  const numericMs=rows.some(r=>[r.start,r.end,r.dur].some(v=>/^\d+$/.test(String(v||''))&&Number(v)>2000));
  const sec=x=>{if(x==null)return NaN;let t=String(x).replace(',','.');if(/^\d+(?:\.\d+)?$/.test(t))return Number(t)/(numericMs?1000:1);const a=t.split(':').map(Number);return a.every(Number.isFinite)?a.reduce((z,v)=>z*60+v,0):NaN;};
  const cues=rows.map(r=>{const start=sec(r.start);return {start,end:r.end!=null?sec(r.end):start+sec(r.dur),text:r.text};});
  if(cues.length>1500||cues.some((r,i)=>!Number.isFinite(r.start)||!Number.isFinite(r.end)||r.end<=r.start||r.start<0||r.end>7200||(i&&r.start<cues[i-1].start)))throw Error('Unrecognized or invalid official caption XML');
  return cues;
}
function vttTime(n){let ms=Math.round(n*1000);const h=Math.floor(ms/3600000);ms%=3600000;const m=Math.floor(ms/60000);ms%=60000;const s=Math.floor(ms/1000);return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;}
export function asVtt(cues){return 'WEBVTT\n\n'+cues.map((x,i)=>`${i+1}\n${vttTime(x.start)} --> ${vttTime(x.end)}\n${normalizeLittleFoxVttText(x.text)}\n`).join('\n');}
export function checkQuiz(quiz,paragraphs,id){
  const errors=[];if(!quiz||!Array.isArray(quiz.questions)||quiz.questions.length!==5)return ['Requires exactly 5 questions'];
  const answerKeys=[];const seen=new Set();
  for(const [i,q] of quiz.questions.entries()){
    if(!q.question||seen.has(normalize(q.question)))errors.push(`Q${i+1} duplicate/missing prompt`);seen.add(normalize(q.question));
    if(/which word appears|complete the sentence|fill in the blank/i.test(q.question||''))errors.push(`Q${i+1} is not a story question`);
    if(!Array.isArray(q.options)||q.options.length!==4||q.options.some((x,j)=>x.key!=='ABCD'[j])||new Set(q.options.map(o=>normalize(o.text))).size!==4)errors.push(`Q${i+1} invalid options`);
    if(typeof q.answer!=='string'||!['A','B','C','D'].includes(q.answer)||!q.options?.some(o=>o.key===q.answer))errors.push(`Q${i+1} invalid answer`);
    if(!/[\u3400-\u9fff]/u.test(q.explanation||'')||/^(请根据本集阅读内容作答|根据本集故事内容选择正确答案|根据故事内容作答)/.test(String(q.explanation||'').trim()))errors.push(`Q${i+1} needs specific Chinese explanation`);
    const e=q.evidence,matching=paragraphs.some(p=>e?.paragraphIds?.includes(p.id)&&p.text===e?.quote);
    if(e?.sourceContentId!==id||!matching)errors.push(`Q${i+1} missing verbatim evidence`);
    answerKeys.push(q.answer);
  }
  if(answerKeys.every(x=>x===answerKeys[0]))errors.push('All answers use one key');
  return errors;
}
/** High-quality automatic lessons need a working model API credential.
 * GitHub Models was retired on 2026-07-30 and GITHUB_TOKEN cannot be used
 * for hosted inference. GitHub-hosted runner minutes and model billing are separate.
 * Only invoke a verified supported provider, never a retired endpoint.
 */
export function inferenceConfig(env){
  if(env.LF_OPENAI_API_KEY)return {provider:'openai',url:'https://api.openai.com/v1/chat/completions',key:env.LF_OPENAI_API_KEY,model:env.LF_COURSE_MODEL||'gpt-4o-mini'};
  throw Error('Missing LF_OPENAI_API_KEY GitHub Actions secret: GitHub Models retired July 30 2026; official resources checked, course creation and publication paused');
}
export async function courseInference({env,http,messages,temperature=0.2}){
  const conf=inferenceConfig(env);
  const payload={model:conf.model,temperature,response_format:{type:'json_object'},messages,max_tokens:4500};
  let r;
  for(let attempt=0;attempt<3;attempt++){
    r=await http(conf.url,{method:'POST',headers:{authorization:'Bearer '+conf.key,'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(90000)});
    if(r.ok)break;
    if((r.status===429||r.status>=500)&&attempt<2){await new Promise(done=>setTimeout(done,2000*(attempt+1)));continue;}
    throw Error(`${conf.provider} inference HTTP ${r.status}; check rate limits and permissions`);
  }
  // Some retired/incorrect endpoints return HTTP 200 with a plain-text body
  // like "OK\r\n". Verify JSON explicitly before treating any response as a model.
  const mime=(r.headers?.get?.('content-type')||'').toLowerCase();
  if(mime&&!mime.includes('json'))throw Error(`${conf.provider} inference returned non-JSON content-type ${mime}; no course generated`);
  let data;
  try{data=await r.json();}catch{throw Error(`${conf.provider} inference returned invalid JSON; no course generated`);}
  const content=data?.choices?.[0]?.message?.content;
  if(!content)throw Error(conf.provider+' inference returned no content');
  try{return JSON.parse(content);}catch{throw Error(conf.provider+' inference message is not valid lesson JSON');}
}
export async function aiCourse({id,title,paragraphs,level,http,env}){
  inferenceConfig(env);
  const quizRequired=Number(level)>=3;
  const input={contentId:id,title,level,paragraphs,quizRequired};
  const instruction='你是yqxyy的严谨少儿英语教研编辑。使用每段官方英文 Text 原文和已核验的官方中文译文作为参考，只依据给定本集官方Text原文编写，禁止借用其他集剧情。返回严格JSON，含 vocabulary (6-14个{word,meaningZh,example,exampleZh}) 和 quiz ({questions:[5题]}). 每题英文剧情理解四选一，options 为 A-D 键与唯一答案；中文 explanation 必须具体；evidence:{paragraphIds:[...],quote:某个段落原文完整精确文本,sourceContentId:当前CID}。问题覆盖开端、发展、结尾，不做词汇识别题。未知就报告不足，不编造。';
  const result=await courseInference({env,http,messages:[{role:'system',content:instruction},{role:'user',content:JSON.stringify(input)}],temperature:0.3});if(quizRequired){const errors=checkQuiz(result.quiz,paragraphs,id);if(errors.length)throw Error('Quiz quality gate: '+errors.join('; '));}else result.quiz=null;
  if(!Array.isArray(result.vocabulary)||result.vocabulary.length<4||result.vocabulary.some(x=>!x.word||!/[\u3400-\u9fff]/u.test(x.meaningZh||'')||!paragraphs.some(p=>p.text.includes(x.example||'\0'))))throw Error('Vocabulary failed the source and Chinese meaning gates');
  if(quizRequired){
    // A second independent model pass checks story fidelity, not just JSON shape.
    // Never auto-approve a quiz merely because its evidence quote exists.
    const verdict=await courseInference({env,http,messages:[{role:'system',content:'你是一名独立的英语课程审稿人。请逐题检查该集英文剧情问题、全部A-D选项、唯一答案、中文解析与原文段落证据是否相符，能否从本集唯一推导答案，能否存在其他合理正确选项，5题是否覆盖不同情节点。发现任何无依据、含糊或单词识别型问题必须拒绝。只输出JSON {approved:boolean,contentId:string,issues:string[]}，不得修题。'},{role:'user',content:JSON.stringify({contentId:id,title,paragraphs,quiz:result.quiz})}],temperature:0});
    if(verdict.approved!==true||verdict.contentId!==id||!Array.isArray(verdict.issues)||verdict.issues.length)throw Error('Independent Quiz review rejected: '+JSON.stringify(verdict.issues||[]).slice(0,260));
  }
  return result;
}
export function prepareUpdate({seriesId,release,id,video,cues,paragraphs,course,episodes,readings,vocabularies,quizzes,series,seriesList,sourceUrls={},captionXml="",quizStatus}){
  if(episodes.some(e=>e.sourceContentId===id||e.storyBook?.contentId===id))return null;
  const episodeId=Math.max(0,...episodes.map(e=>Number(e.episodeId)||0))+1;
  if(release.seriesEpisodeNumber!==episodeId)throw Error(`Episode sequence mismatch: official ${release.seriesEpisodeNumber}, site expects ${episodeId}`);
  const suffix=String(episodeId).padStart(3,'0');const hasQuiz=Boolean(course?.quiz);
  const bookUrl=sourceUrls.storybook||BOOK(id);
  const ep={episodeId,title:release.title,titleZh:'',releaseDate:release.date,status:'published',sourceType:'hls',video:{source:'hls',hlsUrl:video||null},videoStatus:video?'available':'awaiting_user_video',modules:{watch:Boolean(video),read:true,words:true,vocabulary:true,phrases:false,grammar:false,quiz:hasQuiz,review:false},unlockRequiresQuiz:false,sourceContentId:id,sourceUrls:{video:video||null,storybook:bookUrl,text:sourceUrls.text||null,textTranslation:sourceUrls.textTranslation||null,caption:CAPTION(id)},storyBook:{contentId:id,bookId:`littlefox-${id.toLowerCase()}`,pdfUrl:bookUrl,availability:'pdf'}};
  if(quizStatus)ep.quizStatus=quizStatus;
  const files={};const base=`data/${seriesId}/`;
  files[base+`subtitles/${suffix}.vtt`]=asVtt(cues);
  if(captionXml)files[base+`subtitles/${suffix}.xml`]=captionXml;
  files[base+'episodes.json']=JSON.stringify([...episodes,ep],null,2)+'\n';
  files[base+'reading-lessons.json']=JSON.stringify({...readings,[episodeId]:{episodeId,title:release.title,source:'official-text',sourceId:id,paragraphs}},null,2)+'\n';
  files[base+'vocabulary.json']=JSON.stringify({...vocabularies,[episodeId]:course.vocabulary.map(x=>({...x,source:'generated-and-evidence-checked-from-official-text'}))},null,2)+'\n';
  if(hasQuiz)files[base+'quiz.json']=JSON.stringify({...quizzes,[episodeId]:{episodeId,title:release.title+' Quiz',styleReference:course.quiz.source==='official-quiz'?'littlefox-official-quiz':'yqxyy-v2-story-comprehension',...(course.quiz.source==='official-quiz'?{source:'official-quiz',sourceContentId:id}:{}),questions:course.quiz.questions.map((q,i)=>({id:`q${i+1}`,type:'single-choice',category:'reading',...q,source:course.quiz.source==='official-quiz'?'official-quiz':'editorial-official-read'}))}},null,2)+'\n';
  files[base+'series.json']=JSON.stringify({...series,totalEpisodes:Math.max(series.totalEpisodes||0,episodeId)},null,2)+'\n';
  const index=seriesList.map(s=>s.seriesId===seriesId?{...s,readyEpisodes:Math.max(Number(s.readyEpisodes)||0,episodeId)}:s);
  files['data/series-list.json']=JSON.stringify(index,null,2)+'\n';
  return {episodeId,files,preview:ep};
}
export function makeR2(env,http) {
  for(const name of ['R2_ENDPOINT','R2_BUCKET','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY'])if(!env[name])throw Error('Missing '+name);
  return (async()=>{
    const {AwsClient}=await import('aws4fetch');
    const client=new AwsClient({accessKeyId:env.R2_ACCESS_KEY_ID,secretAccessKey:env.R2_SECRET_ACCESS_KEY,service:'s3',region:'auto'});
    function url(key){if(key.includes('..')||!key.startsWith('data/'))throw Error('Invalid R2 key');return env.R2_ENDPOINT.replace(/\/+$/,'')+'/'+encodeURIComponent(env.R2_BUCKET)+'/'+key.split('/').map(encodeURIComponent).join('/');}
    async function call(key,init){const r=await client.fetch(url(key),{...init,signal:AbortSignal.timeout(22000)});if(!r.ok&&r.status!==404)throw Error(`R2 ${init?.method||'GET'} ${key}: HTTP ${r.status}`);return r;}
    return {async get(key){const r=await call(key,{method:'GET'});return r.status===404?null:await r.text();},async put(key,body,contentType='application/json; charset=utf-8'){const r=await call(key,{method:'PUT',body,headers:{'content-type':contentType}});if(!r.ok)throw Error('R2 upload failed: '+key);}};
  })();
}
export async function daily({env=process.env,http=fetch,store,now=new Date(),log=console.log}){
  const date=chinaDate(now);if(['Sat','Sun'].includes(date.weekday))return {date:date.date,status:'weekend',items:[]};
  store=store||await makeR2(env,http);
  const report={date:date.date,status:'started',items:[],errors:[],checkedAt:new Date().toISOString()};
  const reportKey=`data/__littlefox-sync/reports/${date.date}.json`;
  const readJson=async key=>{const s=await store.get(key);if(s===null)throw Error('Missing '+key);return JSON.parse(s);};
  try{
    const seriesList=await readJson('data/series-list.json');
    const scheduleUrl=MONTH_SCHEDULE+date.yearMonth;const response=await http(scheduleUrl);
    if(!response.ok)throw Error('Little Fox schedule HTTP '+response.status);
    const html=await response.text();const releases=scheduleReleases(html,date,seriesList);
    if(!releases.length){report.status='no_release_detected';report.warnings=['No new calendar entries matched existing series; verify the publishing schedule if official episodes were released today.'];return report;}
    // A shared catalog may change during a multi-episode run. Reload before each publish.
    for(const calendarRelease of releases){const item={seriesId:calendarRelease.seriesId,title:calendarRelease.title,calendarEpisodeNumber:calendarRelease.calendarEpisodeNumber,status:'checking',stage:'resolve_official_series_episode'};report.items.push(item);
      try{
        const official=await resolveOfficialSeriesEpisode(calendarRelease,http);
        const release={...calendarRelease,...official};
        item.episodeNumber=release.seriesEpisodeNumber;
        const base=`data/${release.seriesId}/`;
        const [episodes,readings,vocabularies,quizzes,series]=await Promise.all(['episodes.json','reading-lessons.json','vocabulary.json','quiz.json','series.json'].map(x=>readJson(base+x)));
        const maxEpisode=Math.max(0,...episodes.map(e=>Number(e.episodeId)||0));
        if(release.seriesEpisodeNumber>maxEpisode+1){item.status='blocked_sequence_gap';item.r2LatestEpisodeNumber=maxEpisode;item.missingEpisodeNumbers=Array.from({length:release.seriesEpisodeNumber-maxEpisode-1},(_,i)=>maxEpisode+i+1);continue;}
        const existing=episodes.find(e=>Number(e.episodeId)===release.seriesEpisodeNumber);
        if(existing){
          const existingId=existing.sourceContentId||existing.storyBook?.contentId;
          if(existingId===official.contentId){item.contentId=existingId;item.status='already_published';continue;}
          throw Error(`R2 episode number conflict at ${release.seriesEpisodeNumber}: existing C ID ${existingId||'missing'}, official C ID ${official.contentId}`);
        }
        item.stage='identify_official_cid';
        const id=await identifyCId(release,episodes,http);item.contentId=id||null;
        if(id!==official.contentId)throw Error(`C ID conflict: official catalog ${official.contentId}, verified resolver ${id}`);
        if(!id)throw Error('No official C ID and no verifiable next-ID candidate; refusing to guess');
        item.stage='verify_player';
        const player=await readPlayer(id,http);
        if(!isEpisodeMatch(player.item.cont_title,release.title))throw Error(`C ID ${id} title mismatch: ${player.item.cont_title} / ${release.title}`);
        item.stage='verify_m3u8';
        const video=await verifyPlaylist(player.video,http);
        item.stage='verify_storybook';
        const bookResponse=await http(BOOK(id),{method:'HEAD'});
        if(!bookResponse.ok && bookResponse.status!==405)throw Error('Storybook PDF HTTP '+bookResponse.status);
        let storybook=BOOK(id);
        if(env.LF_ALLOW_PONE_BOOK_MIRROR==='1')storybook=await uploadAuthorizedPdfToPone({id,sourceUrl:BOOK(id),http});
        item.stage='read_xml_captions';
        const cap=await http(CAPTION(id));if(!cap.ok)throw Error('Caption XML HTTP '+cap.status);
        const xml=await cap.text();
        let cues=[];let nativeError='';
        try{cues=parseCaptions(xml);}catch(e){nativeError=String(e.message||e);}
        if(cues.length<3){
          // Reuse the verified existing subtitle/XML parser from the main repo;
          // its support for nested text fields is broader than the new parser.
          try{
            const legacy=(await import('../../scripts/import-official-littlefox-captions.cjs')).default;
            cues=legacy.xmlCues(xml).map(x=>({start:x.startMs/1000,end:x.endMs/1000,text:x.text}));
          }catch(e){
            throw Error(`Caption XML cannot be parsed: ${String(e.message||e)}; native=${nativeError}; metadata=${captionShape(xml)}`);
          }
        }
        if(cues.length<3)throw Error('Official XML has fewer than three timed cues; metadata='+captionShape(xml));
        // Official Chinese-site source pages share the same verified C ID.
        // Fetch both: /org gives the exact English, /trans includes Chinese.
        item.stage='parse_official_bilingual_text';
        const textUrl=ORIGINAL_TEXT(id), translationUrl=TRANSLATED_TEXT(id);
        const [originalResponse,translationResponse]=await Promise.all([http(textUrl),http(translationUrl)]);
        if(!originalResponse.ok||!translationResponse.ok)throw Error(`Official Text HTML unavailable: original ${originalResponse.status}; translation ${translationResponse.status}`);
        const originalHtml=await originalResponse.text(),translatedHtml=await translationResponse.text();
        let paragraphs;
        try{paragraphs=bilingualTextParagraphs(originalHtml,translatedHtml);}
        catch(e){throw Error(`${String(e.message||e)}; originalShape=${textPageShape(originalHtml)}; translationShape=${textPageShape(translatedHtml)}`);}
        item.resources={video,storybook,caption:CAPTION(id),text:textUrl,textTranslation:translationUrl};
        item.stage='build_and_review_lessons';
        const course=await aiCourse({id,title:release.title,paragraphs,level:release.level,http,env});
        item.stage='prepare_r2_update';
        const freshSeriesList=await readJson('data/series-list.json');
        const update=prepareUpdate({seriesId:release.seriesId,release,id,video,cues,paragraphs,course,episodes,readings,vocabularies,quizzes,series,seriesList:freshSeriesList,sourceUrls:{text:textUrl,textTranslation:translationUrl,storybook},captionXml:xml});
        if(!update){item.status='already_published';continue;}
        item.episodeId=update.episodeId;
        if(env.LF_DRY_RUN!=='0'){item.status='ready_dry_run';item.fileCount=Object.keys(update.files).length;continue;}
        if(env.LF_ALLOW_PUBLISH!=='1')throw Error('LF_ALLOW_PUBLISH not enabled; no R2 course files modified');
        item.stage='backup_r2';
        // Back up originals BEFORE modifying any mutable course JSON. Each run is idempotent.
        const snapshotDate=Date.now();
        for(const key of Object.keys(update.files).filter(k=>k.endsWith('.json'))){
          const original=await store.get(key);if(original!==null)await store.put(`data/__littlefox-sync/backups/${snapshotDate}/${key.slice(5)}`,original);
        }
        // Subtitles and lesson content first; episodes.json becomes visible LAST for an existing series.
        // Updating the global series catalog alone does not hide an episode in an already-listed series.
        const indexKey='data/series-list.json';
        const episodeKey=base+'episodes.json';
        const entries=Object.entries(update.files).filter(([k])=>k!==indexKey&&k!==episodeKey);
        item.stage='upload_r2_assets';
        for(const [key,value] of entries)await store.put(key,value,key.endsWith('.vtt')?'text/vtt; charset=utf-8':key.endsWith('.xml')?'application/xml; charset=utf-8':'application/json; charset=utf-8');
        for(const [key,value] of entries){if(await store.get(key)!==value)throw Error('R2 read-back mismatch '+key);}
        // Final publication is the episode entry followed by the global discovery index.
        item.stage='commit_r2_episode_index';
        await store.put(episodeKey,update.files[episodeKey]);
        if(await store.get(episodeKey)!==update.files[episodeKey])throw Error('R2 episode index read-back mismatch');
        item.stage='commit_r2_global_index';
        await store.put(indexKey,update.files[indexKey]);
        if(await store.get(indexKey)!==update.files[indexKey])throw Error('R2 index read-back mismatch');
        // Verify the already-deployed public R2 reader without triggering a Netlify build.
        item.stage='verify_public_site';
        const site=(env.LF_PUBLIC_SITE||'https://yqxyy-r2.netlify.app').replace(/\/+$/,'');
        try {
          const publicResponse=await http(`${site}/${episodeKey}?check=${Date.now()}`,{signal:AbortSignal.timeout(15000)});
          if(!publicResponse.ok)throw Error('Site course index HTTP '+publicResponse.status);
          const publicEpisodes=await publicResponse.json();
          if(!Array.isArray(publicEpisodes)||!publicEpisodes.some(x=>x.sourceContentId===id))throw Error('Site does not yet expose new C ID');
          item.status='published_verified';
        } catch(error) {item.status='published_r2_site_unverified';item.siteWarning=String(error.message||error).slice(0,260);}
        item.fileCount=Object.keys(update.files).length;
      }catch(e){item.status='pending_failed';item.error=`${item.stage}: ${String(e.message||e)}`.slice(0,450);}
    }
    report.status=report.items.some(x=>x.status==='pending_failed')?'partial_or_blocked':'complete';return report;
  }catch(e){report.status='failed';report.errors.push(String(e.message||e));return report;}
  finally{try{await store.put(reportKey,JSON.stringify(report,null,2)+'\n');}catch(e){log('Report upload failed: '+String(e.message||e));}}
}
