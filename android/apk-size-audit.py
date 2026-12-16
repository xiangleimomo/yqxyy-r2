#!/usr/bin/env python3
"""Report APK ZIP compressed and uncompressed sizes; optionally compare two APKs."""
import argparse
from collections import defaultdict
from zipfile import ZipFile

def category(name):
    parts = name.split("/")
    if name.startswith("assets/site/"):
        return "/".join(parts[:3])
    if name.startswith("lib/"):
        return "/".join(parts[:2])
    if name.endswith(".dex"):
        return "DEX"
    if name.startswith("res/"):
        return "Android resources"
    if name.startswith("assets/"):
        return "Other assets"
    return "Other"

def read(path):
    totals = defaultdict(lambda: [0, 0])
    with ZipFile(path) as apk:
        files = [x for x in apk.infolist() if not x.is_dir()]
        for x in files:
            key = category(x.filename)
            totals[key][0] += x.compress_size
            totals[key][1] += x.file_size
    return totals, files

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("apk")
    p.add_argument("--baseline")
    p.add_argument("--top", type=int, default=20)
    args = p.parse_args()
    totals, files = read(args.apk)
    baseline = read(args.baseline)[0] if args.baseline else {}
    print("Category | compressed bytes | raw bytes | compressed delta vs baseline")
    for key in sorted(set(totals) | set(baseline), key=lambda k: totals.get(k, [0, 0])[0], reverse=True):
        c, raw = totals.get(key, [0, 0])
        delta = str(c - baseline.get(key, [0, 0])[0]) if args.baseline else "-"
        print(f"{key} | {c:,} | {raw:,} | {delta}")
    print("\nLargest compressed entries:")
    for x in sorted(files, key=lambda x: x.compress_size, reverse=True)[:args.top]:
        print(f"{x.compress_size:,} | {x.filename}")

if __name__ == "__main__":
    main()
