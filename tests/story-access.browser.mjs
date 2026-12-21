import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import {chromium} from 'playwright';
import bundledChromium from "@sparticuz/chromium";
import {serveData} from '../netlify/lib/r2-proxy.mjs';
import {checkStoryRequest, storySession} from '../netlify/lib/story-access.mjs';

const js=(await readFile(new URL('../js/app.js',import.meta.url),'utf8')).replace(/App\.start\(\);\s*$/,'window.testApp=App;');
const allowed='test.allowed.token', regular='test.regular.token';
const check=async token=>token===allowed?204:token===regular?403:401;
const server=createServer(async (input,output)=>{
  const url='http://localhost:'+server.address().port+input.url;
  const request=new Request(url,{method:input.method,headers:input.headers});
  let result;
  if(input.url==='/')result=new Response('<div id="app"></div><script src="/app.js"></script>',{headers:{'content-type':'text/html'}});
  else if(input.url==='/app.js')result=new Response(js,{headers:{'content-type':'application/javascript'}});
  else if(input.url==='/data/_story-access')result=await storySession(request,check);
  else result=await serveData(request,async key=>Response.json({key}),r=>checkStoryRequest(r,check));
  output.writeHead(result.status,Object.fromEntries(result.headers));
  output.end(Buffer.from(await result.arrayBuffer()));
});
server.listen(0);
await once(server,'listening');
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await bundledChromium.executablePath(),args:bundledChromium.args.filter(arg=>arg!=='--disable-web-security')});
  const page=await browser.newPage();
  await page.goto('http://localhost:'+server.address().port);
  const result=await page.evaluate(async ({allowed,regular})=>{
    const {testApp:app}=window;
    const path='data/series-list.json';
    const initial=(await fetch('/'+path)).status;
    const member=await app.updateStorySession({access_token:allowed},{reset:true});
    const story=await app.getJSON(path);
    const switching=await app.updateStorySession({access_token:regular},{reset:true});
    const after=(await fetch('/'+path)).status;
    const publicResponse=(await fetch('/data/movie-library/v2/index.json')).status;
    await app.updateStorySession({access_token:allowed},{reset:true});
    await app.updateStorySession(null);
    return {initial,member,story:story.key,switching,after,publicResponse,signedOut:(await fetch('/'+path)).status,cache:app.cache[path]};
  },{allowed,regular});
  assert.deepEqual(result,{initial:401,member:true,story:'data/series-list.json',switching:false,after:401,publicResponse:200,signedOut:401,cache:undefined});
  console.log('Chromium: guest, authorized login, account switch, logout, and unchanged movie endpoint passed');
} finally {
  await browser?.close();
  server.close();
}
