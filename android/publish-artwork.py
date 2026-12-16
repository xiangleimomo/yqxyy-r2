#!/usr/bin/env python3
"""Publish optimized public artwork to isolated R2 namespace, verify before pruning APK."""
import argparse, hashlib, json, os, subprocess, tempfile, time
from urllib.request import Request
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
    failures = []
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
                def verified():
                    try:
                        url = PUBLIC + "/" + quote(key, safe="/") + "?verify=" + digest(data)[:16] + "-" + str(time.time_ns())
                        request = Request(url, headers={"User-Agent":"Mozilla/5.0","Cache-Control":"no-cache","Accept-Encoding":"identity"})
                        with urlopen(request, timeout=15) as response:
                            got = response.read(len(data)+1)
                            if digest(got) == digest(data):
                                return True
                            print("Public hash mismatch:", rel, "bytes", len(got), "expected", len(data))
                    except Exception as error:
                        print("Public verification:", rel, type(error).__name__, str(error)[:180])
                    return False
                try:
                    ok = verified()
                    if not ok:
                        subprocess.run(["aws","s3","cp",str(tmp),"s3://"+bucket+"/"+key,
                                        "--endpoint-url",endpoint,"--content-type","image/webp",
                                        "--cache-control","public,max-age=86400","--only-show-errors"],
                                       env=env,check=True)
                        # Confirm the signed object independently of the public CDN.
                        readback = Path(temp) / "readback.webp"
                        subprocess.run(["aws","s3","cp","s3://"+bucket+"/"+key,str(readback),
                                        "--endpoint-url",endpoint,"--only-show-errors"],env=env,check=True)
                        if digest(readback.read_bytes()) != digest(data):
                            raise RuntimeError("Signed R2 readback mismatch")
                        for delay in (0, 1, 2, 4):
                            if delay:
                                time.sleep(delay)
                            if verified():
                                ok = True
                                break
                    if not ok:
                        raise RuntimeError("Public R2 readback mismatch")
                except Exception as error:
                    failures.append({"path":rel,"error":str(error)[:250]})
                    print("KEEP LOCAL:",rel,str(error)[:250])
                    continue
                records.append({"path":rel,"key":key,"source_sha256":digest(file.read_bytes()),
                                "sha256":digest(data),"original_bytes":file.stat().st_size,"remote_bytes":len(data)})
                print(rel, file.stat().st_size, "->", len(data))
    args.manifest.parent.mkdir(parents=True,exist_ok=True)
    args.manifest.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding="utf-8")
    args.manifest.with_name("artwork-failures.json").write_text(json.dumps(failures,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Verified",len(records),"R2 assets; source bytes",sum(x["original_bytes"] for x in records),"retained locally",len(failures))

if __name__ == "__main__":
    main()
