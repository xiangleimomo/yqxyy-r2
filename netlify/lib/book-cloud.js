// Public PDF relay: R2 is the only catalogue authority. A tombstone takes
// precedence even over a bundled legacy source; never query account tables.
export const validPdf=value=>/^https:\/\/u\.pone\.rs\/[A-Za-z0-9]+\.pdf$/.test(value||'');
import { getObject } from './r2.mjs';
// Public Auth project/anon credentials, also used by the website client.
export const project='https://aswyecjfjayvrlijmwzl.supabase.co';
export const publishableKey='sb_publishable_cvYDFPLXXh8GsjghlxT34w_g8js-pZ6';
export async function cloudSource(id,signal){
 const response=await getObject('data/reading/v2/index.json',{signal});
 if(!response.ok)throw Error('R2 reading catalogue unavailable');
 const index=await response.json();
 if(index.schemaVersion!==2||!Array.isArray(index.data?.rows)||!Array.isArray(index.data?.shelf))throw Error('R2 reading catalogue invalid');
 if(index.data.shelf.some(x=>x.id===id&&x.deleted))return {hidden:true,source:null};
 const rows=index.data.rows.filter(x=>x.id===id);
 if(rows.length>1)throw Error('Duplicate book ID');
 return {hidden:false,invalid:rows.length===1&&!validPdf(rows[0]?.source_url),source:validPdf(rows[0]?.source_url)?rows[0].source_url:null};
}
