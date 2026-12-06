import {AwsClient} from 'aws4fetch';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const root='film-english-stage',old='data/movie-kung-fu-panda-1/',base='data/film-english/';
for(const key of ['R2_ENDPOINT','R2_BUCKET','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY'])assert(process.env[key],'Missing '+key);
const client=new AwsClient({accessKeyId:process.env.R2_ACCESS_KEY_ID,secretAccessKey:process.env.R2_SECRET_ACCESS_KEY,service:'s3',region:'auto'});
const url=k=>process.env.R2_ENDPOINT.replace(/\/$/,'')+'/'+encodeURIComponent(process.env.R2_BUCKET)+'/'+k.split('/').map(encodeURIComponent).join('/');
async function get(k,optional=false){const r=await client.fetch(url(k),{signal:AbortSignal.timeout(25000)});if(optional&&r.status===404)return null;assert(r.ok,k+' HTTP '+r.status);return Buffer.from(await r.arrayBuffer())}
const json=async k=>JSON.parse((await get(k)).toString('utf8')),js=o=>JSON.stringify(o,null,2)+'\n',hash=b=>createHash('sha256').update(b).digest('hex');
async function stage(k,v){assert(k.startsWith(base+'kung-fu-panda-1'));const p=path.join(root,k);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,v)}
const plain=t=>String(t||'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/&#39;|&apos;/g,"'").trim();
const clean=t=>plain(t).replace(/\[[^\]]*\]/g,'').replace(/\s+/g,' ').replace(/^[-–]\s*/,'').trim();
const norm=t=>clean(t).toLowerCase().replace(/[’]/g,"'").replace(/\s+/g,' ');
const tokens=t=>norm(t).replace(/[^a-z0-9' -]/g,' ').replace(/\s+/g,' ').trim();
function sec(x){return x.replace(',','.').split(':').reduce((a,b)=>a*60+Number(b),0)}
function parse(text){return String(text).replace(/^\uFEFF/,'').replace(/\r/g,'').split(/\n\s*\n/).flatMap(block=>{const a=block.split('\n'),i=a.findIndex(l=>l.includes('-->'));if(i<0)return [];const m=a[i].match(/((?:\d{1,3}:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d{1,3}:)?\d{2}:\d{2}[.,]\d{3})/);if(!m)return [];const start=sec(m[1]),end=sec(m[2]),text=a.slice(i+1).join('\n').trim();return Number.isFinite(start)&&end>start&&text?[{start,end,text}]:[]}).sort((a,b)=>a.start-b.start)}
function stamp(t){const m=Math.max(0,Math.round(t*1000));return [Math.floor(m/3600000),Math.floor(m/60000)%60,Math.floor(m/1000)%60].map(x=>String(x).padStart(2,'0')).join(':')+'.'+String(m%1000).padStart(3,'0')}
const asVtt=cues=>'WEBVTT\n\n'+cues.map(c=>stamp(c.start)+' --> '+stamp(c.end)+'\n'+c.text+'\n').join('\n');
function track(v){const k=String(v||'').replace(/^\//,'');assert(k.startsWith(old+'subtitles/')&&/\.vtt$/.test(k)&&!k.includes('..'),'Invalid source subtitle path');return k}
const phrases=[
['in search of','in search of','寻找；寻求'],['inner peace','inner peace','内心的平静'],['wake up','wake up','醒来；叫醒'],['no longer','no longer','不再'],['at least','at least','至少'],['all the way','all the way','一路上；大老远'],['run away','(?:run|running|ran) away','逃跑；离开'],['think about','(?:think|thinking|thought) about','考虑；想起'],['come on','come on','来吧；快点；得了吧（依语境）'],['look at','look(?:s|ed|ing)? at','看；注意'],['look for','look(?:s|ed|ing)? for','寻找'],['give up','(?:give|gave|giving) up','放弃'],['find out','(?:find|found|finding) out','弄清楚；发现'],['get out','get out','出去；离开'],['get up','get up','起床；站起来'],['go back','(?:go|went|going) back','回去；返回'],['go on','(?:go|went|going) on','继续；发生'],['hold on','hold on','等一下；抓紧'],['hang on','hang on','等一下；坚持住'],['take care of','(?:take|taking|took) care of','照顾；处理'],['afraid of','afraid of','害怕'],['proud of','proud of','为……感到骄傲'],['have to','(?:have|has|had) to','必须；不得不'],['want to','(?:want|wants|wanted) to','想要做……'],['need to','(?:need|needs|needed) to','需要做……'],['try to','(?:try|trying|tried) to','尝试；努力做……'],['make sure','make sure','确保；确认'],['of course','of course','当然'],['right now','right now','现在；立刻'],['not yet','not yet','还没有'],['what about','what about','……怎么样'],['how about','how about','……怎么样'],['thank you','thank you','谢谢你'],['excuse me','excuse me','打扰一下；请原谅'],['well done','well done','做得好（也可能反讽）'],['wait a minute','wait a minute','等一下'],['a lot of','a lot of','许多'],['one of','one of','……之一'],['kind of','kind of','一种；有点（依语境）'],['even if','even if','即使'],['as long as','as long as','只要'],['instead of','instead of','而不是'],['because of','because of','因为；由于'],['come back','(?:come|came|coming) back','回来'],['take a look','take a look','看一看'],['go away','go away','走开；离开'],['good morning','good morning','早上好'],['going to','going to','打算；将要，或正在前往（依语境）'],['let me','let me','让我……'],['let us / let’s',"let us|let's",'让我们……'],['too much','too much','太多'],['so much','so much','如此多；非常'],['for you','for you','为你；给你'],['about to','about to','即将'],['look out','look out','当心'],['I mean','I mean','我的意思是'],['I know','I know','我知道']
].map(([title,p,meaning])=>[title,new RegExp('\\b(?:'+p+')\\b','i'),meaning]);
const grammar=[
['现在完成时',/\b(?:I|you|we|they) have (?:been|done|come|seen|heard|made|got|found|lost|told|had|learned|trained|finished|forgotten|taken|given|won|left|tried)\b|\b(?:he|she|it) has (?:been|done|come|seen|heard|made|found|lost|told|had|learned|finished|taken|given|won|left)\b/i,'have/has + 过去分词，强调过去动作与当前结果或状态的联系。'],
['情态动词',/\b(?:I|you|he|she|we|they|it) (?:can|can't|could|couldn't|may|might|must|should|shouldn't|would|wouldn't) [a-z]+\b/i,'情态动词后通常用动词原形，表达能力、可能、建议、义务等。'],
['情态动词疑问句',/\b(?:can|could|would|will|should|may) (?:I|you|he|she|we|they|it) [a-z]+\b/i,'情态动词放在主语前，可询问能力、许可或提出请求。'],
['助动词疑问句',/\b(?:do|does|did) (?:I|you|he|she|we|they|it) [a-z]+\b/i,'do/does/did 放在主语前，主要动词用原形。'],
['特殊疑问句',/\b(?:what|where|when|why|how|who) (?:are|is|was|were|do|does|did|can|could|will|would|have|has|am)\b|\b(?:what|where|who|how|why)'s\b/i,'疑问词表示所问的信息类型，通常接助动词或 be 动词。'],
['动词不定式',/\b(?:want|wants|wanted|need|needs|needed|hope|hoped|try|trying|tried|decide|decided|learn|learning|learned|plan|planned) to [a-z]+\b/i,'动词后接 to + 动词原形，表示愿望、计划或需要进行的动作。'],
['祈使句',/(?:^|[.!?]\s+)(?:please\s+)?(?:let's|let us|listen|look|wait|stop|come|go|get|take|give|watch|remember|keep|hold|cut|be|don't)\b/i,'祈使句常省略主语 you，以动词原形开头；let’s 用于共同建议。'],
['比较级',/\b(?:more|less|better|worse|faster|stronger|greater|harder|bigger|smaller|longer|shorter|older|younger|easier)\b.{0,70}\bthan\b/i,'比较级 + than 用来比较两个对象或程度。'],
['最高级',/\bthe (?:most|least|best|worst|fastest|strongest|greatest|hardest|biggest|smallest|scariest)\b/i,'the + 最高级表达在一个范围内的极值。'],
['if 条件从句',/\bif (?:I|you|he|she|we|they|it)\b/i,'if 可以引导条件从句，说明主句成立的条件。'],
['because 原因从句',/\bbecause (?:I|you|he|she|we|they|it|there|the|this|that)\b/i,'because 引导原因从句，解释事情发生的理由。'],
['there be 存在句',/\bthere (?:is|are|was|were|has been|have been)\b|\bthere's\b/i,'there be 表示存在某人或某物。'],
['进行时',/\b(?:am|is|are|was|were|I'm|you're|he's|she's|we're|they're) (?:[a-z]{3,}ing)\b/i,'be + 动词-ing 常表示正在进行的动作。'],
['一般过去时',/\b(?:I|you|he|she|we|they|it) (?:went|came|saw|heard|said|told|thought|knew|had|made|took|gave|found|lost|was|were|wanted|needed|tried|worked|learned)\b/i,'动词过去式描述过去的动作或状态。'],
['物主限定词或物主代词',/\b(?:my|your|his|her|our|their) [a-z]+\b|\b(?:mine|yours|ours|theirs)\b/i,'my、your 等修饰名词；mine、yours 等可以独立代替所属名词。'],
['否定表达',/\b(?:don't|doesn't|didn't|isn't|aren't|wasn't|weren't|can't|couldn't|won't|wouldn't|shouldn't|mustn't|not)\b/i,'not 或助动词否定缩写可以表达否定，注意后面的动词形式。'],
['系动词 be',/\b(?:I am|I'm|you are|you're|he is|he's|she is|she's|it is|it's|we are|we're|they are|they're) (?:a|an|the|not|very|really|ready|sorry|right|wrong|good|here|there)\b/i,'be 动词连接主语和表语，说明身份、特征或状态。']
];
function select(cues,rules,kind,max){const used=new Set(),out=[];for(const [title,re,note] of rules){const i=cues.findIndex((c,j)=>!used.has(j)&&clean(c.text).length>3&&re.test(norm(c.text)));if(i<0)continue;used.add(i);const c=cues[i];out.push({...kind==='phrases'?{phrase:title,meaningZh:note}:{title,explanationZh:note},example:clean(c.text),exampleZh:c.zh||'',cueIndex:i,source:'Matched original R2 subtitle'});if(out.length===max)break}return out}
const eps=await json(old+'episodes.json'),series=await json(old+'series.json'),voc=await json(old+'vocabulary.json'),quizzes=await json(old+'quiz.json');
assert(Array.isArray(eps)&&eps.length===13&&series.seriesId==='movie-kung-fu-panda-1','Unexpected course');
const report={course:'kung-fu-panda-1',lessons:[],method:'Existing R2 subtitles, vocabulary and quiz; rule-based learning notes; no media or original objects altered'},catalog=[];
for(const ep of eps){
 const n=Number(ep.episodeId),id=String(n).padStart(2,'0'),slug='kung-fu-panda-1-'+id,folder=base+slug+'/',configKey=base+slug+'.json';
 assert(n===catalog.length+1,'Episode sequence');const start=Number(ep.video?.clipStart),end=Number(ep.video?.clipEnd);assert(Number.isFinite(start)&&end>start,'Bad clip bounds');
 const enKey=track(ep.subtitleTracks?.english||ep.video?.subtitleUrl),biKey=track(ep.subtitleTracks?.englishChinese);
 const [enBytes,biBytes]=await Promise.all([get(enKey),get(biKey)]);
 const en=parse(enBytes.toString('utf8')),bi=parse(biBytes.toString('utf8'));assert(en.length>0&&en.length===bi.length,'Track count mismatch '+id);
 const zh=[];
 en.forEach((c,i)=>{const b=bi[i];assert(Math.abs(c.start-b.start)<.002&&Math.abs(c.end-b.end)<.002,'Track timing mismatch '+id);const english=plain(c.text),both=plain(b.text);assert(both.startsWith(english),'Bilingual prefix mismatch '+id+' cue '+i);const translation=both.slice(english.length).trim();if(/[\u3400-\u9fff]/.test(translation))zh.push({start:c.start,end:c.end,text:translation});c.zh=translation});
 assert(zh.length>0,'Missing Chinese dialogue '+id);const cues=en.filter(c=>c.end>start&&c.start<end);assert(cues.length>0,'No playable cues '+id);
 const vocabulary=(voc[n]||[]).map(w=>{const target=String(w.word||'').trim(),match=c=>(' '+tokens(c.text)+' ').includes(' '+tokens(target)+' ');assert(target,'Missing vocabulary');let i=cues.findIndex(c=>Math.abs(c.start-Number(w.evidence?.localStart))<.12&&match(c));if(i<0)i=cues.findIndex(match);if(i<0){return {word:target,partOfSpeech:w.partOfSpeech==='word'?'':w.partOfSpeech||'',meaningZh:w.meaningZh||'',definition:w.definitionEn||'',example:w.example||'',exampleZh:w.exampleZh||'',source:'Existing R2 vocabulary; original example retained, no locator'}}return {word:target,partOfSpeech:w.partOfSpeech==='word'?'':w.partOfSpeech||'',meaningZh:w.meaningZh||'',definition:w.definitionEn||'',example:clean(cues[i].text),exampleZh:cues[i].zh||w.exampleZh||'',cueIndex:i,source:'Existing R2 vocabulary; matched subtitle'}});
 assert(vocabulary.length===5,'Unexpected vocabulary count '+id);
 const questions=(quizzes[n]?.questions||[]).map(q=>{const options=q.options.map(o=>typeof o==='string'?o:o.text);const answerIndex=q.options.findIndex(o=>typeof o==='object'&&(o.key===q.answer||o.id===q.answer));assert(options.length===4&&answerIndex>=0,'Invalid quiz '+id);return {question:q.question,options,answerIndex,explanation:q.explanation||'',source:'Existing reviewed quiz'}});
 assert(questions.length===5,'Unexpected quiz count '+id);
 const ph=select(cues,phrases,'phrases',5),gr=select(cues,grammar,'grammar',4);assert(ph.length>=2&&gr.length>=2,'Too few learning points '+id);
 const source=String(ep.video?.hlsUrl||'');assert(source.startsWith('/data/movie-kung-fu-panda-1/hls/')||source.startsWith('data/movie-kung-fu-panda-1/hls/'),'Unexpected video path '+id);
 const config={schemaVersion:2,courseId:slug,level:series.level,lessonId:n,title:ep.titleZh||ep.title,movieTitle:'Kung Fu Panda (2008) · 功夫熊猫',descriptionZh:'第 '+n+' / '+eps.length+' 课 · '+(ep.titleZh||ep.title),hlsUrl:source.startsWith('/')?source:'/'+source,isHls:true,subtitleUrl:'/'+enKey,chineseSubtitleUrl:'/'+folder+'zh.vtt',subtitleTimeBase:'source',clipStart:start,clipEnd:end,englishOffset:0,chineseOffset:0,materialsUrl:'/'+folder+'materials.json',pdfUrl:'/'+folder+'handout.pdf',coverUrl:series.coverImage,courseIndexUrl:'/'+base+'kung-fu-panda-1-index.json',source:{seriesId:series.seriesId,episodeId:n,englishSha256:hash(enBytes),bilingualSha256:hash(biBytes)}};
 const materials={schemaVersion:2,vocabulary,phrases:ph,grammar:gr,quiz:{questions},source:{englishSubtitle:config.subtitleUrl,originalBilingualSubtitle:'/'+biKey,method:'Subtitle-attested rule-based notes; existing vocabulary and quiz retained; human review pending'}};
 await stage(folder+'zh.vtt',asVtt(zh));await stage(folder+'materials.json',js(materials));await stage(configKey,js(config));
 catalog.push({lessonId:n,title:config.title,duration:end-start,lessonUrl:'/'+configKey,materialsUrl:config.materialsUrl,pdfUrl:config.pdfUrl});
 report.lessons.push({lessonId:n,englishCues:en.length,playableCues:cues.length,chineseCues:zh.length,vocabulary:vocabulary.length,vocabularyLocated:vocabulary.filter(w=>Number.isInteger(w.cueIndex)).length,phrases:ph.length,grammar:gr.length,quiz:questions.length});
}
await stage(base+'kung-fu-panda-1-index.json',js({schemaVersion:2,courseId:'kung-fu-panda-1',title:'功夫熊猫1 · 英语精读',titleEn:'Kung Fu Panda',coverUrl:series.coverImage,level:series.level,lessons:catalog}));
await fs.writeFile(path.join(root,'report.json'),js(report));console.log(JSON.stringify(report,null,2));
