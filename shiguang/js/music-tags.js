import { simplified } from './chinese.js';
// Read only bounded ID3 text tags; audio bytes stay on the user's device until upload.
export async function readMusicTags(file) {
  const b=new Uint8Array(await file.slice(0,2*1024*1024).arrayBuffer()), tags={};
  const str=(a)=>String.fromCharCode(...a);
  if(str(b.slice(0,3))!=='ID3'||![3,4].includes(b[3])||(b[5]&0xc0))return tags;
  const sync=a=>a.reduce((v,n)=>(v<<7)|(n&127),0);
  const end=Math.min(b.length,10+sync(b.slice(6,10)));
  for(let p=10;p+10<=end;) {
    const id=str(b.slice(p,p+4)),n=b[3]===4?sync(b.slice(p+4,p+8)):new DataView(b.buffer).getUint32(p+4);
    if(!n||p+10+n>end)break;
    const key={TIT2:'title',TPE1:'artist',TALB:'album'}[id];
    if(key&&n<2048&&!b[p+8]&&!b[p+9]) {
      const data=b.slice(p+11,p+10+n),enc=b[p+10];
      try{tags[key]=new TextDecoder(enc===0?'windows-1252':enc===1?'utf-16':enc===2?'utf-16be':'utf-8').decode(data).replace(/\0/g,'').trim();}catch{}
    }
    p+=10+n;
  }
  return Object.fromEntries(Object.entries(tags).map(([key,value]) => [key,simplified(value)]));
}
