"""Wrap our unmodified, unsigned iOS device build for personal signing."""
from pathlib import Path
import os
import plistlib
import sys
import tempfile
import zipfile


def package(build):
    root = Path(build)
    with zipfile.ZipFile(root / "YQXYY-unsigned-iphoneos.app.zip") as original:
        app = "YQXYY.app/"
        info = plistlib.loads(original.read(app + "Info.plist"))
        if (info.get("DTPlatformName") != "iphoneos"
                or info.get("CFBundleIdentifier") != "com.yqxyy.english"
                or info.get("CFBundleExecutable") != "YQXYY"):
            raise ValueError("Expected the YQXYY iOS device target")
        files = [name for name in original.namelist() if name.startswith(app)]
        if any(".." in name.split("/") or "_CodeSignature/" in name or name.endswith(".mobileprovision")
               for name in files):
            raise ValueError("Expected a clean, unsigned build")
        version = info["CFBundleShortVersionString"]
        if not all(part.isdigit() for part in version.split(".")):
            raise ValueError("Invalid version")
        dest = root / f"YQXYY-iOS-{version}-unsigned.ipa"
        with tempfile.TemporaryDirectory(dir=root) as folder:
            temp = Path(folder) / dest.name
            with zipfile.ZipFile(temp, "w", compression=zipfile.ZIP_DEFLATED) as ipa:
                for name in files:
                    entry = original.getinfo(name)
                    member = zipfile.ZipInfo("Payload/" + name, entry.date_time)
                    member.create_system = 3
                    member.external_attr = entry.external_attr
                    ipa.writestr(member, original.read(name), compress_type=zipfile.ZIP_DEFLATED)
            with zipfile.ZipFile(temp) as ipa:
                if not (ipa.getinfo("Payload/" + app + "YQXYY").external_attr >> 16) & 0o111:
                    raise ValueError("Missing executable bit")
                for name in files:
                    if ipa.read("Payload/" + name) != original.read(name):
                        raise ValueError(f"Bundle changed: {name}")
            os.replace(temp, dest)
        return dest


if __name__ == "__main__":
    print(package(sys.argv[1] if len(sys.argv) > 1 else "ios/build"))
