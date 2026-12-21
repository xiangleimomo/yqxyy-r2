#!/usr/bin/env python3
"""Shrink artwork left in the APK snapshot without changing any asset URL."""
import io
import sys
from pathlib import Path

from PIL import Image, ImageOps

SITE = Path(sys.argv[1])
PNG = ".png"
MIN_BYTES = 48 * 1024

def optimize(file, max_side, colors):
    source = file.read_bytes()
    if len(source) <= MIN_BYTES:
        return 0
    with Image.open(io.BytesIO(source)) as original:
        if getattr(original, "is_animated", False):
            return 0
        image = ImageOps.exif_transpose(original)
        image.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        if file.suffix.lower() == PNG:
            alpha = "A" in image.getbands() or "transparency" in image.info
            palette = image.convert("RGBA" if alpha else "RGB").quantize(
                colors=colors, method=Image.Quantize.FASTOCTREE if alpha else Image.Quantize.MEDIANCUT,
                dither=Image.Dither.NONE,
            )
            palette.save(out, "PNG", optimize=True)
        elif file.suffix.lower() == ".webp":
            image.save(out, "WEBP", quality=76, method=6)
        else:
            image.convert("RGB").save(out, "JPEG", quality=80, optimize=True, progressive=True)
        with Image.open(io.BytesIO(out.getvalue())) as check:
            check.verify()
        if out.tell() < len(source):
            file.write_bytes(out.getvalue())
            return len(source) - out.tell()
    return 0

saved = count = 0
for folder, limit, colors in [
    ("assets/covers", 400, 112),
    ("shiguang/assets/reference", 512, 112),
    ("assets/icons", 192, 128),
]:
    for file in sorted((SITE / folder).rglob("*")):
        if file.is_file() and file.suffix.lower() in {PNG, ".jpg", ".jpeg", ".webp"}:
            difference = optimize(file, limit, colors)
            if difference:
                count += 1
                saved += difference
print(f"APK artwork: {count} images optimized; {saved:,} bytes saved")
