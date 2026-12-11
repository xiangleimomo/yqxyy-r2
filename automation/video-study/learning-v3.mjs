// Additive teaching annotations. Legacy sections still serve legacy players
// and their quiz references; V3 is a separate, complete searchable view.
const CEFR=new Set(['A1','A2','B1','B2','C1','C2']);
const SCHOOL=new Set(['小学','初中','高中','拓展']);
const FIELDS={
 words:['lemma','cefr','ipa','pos','meaning_zh'],
 phrases_usage:['expression','school_level','explanation_zh'],
 grammar:['point_name','school_level','explanation_zh']
};
const SHARED=['cue_ids','surface','example_en','example_zh'];
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const string=x=>typeof x==='string'&&x.trim()===x&&x.length>0;
const normalized=s=>s.normalize('NFKC').replace(/[‘’]/gu,"'").replace(/\s+/gu,' ').trim().toLowerCase();
const wordTokens=s=>normalized(s).match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu)||[];
function hasSurface(example,surface,kind){
 const a=normalized(example),b=normalized(surface);
 if(kind==='grammar')return a.includes(b);
 const words=wordTokens(a),terms=wordTokens(b);
 return terms.length>0&&words.some((_,i)=>terms.every((term,j)=>term===words[i+j]));
}
export function buildLearningV3(input,subtitles){
 if(!record(input)||Object.keys(input).some(k=>!Object.hasOwn(FIELDS,k)&&k!=='version')||(input.version!==undefined&&input.version!==3))throw Error('Invalid learning_v3 object');
 const map=new Map(subtitles.map((cue,i)=>[cue.id,{cue,i}]));
 const output={version:3};
 for(const [kind,keys] of Object.entries(FIELDS)){
  if(!Array.isArray(input[kind]))throw Error('learning_v3 requires '+kind+' array');
  const seen=new Set(),seenKeys=new Set([...keys,...SHARED]);
  output[kind]=input[kind].map(item=>{
   if(!record(item)||Object.keys(item).some(k=>!seenKeys.has(k))||!string(item.surface))throw Error('Invalid learning_v3 '+kind+' item');
   if(kind==='words'){
    if(!string(item.lemma)||!string(item.pos)||!string(item.meaning_zh)||!string(item.ipa)||!CEFR.has(item.cefr))throw Error('V3 word requires lemma, CEFR, IPA, part of speech and Chinese meaning');
   }else if(!SCHOOL.has(item.school_level)||!string(item.explanation_zh)||!string(item[kind==='grammar'?'point_name':'expression']))throw Error('V3 phrase/grammar requires school level and Chinese explanation');
   if(!Array.isArray(item.cue_ids)||!item.cue_ids.length)throw Error('V3 teaching item is missing its source anchor');
   const anchored=item.cue_ids.map(id=>map.get(id));
   if(anchored.some((x,i)=>!x||(i>0&&x.i!==anchored[i-1].i+1)))throw Error('V3 source anchors must exist and be contiguous in order');
   const example_en=anchored.map(x=>x.cue.en).join('\n'),example_zh=anchored.map(x=>x.cue.zh||'').join('\n');
   if(!example_zh.trim()||!hasSurface(example_en,item.surface,kind))throw Error('V3 teaching item is not supported by bilingual source text');
   if((item.example_en!==undefined&&item.example_en!==example_en)||(item.example_zh!==undefined&&item.example_zh!==example_zh))throw Error('V3 example differs from source subtitle');
   const identity=kind==='words'?[item.lemma,item.pos].map(normalized).join('\u0000'):normalized(item[kind==='grammar'?'point_name':'expression']);
   if(seen.has(identity))throw Error('Duplicate V3 '+kind+' teaching item');
   seen.add(identity);
   // Specify property order so equivalent reviewer input has one revision.
   return {...Object.fromEntries(keys.filter(k=>item[k]!==undefined).map(k=>[k,item[k]])),cue_ids:item.cue_ids,surface:item.surface,example_en,example_zh};
  });
 }
 if(!output.words.length&&!output.phrases_usage.length&&!output.grammar.length)throw Error('V3 learning annotation cannot be empty');
 return output;
}
