"""Download three public release tables sequentially, verifying each object."""
from pathlib import Path
import json, os, hashlib, base64, sys, time
import urllib.request

here = Path(__file__).resolve().parent
repo = here.parent
folder = Path(os.environ.get("CYBER_BANC", repo.parent / "banc/888"))
base = "https://storage.googleapis.com/lee-lab_brain-and-nerve-cord-fly-connectome/compiled_data/banc_888/"
files = [
    ("banc_888_meta.feather", "1794372660597213", 57550730, "YjyrACb8v8r2J/2q+en7HQ=="),
    (
        "banc_888_neurotransmitter_prediction_v2.csv",
        "1794429167943554",
        21037063,
        "TYHz8nVLKD12hiRkvA+npA==",
    ),
    (
        "banc_888_edgelist_simple_v3.feather",
        "1786578377086929",
        359161658,
        "CFQrB3HbdBjtR0vmDcmIbA==",
    ),
]


def verify(p, size, digest):
    if not p.is_file() or p.stat().st_size != size:
        return False
    with p.open("rb") as f:
        h = hashlib.file_digest(f, "md5")
    return base64.b64encode(h.digest()).decode() == digest


def obtain(spec):
    f, gen, size, digest = spec
    path = folder / f
    if not verify(path, size, digest):
        tmp = path.with_suffix(path.suffix + ".partial")
        for attempt in range(6):
            try:
                offset = tmp.stat().st_size if tmp.exists() else 0
                uri = base + f + ("?generation=" + gen if attempt < 3 else "")
                if offset >= size:
                    offset = 0
                request = urllib.request.Request(
                    uri, headers={"Range": "bytes=" + str(offset) + "-"}
                )
                with urllib.request.urlopen(request, timeout=60) as r:
                    if r.status == 200:
                        offset = 0
                    elif not r.headers.get("Content-Range", "").startswith(
                        "bytes " + str(offset) + "-"
                    ):
                        raise ValueError("invalid range")
                    with tmp.open("ab" if offset else "wb") as out:
                        while b := r.read(256 * 1024):
                            out.write(b)
                if not verify(tmp, size, digest):
                    raise ValueError("length or provider checksum mismatch")
                tmp.replace(path)
                break
            except Exception as e:
                print("retry", f, attempt, str(e)[:138], flush=True)
                if attempt == 5:
                    raise
                time.sleep(2)
    print(f, path.stat().st_size, "OK", flush=True)


if __name__ == "__main__":
    folder.mkdir(parents=True, exist_ok=True)
    for f in files:
        obtain(f)
