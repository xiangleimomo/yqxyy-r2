import { createHash } from 'node:crypto';
import C from './v1-core.mjs';
import A from './v1-admin-core.mjs';
export function prepareUpload(input){
 if(input?.authorized!==true)throw Error('需要确认资源公开使用授权');
 const p=C.validate(input.course);
 if(p.status!=='published'||!p.media?.bilibili_url&&!p.media?.video_url)throw Error('须为已审核且有视频源的课程');
 const id=String(p.course.id||'');if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))throw Error('课程ID不合法');
 const media={...p.media};delete media.subtitle_tracks;
 if(!input.tracks&&p.media.subtitle_tracks){const refs=p.media.subtitle_tracks;const prefix='/data/video-study/published/'+id+'/';for(const lang of ['en','zh']){const value=refs[lang];if(/^https:\/\/u\.pone\.rs\/[A-Za-z0-9_-]+\.(?:json|txt)$/.test(value||''))continue;if(typeof value!=='string'||!value.startsWith(prefix)||!/^\/data\/video-study\/published\/[A-Za-z0-9_-]{1,100}\/[a-f0-9]{20}\/(?:en|zh)\.json$/.test(value)||!value.endsWith('/'+lang+'.json'))throw Error('已有字幕资源路径不合法');}media.subtitle_tracks={en:refs.en,zh:refs.zh};}
 let tracks=null,pack={...p,media};
 if(input.tracks){
  tracks={en:A.track(input.tracks.en),zh:A.track(input.tracks.zh)};
  if(p.words.length||p.grammar.length||p.quiz.length||p.quiz_fallbacks?.length)throw Error('已有教学引用的完整课程包不能重新对齐字幕');
  const built=A.create({id,title_zh:p.course.title_zh,title_en:p.course.title_en,cefr:p.course.cefr,category:p.course.category,media:{type:media.bilibili_url?'bilibili':'hls',url:media.bilibili_url||media.video_url},...tracks});
  pack={...p,media:built.pack.media,subtitles:built.pack.subtitles};
 }
 const hash=createHash('sha256').update(JSON.stringify({pack,tracks})).digest('hex').slice(0,20);
 const base='data/video-study/published/'+id+'/'+hash+'/';
 const objects=[];
 if(tracks){const refs={en:'/'+base+'en.json',zh:'/'+base+'zh.json'};pack.media.subtitle_tracks=refs;for(const lang of ['en','zh'])objects.push({key:base+lang+'.json',body:JSON.stringify({language:lang,cues:tracks[lang]})})}
 C.validate(pack);
 objects.push({key:base+'course.json',body:JSON.stringify(pack)});
 return {objects,path:'/'+base+'course.json',tracks:pack.media.subtitle_tracks||null};
}
