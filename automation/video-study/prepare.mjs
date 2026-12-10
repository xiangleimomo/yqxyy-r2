import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import C from '../../assets/video-study/v1-core.js';
import {boundedText,isPone,isTask,isCourse,sha,validateManifest,validateTrack} from '../../supabase/functions/video-study-source/protocol.mjs';

const REQUEST_DIR='automation/video-study/prepare-requests';
const OUT_DIR='/tmp/video-study-prepared';
const REPORT='/tmp/video-study-prepare-report.json';

function validateRequest(r){
  if(r?.schemaVersion!==1||r.kind!=='video_study_prepare_request'||r.authorized!==true)throw Error('Invalid or unauthorized prepare request');
  if(!isTask(r.task_id)||!isCourse(r.course_id)||!isPone(r.source_url)||!/^[a-f0-9]{64}$/.test(r.source_sha256||''))throw Error('Invalid task ID, course ID, Pone URL or source SHA256');
  if(typeof r.title_zh!=='string'||!r.title_zh.trim()||r.title_zh.length>180)throw Error('Invalid course title');
  if(!Number.isInteger(r.en_count)||r.en_count<1||r.en_count>20000||!Number.isInteger(r.zh_count)||r.zh_count<0||r.zh_count>20000)throw Error('Invalid subtitle counts');
  return r;
}

async function getText(url,http,limit=16*1024*1024){
  const response=await http(url,{redirect:'error',headers:{accept:'application/json,text/plain,*/*'},signal:AbortSignal.timeout(25000)});
  return boundedText(response,limit);
}

function time(ms){
  const n=Math.max(0,Math.round(ms));
  const h=Math.floor(n/3600000),m=Math.floor(n%3600000/60000),s=Math.floor(n%60000/1000),v=n%1000;
  return [h,m,s].map(x=>String(x).padStart(2,'0')).join(':')+'.'+String(v).padStart(3,'0');
}

function transcript(aligned){
  return aligned.map(c=>{
    const en=String(c.en).replace(/\r?\n/g,'\n   ');
    const zh=c.zh?String(c.zh).replace(/\r?\n/g,'\n   '):'[待补译 / 未对齐]';
    return '['+c.id+'] '+time(c.start_ms)+' --> '+time(c.end_ms)+'\nEN: '+en+'\nZH: '+zh;
  }).join('\n\n')+'\n';
}

export async function prepareTask(request,http=fetch){
  validateRequest(request);
  const rawManifest=await getText(request.source_url,http,512*1024);
  if(sha(rawManifest)!==request.source_sha256)throw Error('Source manifest SHA256 mismatch');
  let manifest;
  try{manifest=validateManifest(JSON.parse(rawManifest));}catch(e){throw Error('Source manifest validation failed: '+String(e.message||e));}
  if(manifest.task_id!==request.task_id)throw Error('Task ID differs from source manifest');
  if(manifest.meta.course_id!==request.course_id||manifest.meta.title_zh!==request.title_zh)throw Error('Course metadata differs from source manifest');
  const enRef=manifest.tracks.en,zhRef=manifest.tracks.zh;
  if(enRef.count!==request.en_count||(zhRef?.count||0)!==request.zh_count)throw Error('Subtitle counts differ from task registration');
  const [rawEn,rawZh]=await Promise.all([
    getText(enRef.url,http),
    zhRef?getText(zhRef.url,http):Promise.resolve(null)
  ]);
  const en=validateTrack(rawEn,enRef,'en');
  const zh=zhRef?validateTrack(rawZh,zhRef,'zh'):[];
  const aligned=C.projectSubtitles(en,zh);
  const matched=aligned.filter(c=>Boolean(c.zh)).length;
  if(zh.length&&matched===0)throw Error('Chinese subtitles were downloaded but no English cues could be aligned');
  const prepared={
    schemaVersion:1,
    kind:'video_study_prepared',
    task:{task_id:request.task_id,course_id:request.course_id,title_zh:request.title_zh},
    source:{source_url:request.source_url,source_sha256:request.source_sha256,authorized:manifest.authorized},
    meta:manifest.meta,
    counts:{en:en.length,zh:zh.length,aligned:matched,unmatchedEnglish:en.length-matched},
    alignmentRatio:zh.length?Number((matched/en.length).toFixed(4)):null,
    tracks:{en:{language:'en',cues:en},zh:zh.length?{language:'zh',cues:zh}:null},
    aligned_subtitles:aligned
  };
  const files={
    'source.json':rawManifest,
    'en.json':rawEn,
    ...(rawZh!==null?{'zh.json':rawZh}:{}),
    'prepared.json':JSON.stringify(prepared,null,2)+'\n',
    'aligned.json':JSON.stringify(aligned,null,2)+'\n',
    'aligned.txt':transcript(aligned),
    'README.md':[
      '# 视频精读原始素材包',
      '',
      '- 课程：'+request.title_zh,
      '- 课程编号：'+request.course_id,
      '- 任务编号：'+request.task_id,
      '- 视频来源：'+manifest.meta.video.type+' / '+(manifest.meta.video.movie_resource_id||manifest.meta.video.url),
      '- 英文字幕：'+en.length+' 条',
      '- 中文字幕：'+zh.length+' 条',
      '- 中文预览覆盖：'+matched+'/'+en.length+'（仅预览分配率，不代表语义对齐）',
      '',
      '## 文件说明',
      '- source.json：Pone 原始素材清单。',
      '- en.json / zh.json：从 Pone 下载并通过 SHA256、数量、时间轴校验的原始字幕。',
      '- prepared.json：完整元数据、双语字幕和对齐结果。',
      '- aligned.json / aligned.txt：稳定英文 cue ID 及不重复分配的中文预览；原始双语轨道才是播放依据。',
      '',
      '## GPT 制课要求',
      '- 只以本素材包中的字幕和视频元数据为依据，不得补写未出现的剧情。',
      '- 保留英文 cue ID 和原始时间轴，阅读独立中英文原始轨道制作教学内容。中文预览可能为空或不完整，不代表原始字幕缺失。仅在没有原始中文轨道时才补译全部英文 cue；已有中文时不得覆盖原始轨道。',
      '- 按仓库 automation/video-study/README.md 的最新字段规范制作课程；正式测验固定10道彼此不同的独立题目，不把配对组数、替代题或错题重练计入10道。',
      '- 完整原始字幕只用于本次制作，不得提交到 Git 仓库；Git 只提交审核通过的教学课件 outbox。',
      '- 电影分集使用已核实的原电影资源ID及绝对时间轴；不得将局部字幕描述为完整影片内容。',
      ''
    ].join('\n')
  };
  return {prepared,files};
}

function requestPaths(){
  const manual=process.env.REQUEST_PATH?.trim();
  if(manual)return [manual];
  try{
    return execFileSync('git',['diff','--name-only','--diff-filter=AM','HEAD^','HEAD','--',REQUEST_DIR],{encoding:'utf8'})
      .split(/\r?\n/).map(x=>x.trim()).filter(x=>x.endsWith('.json'));
  }catch{return [];}
}

async function main(){
  const report={status:'started',items:[],errors:[]};
  try{
    const paths=requestPaths();
    if(!paths.length)throw Error('No prepare request found. Set REQUEST_PATH for a manual retry.');
    await fs.rm(OUT_DIR,{recursive:true,force:true});
    for(const requestPath of paths){
      if(!requestPath.startsWith(REQUEST_DIR+'/')||!requestPath.endsWith('.json'))throw Error('Request path is outside the allowed directory');
      const request=JSON.parse(await fs.readFile(requestPath,'utf8'));
      validateRequest(request);
      if(path.basename(requestPath)!==request.task_id+'.json')throw Error('Request filename must match task_id');
      const result=await prepareTask(request);
      const dir=path.join(OUT_DIR,request.task_id);
      await fs.mkdir(dir,{recursive:true});
      for(const [name,body] of Object.entries(result.files))await fs.writeFile(path.join(dir,name),body,'utf8');
      report.items.push({task_id:request.task_id,course_id:request.course_id,title_zh:request.title_zh,status:'prepared',files:Object.keys(result.files),counts:result.prepared.counts,alignmentRatio:result.prepared.alignmentRatio});
    }
    report.status='prepared';
  }catch(e){report.status='failed';report.errors.push(String(e?.message||e).slice(0,500));process.exitCode=1;}
  finally{
    await fs.mkdir('/tmp',{recursive:true});
    await fs.writeFile(REPORT,JSON.stringify(report,null,2)+'\n');
    if(process.env.GITHUB_STEP_SUMMARY){
      const lines=['# 视频精读原始素材采集','结果：'+report.status,''];
      for(const item of report.items)lines.push('- '+item.title_zh+'（'+item.task_id+'）：'+item.status+'；EN '+item.counts.en+' 条，ZH '+item.counts.zh+' 条，对齐 '+item.counts.aligned+' 条');
      for(const error of report.errors)lines.push('- 错误：'+error);
      await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
    }
    console.log(JSON.stringify(report,null,2));
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(fileURLToPath(import.meta.url)))await main();
