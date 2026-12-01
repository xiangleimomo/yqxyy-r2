import concurrent.futures, hashlib, io, json, pathlib, urllib.request, urllib.parse
from PIL import Image
root=pathlib.Path('android-tv/app/src/main/assets')
cfg=json.loads((root/'tv-config.json').read_text())
legacy=json.loads((root/'tv-legacy.json').read_text())
dest=root/'legacy-posters';dest.mkdir(exist_ok=True)
urls=set()
def add(raw, legacy_url=False):
    if not isinstance(raw,str) or not raw.strip():return
    raw=raw.strip()
    if legacy_url:
        if raw.startswith(('data/','/data/')):raw=urllib.parse.urljoin(cfg['r2DataOrigin'],raw.lstrip('/'))
        else:raw=urllib.parse.urljoin(cfg['webUrl'],raw)
        p=urllib.parse.urlsplit(raw)
        if p.hostname=='yqxyy-r2.netlify.app':
            raw=urllib.parse.urljoin(cfg['r2DataOrigin'] if p.path.startswith('/data/') else cfg['webUrl'],p.path.lstrip('/'))+('?' +p.query if p.query else '')
    if raw.startswith('//'):raw='https:'+raw
    if raw.startswith('/') and not legacy_url:raw='https://image.tmdb.org/t/p/w342'+raw
    if raw.startswith('https://'):urls.add(raw)
for item in legacy.get('series-list.json',[]):
    if isinstance(item,dict):add(item.get('cover'),True)
for raw in legacy.get('movie-posters.json',{}).values():
    add(raw.get('url') if isinstance(raw,dict) else raw,True)
headers={'apikey':cfg['key'],'Accept':'application/json'}
if cfg['key'].startswith('eyJ'):headers['Authorization']='Bearer '+cfg['key']
for offset in range(0,16000,400):
    try:
        url=cfg['url']+'/rest/v1/movie_library?select=poster_url&published=eq.true&order=id.asc&limit=400&offset='+str(offset)
        with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=15) as r:batch=json.load(r)
        for row in batch:add(row.get('poster_url'))
        if len(batch)<400:break
    except Exception as e:
        print('Poster catalogue read failed:',type(e).__name__);break
def download(url):
    try:
        fetch=url
        p=urllib.parse.urlsplit(url)
        if p.hostname=='image.tmdb.org':
            import re
            fetch=re.sub(r'/t/p/[^/]+/','/t/p/w342/',url)
        with urllib.request.urlopen(urllib.request.Request(fetch,headers={'User-Agent':'YQXYY-TV/1.0','Accept':'image/*'}),timeout=10) as r:
            if not r.geturl().startswith('https://'):return False
            data=r.read(4*1024*1024+1)
        if len(data)>4*1024*1024:return False
        with Image.open(io.BytesIO(data)) as im:
            im.thumbnail((320,440))
            im.convert('RGB').save(dest/(hashlib.sha256(url.encode()).hexdigest()+'.jpg'),quality=75,optimize=True)
        return True
    except Exception:return False
with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
    ok=sum(ex.map(download,sorted(urls)))
print('Offline poster thumbnails:',ok,'/',len(urls))
if not ok:raise SystemExit('No poster thumbnails downloaded; refusing empty cover bundle')
