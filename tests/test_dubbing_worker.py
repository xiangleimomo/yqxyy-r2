import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import dubbing_core as core
spec=importlib.util.spec_from_file_location('worker',Path(__file__).resolve().parents[1]/'scripts/dubbing-worker.py')
w=importlib.util.module_from_spec(spec)
spec.loader.exec_module(w)

class Memory:
    def __init__(self):
        self.rows={}
        self.serial=0
    def delete(self,key):
        self.rows.pop(key,None)
    def get(self,key):
        r=self.rows.get(key)
        return (json.loads(json.dumps(r[0])),r[1]) if r else (None,None)
    def put(self,key,value,etag=None):
        if self.rows.get(key,(None,None))[1]!=etag:
            raise ValueError('CAS conflict')
        self.serial+=1
        self.rows[key]=(json.loads(json.dumps(value)),str(self.serial))
        return str(self.serial)

class WorkerTests(unittest.TestCase):
    def job(self,store):
        jid='a'*32
        job={'id':jid,'attempt':'b'*32,'title':'Fixture','state':'queued','revision':0,
             'original':'https://u.pone.rs/a.mp4','muted':'https://u.pone.rs/b.mp4'}
        store.put(f'_dubbing/jobs/{jid}.json',job)
        return jid
    def download(self,url,path):
        path.write_bytes(b'fixture')
        return {'sha256':url,'bytes':7}
    def test_resume_reuses_checkpoint_and_falls_back_per_chunk(self):
        store=Memory();jid=self.job(store)
        store.put(f'_dubbing/chunks/{jid}/00000.json',{'segments':[],'words':[{'start':1,'end':2,'word':'Cached.'}]})
        check={'original':{'duration':601,'audio':True},'muted':{'duration':601},'warnings':[]}
        results=[{'segments':[{'start':2,'end':3,'text':'Segment fallback.'}]}, {'segments':[],'words':[{'start':1,'end':1.8,'word':'Last.'}]}]
        def fake_ff(args):
            Path(args[-1]).write_bytes(b'wave')
            return type('Result',(),{'returncode':0})()
        with patch.object(w,'download',side_effect=self.download),patch.object(w,'pair_check',return_value=check),patch.object(core,'load_key',return_value='fake'),patch.object(core,'run_ff',side_effect=fake_ff),patch.object(core,'recognize',side_effect=results) as recognize:
            w.process(jid,'b'*32,store)
        job,_=store.get(f'_dubbing/jobs/{jid}.json')
        self.assertEqual(job['state'],'ready')
        self.assertEqual(recognize.call_count,2)
        self.assertEqual([c['start'] for c in job['cues']],[1,301,600])
        self.assertEqual(job['cues'][1]['text'],'Segment fallback.')
        self.assertFalse(any(k.startswith('data/') for k in store.rows))
    def test_mismatch_waits_for_human_without_groq_call(self):
        store=Memory();jid=self.job(store)
        check={'original':{'duration':10},'muted':{'duration':12},'warnings':['Different duration']}
        with patch.object(w,'download',side_effect=self.download),patch.object(w,'pair_check',return_value=check),patch.object(core,'recognize') as groq:
            w.process(jid,'b'*32,store)
        self.assertEqual(store.get(f'_dubbing/jobs/{jid}.json')[0]['state'],'needs_review')
        groq.assert_not_called()
    def test_duplicate_or_stale_attempt_does_nothing(self):
        store=Memory();jid=self.job(store)
        with patch.object(w,'download') as download:
            w.process(jid,'c'*32,store)
        download.assert_not_called()
    def test_invalid_pone_urls(self):
        for url in ['http://u.pone.rs/a.mp4','https://u.pone.rs@127.0.0.1/a.mp4','https://u.pone.rs/a.mp4?x=1']:
            with self.assertRaises(ValueError):w.safe_url(url)
    def test_queue_only_claims_matching_queued_attempts(self):
        store=w.Store.__new__(w.Store)
        store.bucket='test'
        ids=['a'*32,'b'*32,'c'*32]
        records={}
        for i,jid in enumerate(ids):
            records[f'_dubbing/queue/{jid}.json']={'id':jid,'attempt':'d'*32,'created':str(i)}
            records[f'_dubbing/jobs/{jid}.json']={'state':'queued' if i!=1 else 'ready','attempt':'e'*32 if i==2 else 'd'*32}
        class Paginator:
            def paginate(self,**kwargs):
                return [{'Contents':[{'Key':f'_dubbing/queue/{jid}.json'} for jid in ids]}]
        class Client:
            def get_paginator(self,name):return Paginator()
        store.client=Client()
        store.get=lambda key:(records.get(key),'etag')
        self.assertEqual([row['id'] for row in store.queued()],[ids[0]])
    def test_actual_ffmpeg_extract_and_sync(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);a=root/'a.mp4';b=root/'b.mp4'
            r=core.run_ff(['-y','-f','lavfi','-i','color=c=blue:s=160x90:r=10','-f','lavfi','-i','sine=frequency=440:sample_rate=16000','-t','2','-c:v','libx264','-c:a','aac',a])
            self.assertEqual(r.returncode,0)
            r=core.run_ff(['-y','-i',a,'-an','-c:v','copy',b]);self.assertEqual(r.returncode,0)
            check=w.pair_check(a,b)
            self.assertEqual(check['warnings'],[])
            self.assertEqual(check['frame_mae'],[0,0,0])
            self.assertTrue(check['original']['audio'])
            self.assertFalse(check['muted']['audio'])
            wav=root/'speech.wav'
            r=core.run_ff(['-y','-i',a,'-vn','-ac','1','-ar','16000',wav]);self.assertEqual(r.returncode,0)
            self.assertLess(wav.stat().st_size,100000)

if __name__=='__main__':unittest.main(verbosity=2)
