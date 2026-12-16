#!/usr/bin/env python3
"""Publish optimized public artwork to isolated R2 namespace, verify before pruning APK."""
import argparse, hashlib, json, os, subprocess, tempfile
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import quote
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = "https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev"
PREFIX = "data/app-assets/v1/"
EXT = {".png", ".jpg", ".jpeg", ".webp"}

def digest(data):
    return hashlib.sha256(data).hexdigest()

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--manifest", required=True, type=Path)
    args = p.parse_args()
    endpoint, bucket = os.environ["R2_ENDPOINT"], os.environ["R2_BUCKET"]
    env = dict(os.environ, AWS_ACCESS_KEY_ID=os.environ["R2_ACCESS_KEY_ID"],
               AWS_SECRET_ACCESS_KEY=os.environ["R2_SECRET_ACCESS_KEY"],
               AWS_DEFAULT_REGION="auto", AWS_PAGER="")
    records = []
    with tempfile.TemporaryDirectory() as temp:
        tmp = Path(temp) / "asset.webp"
        for directory, limit in [("assets/covers", (720, 1000)),
                                 ("shiguang/assets/reference", (1280, 1280))]:
            for file in sorted((ROOT / directory).rglob("*")):
                if not file.is_file() or file.suffix.lower() not in EXT:
                    continue
                rel = file.relative_to(ROOT).as_posix()
                with Image.open(file) as image:
                    if getattr(image, "is_animated", False):
                        continue
                    img = ImageOps.exif_transpose(image)
                    img.thumbnail(limit, Image.Resampling.LANCZOS)
                    if img.mode not in ("RGB","RGBA"):
                        img = img.convert("RGBA" if "transparency" in image.info else "RGB")
                    img.save(tmp, "WEBP", quality=82, method=6)
                data = tmp.read_bytes()
                key = PREFIX + rel + ".webp"
                url = PUBLIC + "/" + quote(key, safe="/") + "?verify=" + digest(data)[:16]
                def verified():
                    try:
                        with urlopen(url, timeout=25) as response:
                            return digest(response.read(len(data)+1)) == digest(data)
                    except Exception:
                        return False
                if not verified():
                    subprocess.run(["aws","s3","cp",str(tmp),"s3://"+bucket+"/"+key,
                                    "--endpoint-url",endpoint,"--content-type","image/webp",
                                    "--cache-control","public,max-age=86400","--only-show-errors"],
                                   env=env,check=True)
                if not verified():
                    raise RuntimeError("R2 public verification failed: "+rel)
                records.append({"path":rel,"key":key,"source_sha256":digest(file.read_bytes()),
                                "sha256":digest(data),"original_bytes":file.stat().st_size,"remote_bytes":len(data)})
                print(rel, file.stat().st_size, "->", len(data))
    if not records:
        raise RuntimeError("No verified artwork")
    args.manifest.parent.mkdir(parents=True,exist_ok=True)
    args.manifest.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Verified",len(records),"R2 assets; source bytes",sum(x["original_bytes"] for x in records))

if __name__ == "__main__":
    main()
