"""Build a Cloudflare Pages direct-upload archive from the static site."""
import re
import sys
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
TARGET = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "dist" / "FeynMap-Cloudflare-Pages.zip"


def build():
    if TARGET.suffix.lower() != ".zip" or STATIC in TARGET.parents:
        raise ValueError("Use a ZIP path outside static/")
    files = sorted(p for p in STATIC.rglob("*") if p.is_file())
    if not 1 <= len(files) <= 1000:
        raise ValueError("Too many files for dashboard upload")
    for p in files:
        if p.is_symlink() or STATIC not in p.resolve().parents:
            raise ValueError(p)
        if p.stat().st_size > 25 * 1024 * 1024:
            raise ValueError("File is too large: " + str(p))
        if p.suffix.lower() in {".zip", ".py", ".pt", ".onnx", ".pem", ".log", ".key", ".bat"} or any(
            part.startswith(".") for part in p.relative_to(STATIC).parts
        ):
            raise ValueError("Unexpected file: " + str(p))
    index = (STATIC / "index.html").read_text(encoding="utf-8")
    for name in re.findall(r'(?:src|href)="\./([^"?]+)', index):
        if not (STATIC / name).is_file():
            raise ValueError("Missing asset: " + name)
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    draft = TARGET.with_suffix(".zip.tmp")
    with ZipFile(draft, "w", compression=ZIP_DEFLATED, compresslevel=8) as archive:
        for p in files:
            archive.write(p, p.relative_to(STATIC).as_posix())
    with ZipFile(draft) as archive:
        if archive.testzip() or "index.html" not in archive.namelist():
            raise ValueError("Package integrity check failed")
    draft.replace(TARGET)
    print(f"{TARGET} / {len(files)} files / {TARGET.stat().st_size:,} bytes / largest {max(f.stat().st_size for f in files):,} bytes")


if __name__ == "__main__":
    build()
