import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
const prefix='automation/littlefox-daily/';
const manifest=/^A\tautomation\/littlefox-daily\/bilingual-supplements\/(C\d{7})\.json$/;
export const legacyBatchRejection='Only distinct reviewed Three Kingdoms episode 1–8 subtitle requests may be batched';
export function validateBilingualRetry(request,report,changes){
 assert(request&&Object.keys(request).sort().join(',')==='originalCommit,schemaVersion'&&
  request.schemaVersion===1&&/^[a-f0-9]{40}$/.test(request.originalCommit),'Invalid bilingual batch retry');
 assert(report?.mode==='littlefox_bilingual_batch_v1'&&report.requestedPublish===true&&report.status==='failed'&&
  Array.isArray(report.items)&&report.items.length===0&&report.error===legacyBatchRejection,'Original batch did not fail at the legacy scope gate');
 const matches=changes.trim().split('\n').map(line=>line.match(manifest));
 assert(matches.length>=2&&matches.length<=8&&matches.every(Boolean),'Original commit must only add bilingual manifests');
 const ids=matches.map(x=>x[1]);
 assert.equal(new Set(ids).size,ids.length,'Duplicate retry C-ID');
 return ids;
}
export async function reviewedBilingualRetryIds({runId,path,http=fetch,env=process.env}){
 assert(/^\d{8,16}$/.test(runId)&&path===prefix+'bilingual-batch-retries/'+runId+'.json','Invalid bilingual batch retry path');
 const request=JSON.parse(await readFile(path,'utf8'));
 assert(request&&/^[a-f0-9]{40}$/.test(request.originalCommit),'Invalid original commit');
 const repo=env.GITHUB_REPOSITORY;
 assert(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo??''),'Missing GitHub repository');
 const r=await http('https://api.github.com/repos/'+repo+'/actions/runs/'+runId,{
  headers:{Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(12000)
 });
 assert(r.ok,'Cannot verify original GitHub Actions run');
 const run=await r.json();
 assert(run.head_sha===request.originalCommit&&run.head_branch==='main'&&run.event==='push'&&run.conclusion==='failure'&&
  run.path==='.github/workflows/littlefox-outbox-publish.yml'&&String(run.id)===runId,'GitHub run does not match the original batch');
 const git=(args)=>execFileSync('git',args,{encoding:'utf8'});
 git(['merge-base','--is-ancestor',request.originalCommit,'HEAD']);
 const changes=git(['diff','--name-status','--no-renames',request.originalCommit+'^',request.originalCommit]);
 const report=JSON.parse(await readFile(prefix+'publish-reports/'+runId+'.json','utf8'));
 const ids=validateBilingualRetry(request,report,changes);
 for(const id of ids){
  const file=prefix+'bilingual-supplements/'+id+'.json';
  assert.equal(await readFile(file,'utf8'),git(['show',request.originalCommit+':'+file]),'Original manifest changed: '+id);
 }
 return ids;
}
