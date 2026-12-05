import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const script=readFileSync(new URL('../../../js/video-resolver.js',import.meta.url),'utf8');
function fixture(data={}){
  const calls=[],timers=[];const window={SFCloud:{client:{auth:{getSession:async()=>({data:{session:{access_token:'viewer-token'}}})}}}};
  const context={window,URL,URLSearchParams,AbortSignal,AbortController,Date,
    fetch:async(url,options)=>{calls.push({url,options});return Response.json({success:true,provider:'licensed',type:'hls',url:'https://media.example.com/master.m3u8',native_playable:true,headers_required:false,refreshable:true,expires_at:new Date(Date.now()+120000).toISOString(),...data});},
    setTimeout:(callback,delay)=>{timers.push({callback,delay});return timers.length;},clearTimeout:id=>{if(timers[id-1])timers[id-1].cancelled=true;}};
  vm.runInNewContext(script,context);return {window,calls,timers,client:window.VideoResolver};
}
test('disabled resolver makes no network requests and leaves legacy playback available',async()=>{
  const f=fixture();assert.equal(f.client.enabled,false);assert.equal((await f.client.providers()).length,0);assert.equal(f.calls.length,0);
});
test('client uses Supabase token, never sends cookies, resolves TV metadata',async()=>{
  const f=fixture();f.window.STORYFOX_VIDEO_RESOLVER={endpoint:'https://resolver.example.com/'};
  await f.client.resolve({tmdbId:1044,mediaType:'tv',directRuleMetadata:{season_number:2,episode_number:3}},'licensed');
  const {url,options}=f.calls[0];const params=new URL(url).searchParams;
  assert.equal(params.get('season'),'2');assert.equal(params.get('episode'),'3');
  assert.equal(options.headers.Authorization,'Bearer viewer-token');assert.equal(options.credentials,'omit');
});
test('client rejects missing auth, embedded sources, expired tokens and cross-provider replies',async()=>{
  for(const data of [{type:'embed'},{headers_required:true},{provider:'other'},{url:'javascript:alert(1)'},{expires_at:'invalid'},{expires_at:new Date(Date.now()-1).toISOString()}]){
    const f=fixture(data);f.window.STORYFOX_VIDEO_RESOLVER={endpoint:'https://resolver.example.com/'};
    await assert.rejects(f.client.resolve({tmdbId:671},'licensed'));
  }
  const f=fixture();f.window.STORYFOX_VIDEO_RESOLVER={endpoint:'https://resolver.example.com/'};f.window.SFCloud=null;
  await assert.rejects(f.client.resolve({tmdbId:671},'licensed'));assert.equal(f.calls.length,0);
});
test('renewal remains on the same provider and cleanup cancels future renewal',async()=>{
  const f=fixture();f.window.STORYFOX_VIDEO_RESOLVER={endpoint:'https://resolver.example.com/'};
  const initial=await f.client.resolve({tmdbId:671},'licensed');let applied=0;
  const stop=f.client.watch({tmdbId:671},'licensed',initial,async()=>{applied++;},()=>assert.fail('renewal failed'));
  await f.timers[0].callback();assert.equal(applied,1);assert.equal(f.calls.length,2);
  assert.equal(new URL(f.calls[1].url).searchParams.get('provider'),'licensed');
  stop();assert.equal(f.timers[1].cancelled,true);assert.equal(f.calls[1].options.signal.aborted,true);
});
