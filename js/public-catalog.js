/* Public R2 snapshots only; never cache private or administrative data. */
(function(root){
 const groups=new Set(["movies-animated","movies-kids","movies-documentary","movies-animation","books","magazines","video-study-legacy","playback-config"]);
 const entries=new Map(),flights=new Map(),epochs=new Map(),liveUntil=new Map(),ttl=60000;
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const id=x=>obj(x)&&typeof x.id==="string"&&x.id.length>0&&x.id.length<=160;
 function valid(group,data){
  if(group.startsWith("movies-"))return Array.isArray(data)&&data.every(r=>id(r)&&r.category===group.slice(7)&&["movie","tv"].includes(r.media_type)&&typeof r.title==="string"&&!Object.hasOwn(r,"created_by")&&!Object.hasOwn(r,"playback_sources"));
  if(group==="books"||group==="magazines")return obj(data)&&Array.isArray(data.rows)&&Array.isArray(data.shelf)&&data.rows.every(r=>id(r)&&r.content_kind===(group==="books"?"book":"magazine")&&!Object.hasOwn(r,"owner_id"))&&data.shelf.every(r=>id(r)&&typeof r.deleted==="boolean"&&!Object.hasOwn(r,"owner_id"));
  if(group==="video-study-legacy")return Array.isArray(data)&&data.every(r=>id(r)&&r.status==="published"&&typeof r.course_path==="string");
  return group==="playback-config"&&obj(data)&&Array.isArray(data.providers);
 }
 async function read(group){
  if(!groups.has(group))throw Error("未知公开目录");
  if(Date.now()<(liveUntil.get(group)||0))throw Error("资源已修改，等待目录发布");
  const entry=entries.get(group),epoch=epochs.get(group)||0;
  if(entry&&Date.now()-entry.at<ttl)return entry.data;
  if(flights.has(group))return flights.get(group);
  const promise=(async()=>{
   const headers={};if(entry?.etag)headers["If-None-Match"]=entry.etag;
   const r=await fetch("/data/public-catalog/v1/"+group+".json",{headers,cache:"no-store",signal:AbortSignal.timeout(4500)});
   let next;
   if(r.status===304&&entry)next={...entry,at:Date.now()};
   else{
    if(!r.ok)throw Error("公开目录 HTTP "+r.status);
    const d=await r.json();
    if(!obj(d)||d.schemaVersion!==1||d.group!==group||!/^[a-f0-9]{64}$/.test(d.version||"")||!valid(group,d.data))throw Error("公开目录格式错误："+group);
    next={data:d.data,version:d.version,etag:r.headers.get("etag"),at:Date.now()};
   }
   if((epochs.get(group)||0)!==epoch||Date.now()<(liveUntil.get(group)||0))throw Error("读取期间目录发生变更");
   entries.set(group,next);return next.data;
  })().finally(()=>{if(flights.get(group)===promise)flights.delete(group)});
  flights.set(group,promise);return promise;
 }
 function preferLive(names,ms=240000){for(const g of names){if(!groups.has(g))continue;epochs.set(g,(epochs.get(g)||0)+1);entries.delete(g);flights.delete(g);liveUntil.set(g,Date.now()+ms)}}
 root.PublicCatalog={read,preferLive};
})(typeof window!=="undefined"?window:globalThis);
