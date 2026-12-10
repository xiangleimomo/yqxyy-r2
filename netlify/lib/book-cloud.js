// Public PDF relay: R2 is the only catalogue authority. A tombstone takes
// precedence even over a bundled legacy source; never query account tables.
export const validPdf=value=>/^https:\/\/u\.pone\.rs\/[A-Za-z0-9]+\.pdf$/.test(value||'');
const origin='https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev';
export async function cloudSource(id,signal){
 const response=await fetch(origin+'/data/reading/v2/index.json',{cache:'no-store',signal});
 if(!response.ok)throw Error('R2 reading catalogue unavailable');
 const index=await response.json();
 if(index.schemaVersion!==2||!Array.isArray(index.data?.rows)||!Array.isArray(index.data?.shelf))throw Error('R2 reading catalogue invalid');
 if(index.data.shelf.some(x=>x.id===id&&x.deleted))return {hidden:true,source:null};
 const rows=index.data.rows.filter(x=>x.id===id);
 if(rows.length>1)throw Error('Duplicate book ID');
 return {hidden:false,invalid:rows.length===1&&!validPdf(rows[0]?.source_url),source:validPdf(rows[0]?.source_url)?rows[0].source_url:null};
}
