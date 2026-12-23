"""Pin the SS45730 public JRC2018 stacks. The raw fluorescence files remain
local and are decoded one at a time for shape comparison."""
from npf_areas import folder, save
from pathlib import Path
import os, sys, requests, urllib.parse as url, xml.etree.ElementTree as et
import hashlib, json, h5py, time

work = Path(os.getenv("CYBER_SS45730", "/tmp/cyber-ss45730"))
work.mkdir(parents=True, exist_ok=True)
images = "https://janelia-flylight-imagery.s3.amazonaws.com/"
skeleton = "https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-unisex-template/skeletons-swc/"
tags = ["SEZ 2021", "Split-GAL4 Omnibus Broad", "Split-GAL4 Omnibus Rescreen"]


def get(uri, retries=4):
    for i in range(retries):
        try:
            r = requests.get(uri, timeout=32)
            r.raise_for_status()
            return r.content
        except (requests.RequestException, TimeoutError):
            if i + 1 == retries:
                raise
            time.sleep(1 + i)


def obtain(k, size):
    p = work / Path(k).name
    if not p.exists():
        content = get(images + url.quote(k))
        assert len(content) == size
        p.write_bytes(content)
    assert p.stat().st_size == size
    return p


def listing():
    for tag in tags:
        q = et.fromstring(
            get(
                images
                + "?"
                + url.urlencode(
                    {"list-type": "2", "prefix": tag + "/SS45730/", "max-keys": 1000}
                )
            )
        )
        assert q.findtext("{*}IsTruncated") == "false"
        for r in q.findall("{*}Contents"):
            k = r.findtext("{*}Key")
            if "brain-Split_GAL4-JRC2018_Unisex_20x_HR-aligned_stack.h5j" in k:
                yield k, int(r.findtext("{*}Size"))


def build():
    rows = []
    keys = (
        [
            (x["key"], x["bytes"])
            for x in json.loads((folder / "stacks.json").read_text())
        ]
        if "--check" in sys.argv
        else sorted(listing())
    )
    assert len(keys) == 19 == len(set(Path(k).name for k, z in keys))
    for k, size in keys:
        p = obtain(k, size)
        with p.open("rb") as f:
            sha = hashlib.file_digest(f, "sha256").hexdigest()
        with h5py.File(p, "r") as h:
            assert h.attrs["alignment_space"] == b"JRC2018_Unisex_20x_HR"
            code = h.attrs["channel_spec"].decode()
            sample = str(h.attrs["sample_id"])
            channels = [n for n, x in enumerate(code) if x == "s"]
            assert channels
        parts = p.name.split("-")
        rows.append(
            dict(
                key=k,
                bytes=size,
                sha256=sha,
                sample=sample,
                slide=parts[1],
                sex=parts[2],
                power=parts[3],
                channels=channels,
            )
        )
        print(parts[1:4], code, sample, size, flush=True)
    assert len(set(s["slide"] for s in rows)) == 15
    save("stacks.json", rows)


if __name__ == "__main__":
    build()
