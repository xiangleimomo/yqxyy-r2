"""Create evidence for selected course words, never guess missing tags."""
import csv,json,pathlib,sys
from wordfreq import zipf_frequency
norm=lambda s:str(s or '').strip().lower().replace('’',"'").replace('‘',"'")
items=[json.loads(p.read_text()) for p in pathlib.Path('automation/video-study/outbox').glob('*.json')]
terms={norm(w['lemma']) for o in items if o.get('series_id')=='film-tmdb269149' for w in o['words']}
dictionary={}
with open(sys.argv[1],encoding='utf-8-sig',newline='') as f:
 for row in csv.DictReader(f):
  if norm(row['word']) in terms: dictionary[norm(row['word'])]=row
levels={}
with open(sys.argv[2],encoding='utf-8-sig',newline='') as f:
 for row in csv.DictReader(f):
  for term in map(norm,row['headword'].split('/')):
   if term in terms and row['CEFR'] in ('A1','A2','B1','B2'): levels.setdefault(term,[]).append({'level':row['CEFR'],'pos':row['pos']})
def num(s):
 try:return int(s) if int(s)>0 else None
 except (TypeError,ValueError):return None
result={}
for term in sorted(terms):
 row=dictionary.get(term,{})
 zipf=zipf_frequency(term,'en',wordlist='best')
 forms=[]
 for e in (row.get('exchange') or '').split('/'):
  k,_,v=e.partition(':')
  if k in ('p','d','i','3','r','t','s'):forms.extend(map(norm,v.split(',')))
 result[term]={'rank':num(row.get('frq')),'phonetic':(row.get('phonetic') or '').strip() or None,'zipf':zipf if zipf>0 else None,'frequency':'high' if zipf>=4 else 'medium' if zipf>=3 else 'low' if zipf>0 else 'unknown','exam_tags':sorted(set((row.get('tag') or '').split())&{'zk','gk','cet4','cet6','ky','ielts','toefl','gre'}),'cefr_options':levels.get(term,[]),'forms':sorted(set(forms)-{''}),'matched_ecdict':term in dictionary}
pathlib.Path(sys.argv[3]).write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
