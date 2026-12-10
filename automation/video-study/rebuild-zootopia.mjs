import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import {fetchSource,buildCourse} from './publish.mjs';
const norm=s=>String(s||'').toLowerCase().replace(/[’‘]/g,"'");
const posMap={'n.':'noun','v.':'verb','adj.':'adjective','adv.':'adverb','prep.':'preposition','pron.':'pronoun','conj.':'conjunction'};
const expected={matching:1,meaning_mcq:2,audio_meaning_mcq:1,video_cloze:2,sentence_cloze:1,grammar_mcq:2,word_speaking:1};
function occurrence(text,form){
 if(!form)return null;
 const escaped=norm(form).trim().split(/\s+/).map(s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')).join('\\s+');
 const m=new RegExp('(^|[^a-z0-9])('+escaped+')(?=$|[^a-z0-9])','i').exec(norm(text));
 if(!m)return null;
 const i=m.index+m[1].length,a=Array.from(text.slice(0,i)).length,b=a+Array.from(m[2]).length;
 return {start_char:a,end_char:b,surface:Array.from(text).slice(a,b).join('')};
}
export function enrich(out,old,lex,curriculum){
 const issues=[],notes=[],highlights={},candidates=[],cues=old.pack.subtitles,byId=new Map(cues.map(c=>[c.id,c]));
 const words=out.words.map(w=>{
  const d=lex[norm(w.lemma).trim()];if(!d)throw Error('No evidence for '+w.lemma);
  const levels=[...new Set(d.cefr_options.filter(x=>posMap[w.pos]?x.pos===posMap[w.pos]:w.type==='phrase').map(x=>x.level))];
  const next={...w,frequency:d.frequency,frequency_rank:d.rank,frequency_zipf:d.zipf,frequency_source:'wordfreq 3.1.1 English best; high >=4, medium >=3, low >0',frequency_rank_source:d.rank?'ECDICT frq':null,ipa_uk:d.phonetic,ipa_us:null,phonetic_source:d.phonetic?'ECDICT 39cfb967; mainly British notation':null,cefr:levels.length===1?levels[0]:null,cefr_candidates:levels,cefr_source:levels.length?'CEFR-J Wordlist Version 1.5, Yukio Tono, TUFS; openlanguageprofiles d4e45b75':null,exam_tags:d.exam_tags,exam_tags_source:d.matched_ecdict?'ECDICT 39cfb967 exact headword':null};
  if(!next.cefr)notes.push({word:w.lemma,kind:'CEFR unmatched or ambiguous'});
  if(!next.ipa_uk)notes.push({word:w.lemma,kind:'IPA unmatched'});
  if(!d.exam_tags.length)notes.push({word:w.lemma,kind:'no verified exam tag'});
  if(next.frequency==='unknown')issues.push({word:w.lemma,kind:'frequency unmatched'});
  const forms=[...new Set([w.surface,w.lemma,...d.forms].filter(Boolean))].sort((a,b)=>b.length-a.length);
  const primary=byId.get(w.primary_cue_id),match=primary&&forms.map(f=>occurrence(primary.en,f)).find(Boolean);
  if(!match){issues.push({word:w.lemma,kind:'primary cue mismatch',cue:w.primary_cue_id});return next}
  next.surface=match.surface;
  next.cue_ids=[...new Set([w.primary_cue_id,...w.cue_ids])].filter(id=>byId.has(id)&&forms.some(f=>occurrence(byId.get(id).en,f)));
  if(next.frequency!=='unknown')for(const id of next.cue_ids){
   const h=forms.map(f=>occurrence(byId.get(id).en,f)).find(Boolean);
   if(h)candidates.push({id,h:{word_id:w.id,...h},phrase:w.type==='phrase'});
  }
  return next;
 });
 candidates.sort((a,b)=>Number(b.phrase)-Number(a.phrase)||(b.h.end_char-b.h.start_char)-(a.h.end_char-a.h.start_char));
 for(const x of candidates)if(!highlights[x.id])highlights[x.id]=[x.h];
 const covered=new Set(Object.values(highlights).flat().map(x=>x.word_id));
 for(const w of words)if(!covered.has(w.id)&&w.frequency!=='unknown'){
  for(const c of cues){if(highlights[c.id])continue;const h=occurrence(c.en,w.surface);if(h){highlights[c.id]=[{word_id:w.id,...h}];if(!w.cue_ids.includes(c.id))w.cue_ids.push(c.id);covered.add(w.id);break}}
  if(!covered.has(w.id))notes.push({word:w.lemma,kind:'one highlight per cue limit'});
 }
 for(const g of out.grammar){
  if(curriculum[g.curriculum_point_id]!==g.curriculum_point_name)issues.push({grammar:g.point_id,kind:'curriculum mismatch'});
  if(!g.pattern||!g.explanation_zh||g.cue_ids.some(id=>!byId.has(id)))issues.push({grammar:g.point_id,kind:'grammar reference missing'});
 }
 const counts={};
 for(const q of out.quiz){
  counts[q.type]=(counts[q.type]||0)+1;
  if(!String(q.explanation_zh||'').trim())issues.push({question:q.id,kind:'missing explanation'});
  if(q.type==='video_cloze'){
   const text=(q.cue_ids||[]).map(id=>byId.get(id)?.en||'').join(' ');
   if(!q.blank?.answer||!occurrence(text,q.blank.answer))issues.push({question:q.id,kind:'answer not in source'});
   const first=byId.get(q.cue_ids?.[0]),last=byId.get(q.cue_ids?.at(-1));
   if(!first||!last||!q.clip||q.clip.start_ms!==first.start_ms||q.clip.end_ms!==last.end_ms)issues.push({question:q.id,kind:'clip mismatch'});
  }
 }
 for(const [k,v] of Object.entries(expected))if(counts[k]!==v)issues.push({kind:'quiz distribution',type:k,expected:v,actual:counts[k]||0});
 if(!out.quiz_fallbacks?.length)issues.push({kind:'speech fallback missing'});
 const candidate={...out,words,highlights_by_cue:highlights,reviewNotes:out.reviewNotes+'；词汇根据固定词库匹配，教学内容需独立人工复审。'};
 return {candidate,issues,notes,summary:{words:words.length,frequency:words.filter(w=>w.frequency!=='unknown').length,cefr:words.filter(w=>w.cefr).length,ipa:words.filter(w=>w.ipa_uk).length,exam:words.filter(w=>w.exam_tags.length).length,highlights:Object.keys(highlights).length,grammar:out.grammar.length,quiz:out.quiz.length,cues:cues.length}};
}
const dir='automation/video-study/outbox',dest='/tmp/video-study-rebuild';
const lex=JSON.parse(await readFile('/tmp/video-study-lexical.json','utf8')),curriculum=JSON.parse(await readFile(new URL('./curriculum-v1.json',import.meta.url),'utf8')),selected=[];
for(const f of await readdir(dir))if(/^[a-f0-9]{64}\.json$/.test(f)){const out=JSON.parse(await readFile(dir+'/'+f,'utf8'));if(out.series_id==='film-tmdb269149')selected.push({f,out})}
selected.sort((a,b)=>a.out.episode_number-b.out.episode_number);
if(selected.length!==15||selected.some((x,i)=>x.out.episode_number!==i+1||x.out.movie_resource_id!=='tmdb-movie-269149'))throw Error('Expected exactly 15 movie episodes');
await mkdir(dest,{recursive:true});
const report=[];
for(const {f,out} of selected){
 try{
  const source=await fetchSource(out.source_url,out.source_sha256),old=buildCourse(out,source),r=enrich(out,old,lex,curriculum),built=buildCourse(r.candidate,source);
  // Candidate only: do not write R2 or change catalogue until independent teaching review.
  await writeFile(dest+'/'+f,JSON.stringify(r.candidate,null,2));
  const row={episode:out.episode_number,title:built.pack.course.title_zh,status:r.issues.length?'needs_review':'lexical_candidate_verified',...r.summary,issues:r.issues,notes:r.notes};
  report.push(row);console.log(JSON.stringify(row));
 }catch(e){const row={episode:out.episode_number,status:'failed',error:String(e.message).replace(/https?:\/\/\S+/g,'[URL]').slice(0,200)};report.push(row);console.log(JSON.stringify(row))}
}
await writeFile(dest+'/report.json',JSON.stringify(report,null,2));
console.log('REBUILD_SUMMARY '+JSON.stringify({episodes:report.length,verified:report.filter(r=>r.status==='lexical_candidate_verified').length,needsReview:report.filter(r=>r.status==='needs_review').length,failed:report.filter(r=>r.status==='failed').length,...Object.fromEntries(['words','frequency','cefr','ipa','exam','highlights','cues'].map(k=>[k,report.reduce((a,r)=>a+(r[k]||0),0)]))}));
if(report.some(r=>r.status==='failed'))process.exitCode=1;
