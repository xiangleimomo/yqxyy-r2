import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedOfficialQuiz,applyVideoSupplement,publishVideoSupplement,COURSE_POLICY,VIDEO_MODE} from './deferred-media.mjs';
import {checkQuiz,prepareUpdate} from './core.mjs';
const id='C0000002',seriesId='sample',episodeNumber=2;
const paragraphs=[{id:'p1',text:'A fictional test story.'}];
const out={contentId:id,seriesId,episodeNumber,level:3,coursePolicy:COURSE_POLICY,publicationAuthorized:true,quizStatus:'available',sourceVerification:{officialQuiz:true},quiz:{source:'official-quiz',sourceContentId:id,questions:Array.from({length:5},(_,i)=>({question:'Synthetic question '+i,options:['A','B','C'].map(key=>({key,text:'Choice '+key})),answer:'C',explanation:'这是测试用的具体答案说明。',evidence:{sourceContentId:id,paragraphIds:['p1'],quote:paragraphs[0].text}}))}};
const supplement={schemaVersion:1,mode:VIDEO_MODE,reviewStatus:'approved',publicationAuthorized:true,publicDistribution:true,contentId:id,seriesId,episodeNumber,hlsUrl:'https://media.example.org/authorized.m3u8'};
const old={episodeId:1,sourceContentId:'C0000001',video:{hlsUrl:'https://media.example.org/previous.m3u8'},modules:{watch:true,read:true}};
const args={seriesId,release:{title:'Synthetic test',date:'2026-12-14',seriesEpisodeNumber:episodeNumber},id,video:null,cues:[{start:0,end:1,text:'A line'}],paragraphs,course:{vocabulary:[],quiz:reviewedOfficialQuiz(out,paragraphs).quiz},episodes:[old],readings:{},vocabularies:{},quizzes:{},series:{},seriesList:[{seriesId,readyEpisodes:1}],quizStatus:'available'};
test('official Quiz preserves five three-choice questions and answers/order; legacy gate unchanged',()=>{
 const q=reviewedOfficialQuiz(out,paragraphs).quiz;
 assert.deepEqual(q.questions,out.quiz.questions);
 assert.match(checkQuiz(q,paragraphs,id).join(';'),/invalid options/);
});
test('source and authorization verified, invalid answers rejected',()=>{
 for(const o of [{...out,publicationAuthorized:false},{...out,sourceVerification:{}},{...out,quiz:{...out.quiz,sourceContentId:'C0000009'}},{...out,quiz:{...out.quiz,questions:[{...out.quiz.questions[0],answer:'D'}]}}])assert.throws(()=>reviewedOfficialQuiz(o,paragraphs));
});
test('missing Quiz may be pending; no Quiz invented for low levels',()=>{
 assert.deepEqual(reviewedOfficialQuiz({...out,quiz:null,quizStatus:'awaiting_official_quiz'},paragraphs),{quiz:null,quizStatus:'awaiting_official_quiz'});
 assert.deepEqual(reviewedOfficialQuiz({...out,level:1,quiz:null,quizStatus:'not_applicable'},paragraphs),{quiz:null,quizStatus:'not_applicable'});
 assert.throws(()=>reviewedOfficialQuiz({...out,quiz:null},paragraphs));
});
test('new episode has no video yet and other modules are available',()=>{
 const p=prepareUpdate(args),e=p.preview;
 assert.equal(e.status,'published');assert.equal(e.video.hlsUrl,null);assert.equal(e.sourceUrls.video,null);
 assert.equal(e.videoStatus,'awaiting_user_video');assert.equal(e.modules.watch,false);
 assert.equal(e.modules.read,true);assert.equal(e.modules.words,true);assert.equal(e.modules.quiz,true);
 assert.deepEqual(JSON.parse(p.files['data/sample/episodes.json'])[0],old);
 const q=JSON.parse(p.files['data/sample/quiz.json'])[2];
 assert.equal(q.source,'official-quiz');assert.equal(q.questions[0].options.length,3);
 assert.deepEqual(q.questions.map(x=>x.answer),['C','C','C','C','C']);
});
test('video supplement affects only video fields of matched episode and is idempotent',()=>{
 const e=prepareUpdate(args).preview,r=applyVideoSupplement([old,e],supplement,out),u=r.episodes[1];
 assert.equal(r.changed,true);assert.deepEqual(r.episodes[0],old);
 assert.equal(u.video.hlsUrl,supplement.hlsUrl);assert.equal(u.sourceUrls.video,supplement.hlsUrl);assert.equal(u.videoStatus,'available');assert.equal(u.modules.watch,true);
 assert.deepEqual({...u,video:e.video,videoStatus:e.videoStatus,sourceUrls:e.sourceUrls,modules:e.modules},e);
 assert.equal(applyVideoSupplement(r.episodes,supplement,out).changed,false);
 assert.throws(()=>applyVideoSupplement(r.episodes,{...supplement,hlsUrl:'https://media.example.org/new.m3u8'},out),/replaceExisting/);
});
test('wrong ID, missing target and nonpublic/unauthorized URLs rejected',()=>{
 const e=prepareUpdate(args).preview;
 assert.throws(()=>applyVideoSupplement([old],supplement,out),/one existing episode/);
 for(const s of [{...supplement,contentId:'C0000009'},{...supplement,publicationAuthorized:false},{...supplement,hlsUrl:'https://media.example.org/a.m3u8?token=secret'},{...supplement,hlsUrl:'http://media.example.org/a.m3u8'},{...supplement,hlsUrl:'https://localhost/a.m3u8'}])assert.throws(()=>applyVideoSupplement([old,e],s,out));
});
test('mock R2: dry-run writes nothing; publish backs up and changes only episode index',async()=>{
 const p=prepareUpdate(args),target='data/sample/episodes.json',raw=p.files[target],data=new Map(Object.entries(p.files)),writes=[];
 const store={get:async k=>data.get(k)??null,put:async(k,v)=>{writes.push(k);data.set(k,v)}};
 const a={store,target,originalRaw:raw,supplement,out,publish:false,allowPublish:true,now:new Date('2026-12-14T00:00:00Z')};
 assert.equal((await publishVideoSupplement(a)).status,'video_supplement_dry_run_passed');assert.equal(writes.length,0);
 const r=await publishVideoSupplement({...a,publish:true});
 assert.equal(r.status,'video_supplemented_verified');assert.deepEqual(writes,[r.backup,target]);assert.equal(data.get(r.backup),raw);
 for(const [k,v] of Object.entries(p.files))if(k!==target)assert.equal(data.get(k),v);
});
