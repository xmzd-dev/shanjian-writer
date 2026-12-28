"""Build one reproducible Typecho installation archive using only the release manifest."""
from pathlib import Path
import hashlib
import json
import re
import zipfile

ROOT = Path(__file__).resolve().parent
SLUG = "ShanjianWriter"
SRC = ROOT / SLUG
FILES = [
    "Assets.php",
    "Category.php",
    "LICENSES.txt",
    "Plugin.php",
    "bridge.js",
    "host.js",
    "reader.css",
    "reader.js",
    "writer.css",
    "writer.js"
]

def build():
    header = (SRC / "Plugin.php").read_text("utf-8")
    version = re.search(r"@version (\d+\.\d+\.\d+)\b", header)[1]
    if f"const VERSION = '{version}'" not in header:
        raise ValueError("Version mismatch in Plugin.php")
    package = json.loads((ROOT / "package.json").read_text("utf-8"))
    lock = json.loads((ROOT / "package-lock.json").read_text("utf-8"))
    if {package["version"], lock["version"], lock["packages"][""]["version"]} != {version}:
        raise ValueError("Check package.json and package-lock.json")
    assets = (SRC / "Assets.php").read_text("utf-8")
    for name in FILES:
        if name.endswith((".css", ".js")):
            digest = hashlib.sha256((SRC / name).read_bytes()).hexdigest()[:16]
            if f"'{name}' => '{version}-{digest}'" not in assets:
                raise ValueError("Run npm run build before packaging")
    dest = ROOT / "dist"
    dest.mkdir(exist_ok=True)
    archive = dest / f"{SLUG}-v{version}.zip"
    sources = {name: SRC / name for name in FILES}
    sources["LICENSE"] = ROOT / "LICENSE"

    with zipfile.ZipFile(archive.with_suffix(".tmp"), "w") as output:
        for rel, file in sorted(sources.items()):
            if file.is_symlink() or ROOT not in file.resolve().parents:
                raise ValueError(f"Unexpected path: {rel}")
            info = zipfile.ZipInfo(f"{SLUG}/{rel}", (2020, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            output.writestr(info, file.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    archive.with_suffix(".tmp").replace(archive)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    archive.with_suffix(".zip.sha256").write_bytes(f"{digest}  {archive.name}\n".encode())
    print(archive.name, digest)

if __name__ == "__main__":
    build()
