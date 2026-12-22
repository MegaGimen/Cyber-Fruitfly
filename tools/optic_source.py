"""Sources for an anatomical projection from identified MaleCNS optic columns.
Download only the spreadsheets, two FAFB/uCT objects, a reference plot and
selected public MaleCNS annotation bundles. No fitted behaviour is read.
"""
from pathlib import Path
import csv, hashlib, json, os, sys
import numpy as np

root = Path(__file__).resolve().parents[1]
output = root / "results/unified/optic"
cache = Path(os.getenv("CYBER_OPTIC", "/tmp/fruitfly-optic"))
cache.mkdir(exist_ok=True, parents=True)
os.environ.setdefault("CYBER_ANTENNA", str(cache / "positions"))
repo = "https://raw.githubusercontent.com/reiserlab/"
visual = repo + "visualpathways/aca1efe8ba7de38ab74cc76fd881be45c6a58bb5/"
optics = repo + "eyemap_T4/99d2a43123db636cedb55af9ff31a59657e7d17e/data/"
supp = "https://ars.els-cdn.com/content/image/1-s2.0-S0092867426009414-mmc"
files = {
    "Buchner.xlsx": (
        "https://static-content.springer.com/esm/art%3A10.1007%2Fs00359-026-01855-9/MediaObjects/359_2026_1855_MOESM1_ESM.xlsx",
        "c34285f8b1d6c4247fb1072f7a93e441c7a8300df0fd80ec051c76c1ad9dcf1b",
    ),
    "2.xlsx": (
        supp + "2.xlsx",
        "18866e63f142a780bbab7af3166cc647f660ba04b310d07662401a2becaaa875",
    ),
    "3.xlsx": (
        supp + "3.xlsx",
        "883e300c91452c41fbfc35bb20e931bb08ea90a1ab48704a6aa2c4b55da3e6c1",
    ),
    "ME_columnar-cells_location.xlsx": (
        visual + "params/ME_columnar-cells_location.xlsx",
        "cabb48a8ab040a63c5d379e01bd4a9189b27b816add372d0a472187323e294be",
    ),
    "ME_L_columnar-cells_location.xlsx": (
        visual + "params/ME_L_columnar-cells_location.xlsx",
        "877b4cc33c504540406e55c33f3d7a7ed6b3542469db64184cbcecd68df3abc4",
    ),
    "eyemap.RData": (
        optics + "eyemap.RData",
        "c3f63c69afdc3f381cdafabb1d376b8e25ec5a71bce67550ae42fcdd79cf618e",
    ),
    "med_ixy.RData": (
        optics + "med_ixy.RData",
        "4c2430e8e2b8e488d2d26643e141b1622d46b464ea3f43b016d0cb0b27bd5ff7",
    ),
    "LC10a_R.html": (
        visual + "gallery_vpn/pages/LC10a_R.html",
        "ce4d8fde3391332c400da17742141e365113b18e610dc3d59d0ed9124b2d3b22",
    ),
}


def source(name):
    from malecns_sites import fetch

    url, digest = files[name]
    path = cache / name
    data = fetch(path, url)
    assert hashlib.sha256(data).hexdigest() == digest, name
    return path


def sheet(name, title=None):
    import openpyxl

    wb = openpyxl.load_workbook(source(name), read_only=True, data_only=True)
    try:
        return list((wb[title] if title else wb.active).values)
    finally:
        wb.close()


def write(path, data, compact=False):
    dest = output / path
    raw = (
        data
        if isinstance(data, str)
        else json.dumps(
            data,
            indent=None if compact else 2,
            separators=(",", ":") if compact else None,
            ensure_ascii=False,
            allow_nan=False,
        )
        + "\n"
    )
    if "--check" in sys.argv:
        assert dest.read_bytes() == raw.encode(), f"changed {dest}"
    else:
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(raw)
    print("verified" if "--check" in sys.argv else "wrote", path, len(raw), flush=True)


def read(name):
    return json.loads((output / name).read_text())


graph = root / "native_fly/graph"


def arrays():
    return tuple(
        np.load(graph / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
    )


class Cells:
    def __init__(self):
        import pyarrow.feather as ft

        self.ptr, self.post, self.counts = arrays()
        self.sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", "<f4")
        cols = [
            "bodyId",
            "status",
            "type",
            "instance",
            "assignedOlHex1",
            "assignedOlHex2",
        ]
        q = ft.read_table(
            root / "doomfly/connectome_data/malecns_v1/annotations.feather",
            columns=cols,
            use_threads=False,
        )
        q = q.filter(
            q["status"].combine_chunks().to_numpy(zero_copy_only=False) == "Traced"
        )
        self.ids = q["bodyId"].to_numpy().astype(np.int64)
        self.types = q["type"].to_pylist()
        self.names = q["instance"].to_pylist()
        self.xy = np.column_stack([q[k].to_numpy() for k in cols[-2:]]).astype(float)
        self.n = len(self.ids)
        assert len(self.sign) == self.n == len(self.ptr) - 1 == 165122
        assert len(self.post) == len(self.counts) == self.ptr[-1] == 25563197
        with (graph / "nodes.csv").open() as src:
            for i, r in enumerate(csv.DictReader(src)):
                assert int(r["bodyId"]) == self.ids[i] and r["type"] == (
                    self.types[i] or ""
                )
        assert i + 1 == self.n
        self.index = {j: i for i, j in enumerate(self.ids)}
        assert (
            len(self.index) == self.n
            and np.isfinite(self.xy).all(axis=1).sum() == 23720
        )

    def out(self, i):
        h = slice(self.ptr[i], self.ptr[i + 1])
        return self.post[h], self.counts[h]
