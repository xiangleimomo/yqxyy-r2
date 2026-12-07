"""Build pinned ECDICT CSV into immutable, browser-addressable shards."""
import csv,json,re,sys,pathlib
source=pathlib.Path(sys.argv[1]); out=pathlib.Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
def norm(s): return (s or "").lower().replace("’","'").replace("‘","'").strip()
def shard(s):
    h=2166136261
    for c in s: h=((h^ord(c))*16777619)&0xffffffff
    return h%512
def txt(s): return (s or "").replace("\\n","\n").strip()
def num(s):
    try: return int(s) if int(s)>0 else None
    except (ValueError,TypeError): return None
shards=[{} for _ in range(512)]
with source.open(encoding="utf-8-sig",newline="") as f:
    rows=csv.DictReader(f)
    if not {"word","translation","definition","phonetic","exchange"}.issubset(rows.fieldnames or []): raise SystemExit("Invalid ECDICT CSV")
    for r in rows:
        w=norm(r["word"])
        if not re.fullmatch(r"[a-z][a-z' -]{0,100}",w): continue
        e={"zh":txt(r.get("translation")),"en":txt(r.get("definition")),"phonetic":txt(r.get("phonetic")),"pos":txt(r.get("pos")),"bnc":num(r.get("bnc")),"frq":num(r.get("frq"))}
        for pair in (r.get("exchange") or "").split("/"):
            k,sep,v=pair.partition(":")
            if k=="0" and sep and v: e["lemma"]=norm(v)
        if e["zh"] or e["en"]: shards[shard(w)][w]={k:v for k,v in e.items() if v}
# Add inflected forms from Exchange without replacing exact dictionary entries.
with source.open(encoding="utf-8-sig",newline="") as f:
    for r in csv.DictReader(f):
        root=norm(r["word"])
        if not shards[shard(root)].get(root): continue
        for pair in (r.get("exchange") or "").split("/"):
            k,sep,v=pair.partition(":")
            if k not in {"p","d","i","3","r","t","s"} or not sep: continue
            for w in map(norm,v.split(",")):
                if not re.fullmatch(r"[a-z][a-z' -]{0,100}",w) or w==root: continue
                shards[shard(w)].setdefault(w,{"lemma":root})
for w in ["you","the","is","went","dictionary","improve","warning"]:
    if w not in shards[shard(w)]: raise SystemExit("Missing sample: "+w)
count=sum(map(len,shards))
if count<100000: raise SystemExit("Dictionary incomplete")
for i,entries in enumerate(shards):
    (out/f"{i:03}.json").write_text(json.dumps({"version":1,"entries":entries},ensure_ascii=False,separators=(",",":")),encoding="utf-8")
(out/"manifest.json").write_text(json.dumps({"version":1,"source":"skywind3000/ECDICT","commit":"39cfb9672c0906b63569e0453c2e6abfb9ab182a","entries":count,"shards":512,"license":"MIT"}),encoding="utf-8")
print("PASS",count,"entries",len(shards),"shards")
