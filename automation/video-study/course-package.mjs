import {sha,isPone,isTask,isCourse,validateManifest} from '../../supabase/functions/video-study-source/protocol.mjs';

// A V2 shared film is identified by its canonical source manifest, never a playback URL.
export function packageMovieId(out){
 const v=out?.schemaVersion===2?out.source_manifest?.meta?.video:null;
 return v?.type==='movie'?v.movie_resource_id:out?.movie_resource_id;
}
export function validatePackage(out){
 if(!out||![1,2].includes(out.schemaVersion)||out.authorized!==true||out.reviewStatus!=='approved'||!isCourse(out.course_id)||!isTask(out.task_id)||!isTask(out.source_sha256))throw Error('Approved course package required');
 if(out.schemaVersion===1){if(!isPone(out.source_url))throw Error('Invalid Pone source manifest');return null}
 if(out.source_url!==undefined&&!isPone(out.source_url))throw Error('Invalid optional Pone manifest URL');
 const manifest=validateManifest(out.source_manifest);
 const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
 if(!exact(manifest,['schemaVersion','kind','task_id','authorized','meta','tracks'])||!exact(manifest.tracks,['en','zh'])||!exact(manifest.tracks.en,['url','sha256','count'])||(manifest.tracks.zh!==null&&!exact(manifest.tracks.zh,['url','sha256','count'])))throw Error('Unexpected source manifest fields');
 if(sha(JSON.stringify(manifest))!==out.source_sha256||manifest.task_id!==out.task_id||manifest.meta.course_id!==out.course_id)throw Error('Embedded source identity or digest mismatch');
 // Catalogue display defaults are part of the reviewed package, not an admin preregistration.
 const fields=out.catalog_metadata;
 if(!fields||typeof fields.featured!=='boolean'||!Number.isSafeInteger(fields.sort_order)||Math.abs(fields.sort_order)>1000000||Object.keys(fields).some(k=>!['featured','sort_order'].includes(k)))throw Error('Invalid catalogue metadata');
 const video=manifest.meta.video;
 if(video.type==='movie'){
  if(!/^tmdb-movie-[1-9][0-9]*$/.test(video.movie_resource_id))throw Error('Use the canonical R2 movie resource ID');
  if(out.movie_resource_id!==undefined&&out.movie_resource_id!==video.movie_resource_id)throw Error('Movie resource identity mismatch');
  if(!out.series_id||!Number.isSafeInteger(out.episode_number)||out.episode_number<1||!Number.isSafeInteger(out.segment_start_ms)||!Number.isSafeInteger(out.segment_end_ms)||out.segment_start_ms<0||out.segment_end_ms<=out.segment_start_ms)throw Error('Shared movie requires series, episode and absolute segment');
 }else if(out.movie_resource_id!==undefined)throw Error('V2 shared film must use movie source type, not a video URL');
 if(video.type==='bilibili'&&out.course_id!=='vs-bili-'+video.bvid.toLowerCase()+'-p'+video.p)throw Error('BV and page must match the canonical course ID');
 return manifest;
}
export function validPackage(out){try{validatePackage(out);return true}catch{return false}}
