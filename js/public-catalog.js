/* Public R2 snapshots only; never cache private or administrative data. */
(function(root){
 const groups=new Set(["movies-animated","movies-kids","movies-documentary","movies-animation","books","magazines","video-study-legacy","playback-config"]);
 const entries=new Map(),flights=new Map(),epochs=new Map(),liveUntil=new Map(),ttl=60000;
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 // Persist only small, validated public snapshots across app restarts.
 const diskKey=g=>"sf-public-catalog-v1:"+g,limit=160000;
 function restore(group){
  if(group==="books"||group==="movies-animation")return null;
  try{
   const raw=localStorage.getItem(diskKey(group));if(!raw||raw.length>limit)return null;
   const e=JSON.parse(raw),now=Date.now();
   if(e.liveUntil>now&&e.liveUntil<now+300000){liveUntil.set(group,e.liveUntil);return null;}
   if(!Number.isFinite(e.at)||e.at>now||now-e.at>=ttl||!/^[a-f0-9]{64}$/.test(e.version||"")||!valid(group,e.data))return null;
   return e;
  }catch{return null}
 }
 function persist(group,value){if(group==="books"||group==="movies-animation")return;try{const raw=JSON.stringify(value);if(raw.length<=limit)localStorage.setItem(diskKey(group),raw);else localStorage.removeItem(diskKey(group))}catch{}}
 const id=x=>obj(x)&&typeof x.id==="string"&&x.id.length>0&&x.id.length<=160;
 function valid(group,data){
  if(group.startsWith("movies-"))return Array.isArray(data)&&data.every(r=>id(r)&&r.category===group.slice(7)&&["movie","tv"].includes(r.media_type)&&typeof r.title==="string"&&!Object.hasOwn(r,"created_by")&&!Object.hasOwn(r,"playback_sources"));
  if(group==="books"||group==="magazines")return obj(data)&&Array.isArray(data.rows)&&Array.isArray(data.shelf)&&data.rows.every(r=>id(r)&&r.content_kind===(group==="books"?"book":"magazine")&&!Object.hasOwn(r,"owner_id"))&&data.shelf.every(r=>id(r)&&typeof r.deleted==="boolean"&&!Object.hasOwn(r,"owner_id"));
  if(group==="video-study-legacy")return Array.isArray(data)&&data.every(r=>id(r)&&r.status==="published"&&typeof r.course_path==="string");
  return group==="playback-config"&&obj(data)&&Array.isArray(data.providers);
 }
 async function read(group){
  if(!groups.has(group))throw Error("未知公开目录");
  if(!entries.has(group)&&!liveUntil.has(group)){const saved=restore(group);if(saved)entries.set(group,saved);}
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
   entries.set(group,next);persist(group,next);return next.data;
  })().finally(()=>{if(flights.get(group)===promise)flights.delete(group)});
  flights.set(group,promise);return promise;
 }
 function preferLive(names,ms=240000){for(const g of names){if(!groups.has(g))continue;epochs.set(g,(epochs.get(g)||0)+1);entries.delete(g);flights.delete(g);liveUntil.set(g,Date.now()+ms);persist(g,{liveUntil:liveUntil.get(g)})}}
 root.PublicCatalog={read,preferLive};
})(typeof window!=="undefined"?window:globalThis);
