import {AwsClient} from 'aws4fetch';
import {makeStore} from '../supabase/functions/content-admin-inbox/r2.mjs';
import {PREFIX,digest} from '../supabase/functions/content-admin-inbox/protocol.mjs';
import {makeR2} from '../automation/littlefox-daily/core.mjs';
import {loadReleased} from './r2-native-movie-admin.mjs';
import {READING,ANNOUNCEMENTS,decode,validateReading} from './bootstrap-reading-catalog.mjs';
const env=process.env,store=await makeR2(env,fetch),state=await loadReleased(store);
const reading=await decode(await store.get(READING),2);validateReading(reading.data);
const bundled=JSON.parse(await store.get('data/books.json'));
if(!Array.isArray(bundled)||!bundled.length)throw Error('Missing bundled R2 book index');
const medals=JSON.parse(await store.get('data/medal-resources.json'));
if(!Array.isArray(medals)||!medals.length)throw Error('Missing R2 badge resource index');
const official=JSON.parse(await store.get('data/littlefox-episode-pdfs.json'));
if(!Array.isArray(official)||!official.length)throw Error('Missing Little Fox PDF index');
console.log('R2_READ_COMPATIBILITY '+JSON.stringify({bundled:bundled.length,medal_resources:medals.length,official_pdf_rows:official.length}));
const announcements=await decode(await store.get(ANNOUNCEMENTS),1);
const index=JSON.parse(await store.get('data/video-study/catalog-v2.json'));
const ids=new Set(state.rows.filter(x=>x.media_type==='movie').map(x=>x.id));
const missing=index.courses.filter(x=>x.status==='published'&&x.movie_resource_id&&!ids.has(x.movie_resource_id));
if(missing.length)throw Error('Published courses have missing film resources: '+missing.map(x=>x.id).join(','));
const client=new AwsClient({accessKeyId:env.R2_ACCESS_KEY_ID,secretAccessKey:env.R2_SECRET_ACCESS_KEY,service:'s3',region:'auto'});
const inbox=makeStore({client,endpoint:env.R2_ENDPOINT,bucket:env.R2_BUCKET});
const probe=PREFIX+'probe/'+await digest('maintenance-'+env.GITHUB_RUN_ID+'-'+env.GITHUB_RUN_ATTEMPT)+'.json';
const body=JSON.stringify({kind:'non-production-verification',run:env.GITHUB_RUN_ID});
try{
 await inbox.create(probe,body);
 if(await inbox.get(probe)!==body)throw Error('R2 intake readback failed');
 await inbox.create(probe,'{"must_not_overwrite":true}');
 if(await inbox.get(probe)!==body)throw Error('R2 conditional create did not preserve original');
 const queues={};for(const k of ['movie','source','reading','announcement'])queues[k]=(await inbox.list(k)).length;
 console.log('R2_AUTHORITY_ACCEPTANCE '+JSON.stringify({status:'verified',resources:state.rows.length,movies:ids.size,course_count:index.courses.filter(x=>x.status==='published').length,orphan_courses:missing.length,public_books:reading.data.rows.filter(x=>x.content_kind==='book').length,public_magazines:reading.data.rows.filter(x=>x.content_kind==='magazine').length,shelf:reading.data.shelf.length,announcements:announcements.data.rows.length,queues,conditional_create:true}));
}finally{
 await inbox.remove(probe);if(await inbox.get(probe)!==null)throw Error('Temporary probe cleanup failed');
}

// Deployed gateways must be reachable and fail closed before touching storage.
const project='https://aswyecjfjayvrlijmwzl.supabase.co';
for(const slug of ['content-admin-inbox','medals-catalog']){
 const url=project+'/functions/v1/'+slug,origin='https://yqxxyy.netlify.app';
 const pre=await fetch(url,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST'},signal:AbortSignal.timeout(20000)});
 if(pre.status!==204||pre.headers.get('access-control-allow-origin')!==origin)throw Error('Gateway CORS smoke failed: '+slug+' '+pre.status);
 const denied=await fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(20000)});
 if(denied.status!==401)throw Error('Unauthenticated gateway smoke failed: '+slug+' '+denied.status);
 console.log('GATEWAY_AUTH_SMOKE '+JSON.stringify({slug,cors:pre.status,anonymous:denied.status}));
}
