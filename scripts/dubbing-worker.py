"""GitHub-hosted resumable worker. Private state/checkpoints in R2; media stays on Pone."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import tempfile
import time
import urllib.request
from datetime import datetime, timezone
import dubbing_core as core

MAX_BYTES = 1024**3
MAX_DURATION = 1800

def now():
    return datetime.now(timezone.utc).isoformat()

def safe_url(url):
    if not re.fullmatch(r'https://u\.pone\.rs/[A-Za-z0-9]+\.mp4',url,re.I):
        raise ValueError('仅接受 Pone 的 HTTPS MP4 直链')
    return url

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise ValueError('Pone 视频发生重定向，请使用最终 MP4 直链')

def download(url,path):
    request=urllib.request.Request(safe_url(url),headers={'User-Agent':'StoryFox-Dubbing/1.0'})
    h=hashlib.sha256()
    with urllib.request.build_opener(NoRedirect).open(request,timeout=90) as response, path.open('wb') as out:
        if int(response.headers.get('Content-Length','0')) > MAX_BYTES:
            raise ValueError('视频超过 Pone 的 1 GiB 上限')
        size=0
        for block in iter(lambda:response.read(1024*1024),b''):
            size+=len(block)
            if size>MAX_BYTES:
                raise ValueError('视频超过 1 GiB 上限')
            out.write(block)
            h.update(block)
    with path.open('rb') as f:
        if b'ftyp' not in f.read(64):
            raise ValueError('视频链接没有返回 MP4 文件')
    return {'sha256':h.hexdigest(),'bytes':size}

class Store:
    def __init__(self):
        import boto3
        self.bucket=os.environ['R2_BUCKET']
        self.client=boto3.client('s3',endpoint_url=os.environ['R2_ENDPOINT'],
            aws_access_key_id=os.environ['DUBBING_R2_ACCESS_KEY_ID'],
            aws_secret_access_key=os.environ['DUBBING_R2_SECRET_ACCESS_KEY'],region_name='auto')
    def get(self,key):
        try:
            r=self.client.get_object(Bucket=self.bucket,Key=key)
            return json.loads(r['Body'].read()),r['ETag']
        except self.client.exceptions.NoSuchKey:
            return None,None
    def delete(self,key):
        self.client.delete_object(Bucket=self.bucket,Key=key)
    def queued(self):
        result=[]
        pages=self.client.get_paginator('list_objects_v2').paginate(Bucket=self.bucket,Prefix='_dubbing/queue/')
        for page in pages:
            for item in page.get('Contents',[]):
                match=re.fullmatch(r'_dubbing/queue/([a-f0-9]{32})\.json',item['Key'])
                if not match:
                    continue
                marker,_=self.get(item['Key'])
                job,_=self.get(f"_dubbing/jobs/{match[1]}.json")
                if marker and job and job.get('state')=='queued' and job.get('attempt')==marker.get('attempt'):
                    result.append(marker)
        return sorted(result,key=lambda r:r.get('created',''))
    def put(self,key,value,etag=None):
        conditional={'IfMatch':etag} if etag else {'IfNoneMatch':'*'}
        r=self.client.put_object(Bucket=self.bucket,Key=key,Body=json.dumps(value,ensure_ascii=False).encode(),ContentType='application/json',**conditional)
        return r['ETag']

def pair_check(original,muted):
    a,b=core.inspect_video(original),core.inspect_video(muted)
    if not a['audio']:
        raise ValueError('原声视频没有音轨')
    if max(a['duration'],b['duration'])>MAX_DURATION:
        raise ValueError('首版每份材料最长 30 分钟，请先按片段拆分')
    scores=[]
    for fraction in (.1,.5,.9):
        at=min(a['duration'],b['duration'])*fraction
        fa,fb=core.frame(original,at),core.frame(muted,at)
        if fa and fb:
            scores.append(round(sum(abs(x-y) for x,y in zip(fa,fb))/len(fa),2))
    delta=round(b['duration']-a['duration'],3)
    warnings=[]
    if abs(delta)>.15:
        warnings.append(f'视频时长相差 {delta:+.3f} 秒，必须人工核对开头、结尾和剪辑点')
    if len(scores)<3 or max(scores,default=255)>18:
        warnings.append('画面抽样差异较大或抽样失败，请人工确认是否同一剪辑版本')
    return {'original':a,'muted':b,'delta':delta,'frame_mae':scores,'warnings':warnings,
            'note':'抽样检查不能证明逐帧同步；有剪辑差异时需逐句校对'}

def process(job_id,attempt,store):
    key=f'_dubbing/jobs/{job_id}.json'
    job,etag=store.get(key)
    if not job or job.get('attempt')!=attempt or job['state']!='queued':
        print('任务已处理、过期或被其他执行接管。')
        return
    def save(**changes):
        nonlocal etag
        job.update(changes,updated=now())
        etag=store.put(key,job,etag)
    # CAS prevents an old or duplicate invocation from taking the task.
    save(state='running',progress=1,message='下载 Pone 视频并检查同步')
    store.delete(f'_dubbing/queue/{job_id}.json')
    try:
        with tempfile.TemporaryDirectory(prefix='storyfox-dubbing-') as tmp:
            root=Path(tmp)
            original,muted=root/'original.mp4',root/'muted.mp4'
            hashes={'original':download(job['original'],original),'muted':download(job['muted'],muted)}
            # Recheck sources even on retry: hosting content must not silently change.
            if job.get('sources') and job['sources']!=hashes:
                raise ValueError('视频内容已变化，不能复用旧识别，请创建新材料')
            check=pair_check(original,muted)
            save(check=check,sources=hashes)
            if check['warnings'] and not job.get('sync_ack'):
                save(state='needs_review',message='同步检查有提示，请预览后确认继续')
                return
            core.load_key()
            duration=check['original']['duration']
            count=math.ceil(duration/300)
            words,cues=[],[]
            for i in range(count):
                start=max(0,i*300-1)
                end=min(duration,(i+1)*300+1)
                save(progress=round(5+90*i/count),message=f'正在识别第 {i+1}/{count} 段')
                cachekey=f'_dubbing/chunks/{job_id}/{i:05}.json'
                result,_=store.get(cachekey)
                if result is None:
                    wav=root/'speech.wav'
                    r=core.run_ff(['-y','-ss',start,'-i',original,'-t',end-start,'-map','0:a:0','-vn','-ac','1','-ar','16000','-c:a','pcm_s16le',wav])
                    if r.returncode:
                        raise ValueError('原声音频提取失败')
                    result=core.recognize(wav,job.get('prompt',''),lambda n,d:save(message=f'第 {i+1}/{count} 段重试 {n}/3，等待 {d:.0f} 秒'))
                    store.put(cachekey,result)
                    wav.unlink(missing_ok=True)
                adjusted=[]
                for word in result.get('words',[]):
                    a,b=max(0,float(word['start'])+start),min(duration,float(word['end'])+start)
                    if i*300 <= (a+b)/2 < min(duration,(i+1)*300) and b>a:
                        adjusted.append({'start':a,'end':b,'word':str(word['word'])})
                words.extend(adjusted)
                if adjusted:
                    cues.extend(core.split_words(adjusted))
                else:
                    for s in result['segments']:
                        a,b=max(0,float(s['start'])+start),min(duration,float(s['end'])+start)
                        if i*300 <= (a+b)/2 < min(duration,(i+1)*300) and b>a and s['text'].strip():
                            cues.append({'start':a,'end':b,'text':s['text'].strip()})
            cues.sort(key=lambda c:c['start'])
            for i in range(len(cues)-1):
                cues[i]['end']=min(cues[i]['end'],cues[i+1]['start'])
            target=check['muted']['duration']
            clipped=sum(1 for c in cues if c['end']>target)
            cues=[dict(c,end=min(c['end'],target)) for c in cues if c['start']<target and c['end']>c['start']]
            cues=core.validate_cues(cues,target)
            save(state='ready',progress=100,cues=cues,words=words,revision=job.get('revision',0)+1,
                 message=f'识别完成，共 {len(cues)} 句，请校对后发布'+(f'；{clipped} 句超出消音时长，已截短或移除，请重点核对结尾' if clipped else ''))
    except Exception as exc:
        # Never record HTTP request headers, authorization, or raw upstream bodies.
        msg=str(exc) if isinstance(exc,ValueError) else f'云端处理失败（{type(exc).__name__}），可重试；已完成分段保留'
        try:
            save(state='failed',message=msg)
        except Exception:
            print('任务记录已更新，本次执行停止。')
        raise RuntimeError(msg) from None

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--job-id')
    p.add_argument('--attempt')
    p.add_argument('--drain',action='store_true')
    p.add_argument('--probe',action='store_true')
    args=p.parse_args()
    store=Store()
    if args.probe:
        print('pending='+('true' if store.queued() else 'false'))
        return
    if args.drain:
        for row in store.queued()[:3]:
            try:
                process(row['id'],row['attempt'],store)
            except Exception:
                print('One material failed; checkpoint preserved. Continuing next material.')
        return
    if not all(re.fullmatch(r'[a-f0-9]{32}',v or '') for v in (args.job_id,args.attempt)):
        raise ValueError('任务参数无效')
    process(args.job_id,args.attempt,store)

if __name__=='__main__':
    main()
