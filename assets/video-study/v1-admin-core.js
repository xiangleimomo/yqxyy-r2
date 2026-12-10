(function(root){
"use strict";
const M=typeof module!=="undefined"&&module.exports?require("./v1-media-core.js"):root.VSMediaCore;
const C=typeof module!=="undefined"&&module.exports?require("./v1-core.js"):root.VSCore;
function source(type,value){
 if(type==="movie"){
  const id=String(value||"").trim();
  if(!/^tmdb-movie-[1-9][0-9]*$/.test(id))throw Error("请输入正式电影资源ID：tmdb-movie-数字");
  return {type,movie_resource_id:id};
 }
 const s=M.identifySource(value);
 if(type==="bilibili"){
  if(s.type!=="bilibili"||!Number.isSafeInteger(s.p)||s.p<1||s.p>1000)throw Error("请输入正确的BV号或B站视频链接");
  return {type,bvid:s.bvid,p:s.p,url:"https://www.bilibili.com/video/"+s.bvid+"/?p="+s.p};
 }
 if(type!=="hls"||s.type!=="hls"||!s.url.startsWith("https://"))throw Error("长视频请输入 HTTPS M3U8 直链");
 return {type,url:s.url};
}
function track(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>20000)throw Error("字幕为空或超过20000条");
 const seen=new Set(),out=[];
 for(const c of rows){const s=Number(c.start_ms),e=Number(c.end_ms),text=String(c.text??"").trim();if(!Number.isSafeInteger(s)||!Number.isSafeInteger(e)||s<0||e<=s||e>86400000||!text||text.length>2000)throw Error("字幕时间轴或文本异常");const key=JSON.stringify([s,e,text]);if(!seen.has(key)){seen.add(key);out.push({start_ms:s,end_ms:e,text})}}
 return out.sort((a,b)=>a.start_ms-b.start_ms||a.end_ms-b.end_ms);
}
function pair(en,zh){
 let j=0,active=[],i=0;
 return en.map(c=>{while(j<zh.length&&zh[j].start_ms<c.end_ms){active.push(zh[j++])}active=active.filter(z=>z.end_ms>c.start_ms);const matches=active.filter(z=>Math.min(c.end_ms,z.end_ms)-Math.max(c.start_ms,z.start_ms)>40);return{id:"cue_"+String(++i).padStart(5,"0"),start_ms:c.start_ms,end_ms:c.end_ms,en:c.text,zh:[...new Set(matches.map(z=>z.text))].join("\n"),highlights:[]}});
}
function create({id,title_zh,title_en,cefr,category,media,en,zh}){
 if(!/^[a-z0-9_-]{1,100}$/.test(id||"")||!String(title_zh||"").trim()||!["A1","A2","B1","B2","C1","C2"].includes(cefr))throw Error("请填写有效课程ID、中文标题及难度");
 const s=source(media.type,media.url),english=track(en),chinese=track(zh),subtitles=pair(english,chinese);
 if(!subtitles.some(c=>c.zh))throw Error("两种字幕时间轴完全不匹配，请先校准");
 const pack={schemaVersion:"1.0",status:"published",course:{id,title_zh,title_en:title_en||"",cefr,series:"视频精学",category},media:s.type==="bilibili"?{bilibili_url:s.url}:{video_url:s.url},subtitles,words:[],grammar:[],quiz:[],quiz_fallbacks:[]};
 return {pack:C.validate(pack),tracks:{en:english,zh:chinese},matched:subtitles.filter(c=>c.zh).length};
}
function pickLang(tracks,lang){
 const match=t=>{const l=String(t.lan||t.lang||"").toLowerCase(),n=String(t.label||t.name||"");return lang==="en"?/^(?:ai-)?en(?:-|$)/.test(l)||/english|英文|英语/i.test(n):/^(?:ai-)?zh(?:-|$)/.test(l)||/chinese|中文|汉语/i.test(n)};
 const x=tracks.filter(match);return x.find(t=>!/^ai-/i.test(t.lan||t.lang||""))||x[0];
}
function segmentedVtt(text,offset,duration){
 const cues=M.parseText(text);
 if(!cues.length)return [];
 // A timestamp map is tied to the media clock, which cannot be inferred from
 // the subtitle playlist alone. Do not guess an offset for ambiguous tracks.
 if(/X-TIMESTAMP-MAP/i.test(text))throw Error("分段字幕含独立媒体时钟，请导入已校准的完整VTT/SRT");
 const a=offset*1000,b=(offset+duration)*1000;
 // Support unambiguous absolute-timeline cues or segment-relative cues.
 const abs=cues.every(c=>c.start_ms>=a-1000&&c.end_ms<=b+1000);
 const local=cues.every(c=>c.start_ms>=0&&c.end_ms<=duration*1000+1000);
 if(offset===0||abs&&!local)return cues;
 if(local&&!abs)return cues.map(c=>({...c,start_ms:c.start_ms+a,end_ms:c.end_ms+a})).map(c=>({...c,start_ms:Math.round(c.start_ms),end_ms:Math.round(c.end_ms)}));
 throw Error("分段字幕时间轴不明确，请导入完整字幕");
}
const api={source,track,pair,create,pickLang,segmentedVtt};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.VSAdminCore=api;
})(typeof window!=="undefined"?window:globalThis);
