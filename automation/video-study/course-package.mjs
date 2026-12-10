import {sha,isPone,isTask,isCourse,validateManifest} from '../../supabase/functions/video-study-source/protocol.mjs';

export function validatePackage(out){
 if(!out||![1,2].includes(out.schemaVersion)||out.authorized!==true||out.reviewStatus!=='approved'||!isCourse(out.course_id)||!isTask(out.task_id)||!isTask(out.source_sha256))throw Error('Approved course package required');
 if(out.schemaVersion===1){if(!isPone(out.source_url))throw Error('Invalid Pone source manifest');return null}
 if(out.source_url!==undefined&&!isPone(out.source_url))throw Error('Invalid optional Pone manifest URL');
 const manifest=validateManifest(out.source_manifest);
 if(sha(JSON.stringify(manifest))!==out.source_sha256||manifest.task_id!==out.task_id||manifest.meta.course_id!==out.course_id)throw Error('Embedded source identity or digest mismatch');
 // Catalogue display defaults are part of the reviewed package, not an admin preregistration.
 const fields=out.catalog_metadata;
 if(!fields||typeof fields.featured!=='boolean'||!Number.isSafeInteger(fields.sort_order)||Math.abs(fields.sort_order)>1000000||Object.keys(fields).some(k=>!['featured','sort_order'].includes(k)))throw Error('Invalid catalogue metadata');
 const video=manifest.meta.video;
 if(video.type==='movie'&&out.movie_resource_id!==video.movie_resource_id)throw Error('Movie resource identity mismatch');
 if(video.type==='bilibili'&&out.course_id!=='vs-bili-'+video.bvid.toLowerCase()+'-p'+video.p)throw Error('BV and page must match the canonical course ID');
 return manifest;
}
export function validPackage(out){try{validatePackage(out);return true}catch{return false}}
