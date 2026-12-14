import {ORIGINAL_TEXT,TRANSLATED_TEXT,bilingualTextParagraphs,decodeHtml,textParagraphs} from './core.mjs';
export const SONG_MODE='official_song_read_v1';
const tidy=s=>decodeHtml(s||'').normalize('NFKC').replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
export function songScope(out,id){
 const m=/^little-fox-[a-z0-9-]+-(srv\d{5})$/.exec(out.seriesId);
 if(out.coursePolicy!==SONG_MODE||out.publicationAuthorized!==true||out.level!==0||!m||!/^C\d{7}$/.test(id)||out.contentId!==id||
 !/^\d{4}-\d{2}-\d{2}$/.test(out.releaseDate||'')||out.quiz!=null||out.video!=null||out.captionMetadata!=null||
 out.officialSourceUrls?.textOriginal!==ORIGINAL_TEXT(id)||out.officialSourceUrls?.textTranslation!==TRANSLATED_TEXT(id)||
 Object.keys(out.officialSourceUrls).some(k=>!['textOriginal','textTranslation'].includes(k))||
 !['englishText','officialChineseText','episodeTitleMatched','catalogMatched'].every(k=>out.sourceVerification?.[k]===true)||
 ['storybook','subtitleXml','officialQuiz','video'].some(k=>out.sourceVerification?.[k]))
 throw Error('Invalid explicit official song Read/Word outbox');
 return 'https://www.littlefox.com/en/songs/contents_list_v2/'+m[1].toUpperCase();
}
export function songCatalogBinding(html,out){
 const cards=[];
 const scope=html.match(/id=["\']booklist["\'][^>]*>([\s\S]*?)<div[^>]+class=["\'][^"\']*\blist_img_cont2\b/i)?.[1];
 if(!scope)throw Error("Official song text list missing");
 for(const [tag] of scope.matchAll(/<li\b[^>]*>/gi)){
  const attrs=Object.fromEntries([...tag.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]]));
  if(attrs['data-conttype']==='M'&&attrs['data-fcid']===out.contentId&&attrs['data-stepno']&&attrs['data-opendate'])cards.push(attrs);
 }
 if(cards.length!==1||tidy(cards[0]['data-contname'])!==tidy(out.title)||cards[0]['data-opendate']!==out.releaseDate.replace(/-/g,''))
  throw Error('Official song catalog does not uniquely match C-ID, title and date');
}
// Some official song translations cover a whole stanza rather than each line.
// Verify all English lines against /org in order before retaining grouped translations.
export function songParagraphs(en,zh){
 try{return bilingualTextParagraphs(en,zh);}catch(e){
  const official=textParagraphs(en);
  const scope=zh.match(/<div[^>]+class=["']original_cont_box["'][^>]*>([\s\S]*?)<\/dd>/i)?.[1]||'';
  const parts=scope.split(/<div\s+class=["']([ek])["']\s*>/i).slice(1);
  const groups=[];
  for(let j=0;j<parts.length;j+=2){
    const lines=[...parts[j+1].matchAll(/<div\s+class=["']talk["']\s*>\s*<span[^>]*>([\s\S]*?)<\/span>/gi)].map(m=>tidy(m[1].replace(/<[^>]*>/g,' '))).filter(Boolean);
    if(!lines.length)throw e;
    if(parts[j].toLowerCase()==='e'){
      if(groups.at(-1)&&!groups.at(-1).zh)throw e;
      groups.push({en:lines});
    }else{
      if(!groups.at(-1)||groups.at(-1).zh||lines.some(x=>!/[\u3400-\u9fff]/u.test(x)))throw e;
      groups.at(-1).zh=lines;
    }
  }
  const all=groups.flatMap(g=>g.en);
  if(!groups.length||groups.some(g=>!g.zh)||all.length!==official.length||all.some((x,i)=>x!==tidy(official[i].text)))throw e;
  return groups.map((g,i)=>({id:'p'+(i+1),text:g.en.join(' '),translation:g.zh.join(' ')}));
 }
}
export async function prepareSongRead({out,id,episodes,historical=[],series,seriesList,readings,vocabularies,get}){
 const catalog=songScope(out,id),base='data/'+out.seriesId+'/';
 if(Number(series.level??series.levelNo)!==0||!Array.isArray(seriesList)||seriesList.filter(s=>s.seriesId===out.seriesId&&Number(s.level??s.levelNo)===0).length!==1)throw Error('Series is not uniquely registered at level zero');
 if(!Array.isArray(episodes)||!Array.isArray(historical))throw Error('Invalid existing song indexes');
 const all=[...episodes,...historical],num=out.episodeNumber;
 if(!Number.isSafeInteger(num)||num!==Math.max(0,...episodes.map(e=>Number(e.episodeId)||0))+1||
 all.some(e=>Number(e.episodeId)===num||e.sourceContentId===id||e.storyBook?.contentId===id)||
 Object.hasOwn(readings,num)||Object.hasOwn(vocabularies,num))throw Error('Song already exists or local ID is not safely append-only');
 const [html,en,zh]=await Promise.all([catalog,ORIGINAL_TEXT(id),TRANSLATED_TEXT(id)].map(async u=>(await get(u)).text()));
 songCatalogBinding(html,out);
 for(const page of [en,zh]){
  const title=page.match(/<title>\s*([^<]+)\s*<\/title>/i)?.[1];
  if(!title||tidy(title.split('|')[0])!==tidy(out.title))throw Error('Official song Read title does not match');
 }
 const paragraphs=songParagraphs(en,zh);
 if(!paragraphs.length||paragraphs.some(p=>!p.text?.trim()||!p.translation?.trim()))throw Error('Incomplete bilingual song lyrics');
 const vocabulary=out.vocabulary;
 const hasTerm=(line,term)=>new RegExp('(?:^|[^\\p{L}\\p{N}])'+term.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&')+'(?=$|[^\\p{L}\\p{N}])','iu').test(line);
 if(!Array.isArray(vocabulary)||vocabulary.length<3||vocabulary.length>7||
 new Set(vocabulary.map(v=>tidy(v.word).toLowerCase())).size!==vocabulary.length||
 vocabulary.some(v=>!v.word?.trim()||!v.meaningZh?.trim()||!v.example?.trim()||!v.exampleZh?.trim()||
 !hasTerm(v.example,v.word)||!Array.isArray(v.paragraphIds)||!v.paragraphIds.length||
 new Set(v.paragraphIds).size!==v.paragraphIds.length||
 v.paragraphIds.some(pid=>!paragraphs.some(p=>p.id===pid&&p.text.includes(v.example)))))throw Error('Song vocabulary lacks exact official Read example evidence');
 const ep={episodeId:num,title:out.title,titleZh:out.titleZh||'',releaseDate:out.releaseDate,status:'published',sourceContentId:id,sourceType:'hls',videoStatus:'awaiting_user_video',video:{source:'hls',hlsUrl:null},modules:{watch:false,read:true,words:true,vocabulary:true,phrases:false,grammar:false,quiz:false,review:false},unlockRequiresQuiz:false,sourceUrls:{video:null,text:ORIGINAL_TEXT(id),textTranslation:TRANSLATED_TEXT(id),catalog},officialSong:{seriesCatalogUrl:catalog,releaseDate:out.releaseDate,ordering:'local_append'}};
 const json=x=>JSON.stringify(x,null,2)+'\n';
 return {episodeId:num,preview:ep,paragraphCount:paragraphs.length,files:{[base+'episodes.json']:json([...episodes,ep]),[base+'reading-lessons.json']:json({...readings,[num]:{episodeId:num,title:ep.title,source:'official-text',sourceId:id,paragraphs}}),[base+'vocabulary.json']:json({...vocabularies,[num]:vocabulary.map(v=>({...v,source:'generated-and-evidence-checked-from-official-text'}))}),[base+'series.json']:json({...series,totalEpisodes:Math.max(Number(series.totalEpisodes)||0,num)}),'data/series-list.json':json(seriesList.map(s=>s.seriesId===out.seriesId?{...s,readyEpisodes:Math.max(Number(s.readyEpisodes)||0,num)}:s))}};
}
