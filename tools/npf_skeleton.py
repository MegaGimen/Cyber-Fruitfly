"""Cache only the occupied skeleton bins and path lengths per cell.
No intermediate SWC fields are committed. Exact target bytes are hashed.
"""
import os, hashlib, csv, sys, json, io, requests, threading, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from npf_imaging import skeleton, work
from npf_areas import root, folder, save

disk = work / "cable"
disk.mkdir(exist_ok=True)
conn = threading.local()


def catalogue(wide=False):
    ref = json.loads((folder / "network.json").read_text())
    sources = {q["body"] for q in json.loads((folder / "ventral.json").read_text())}
    sources |= {q["body"] for q in ref["both"]}
    chosen = set(ref["streams"]) | {
        "AN_FLA_GNG_2",
        "GNG323",
        "GNG324",
        "GNG525",
        "GNG304",
    }
    t = {}
    for item in csv.DictReader(open(root / "native_fly/graph/nodes.csv")):
        k = int(item["bodyId"])
        name = item["type"]
        base = k in sources or name in chosen
        broad = item["superclass"] == "cb_intrinsic" and name.startswith(
            ("GNG", "FLA", "PRW", "SMP")
        )
        if base or (wide and (broad or name == "ANXXX254")):
            t[k] = {
                "body": k,
                "type": name or "?",
                "className": item["superclass"],
                "anchor": base,
            }
    return t


def raw(k):
    old = os.getenv("CYBER_MORPH")
    if (
        old
        and (p := __import__("pathlib").Path(old) / "sk" / (str(k) + ".swc")).is_file()
    ):
        return p.read_bytes()
    if not hasattr(conn, "http"):
        conn.http = requests.Session()
    for j in range(4):
        try:
            r = conn.http.get(skeleton + str(k) + ".swc", timeout=28)
            if r.status_code == 404:
                return None
            r.raise_for_status()
            return r.content
        except requests.RequestException:
            if j == 3:
                raise
            time.sleep(2**j)


def prepare(k):
    p = disk / f"{k}.npz"
    if p.is_file():
        with np.load(p) as q:
            return dict(sha=str(q["sha"]), bins=int(q["n"]))
    buf = raw(k)
    if buf is None:
        return dict(sha=None, bins=0)
    src = hashlib.sha256(buf).hexdigest()
    a = np.loadtxt(io.BytesIO(buf), ndmin=2)
    if a.size == 0:
        return dict(sha=src, bins=0)
    parent = a[:, 6].astype(int)
    valid = parent > 0
    assert np.array_equal(a[:, 0], np.arange(1, len(a) + 1))
    h = a[valid, 2:5]
    t = a[parent[valid] - 1, 2:5]
    bins = np.floor(0.5 * (h + t) / [4 * 0.5189161, 4 * 0.5189161, 2]).astype(int)
    ok = np.all((bins > 2) & (bins < [300, 139, 84]), axis=1)
    b, r = np.unique(bins[ok], axis=0, return_inverse=True)
    w = np.bincount(r.ravel(), weights=np.linalg.norm((t - h)[ok], axis=1))
    if w.sum() <= 0:
        return dict(sha=src, bins=0)
    v = (w / w.sum()).astype(np.float32)
    tmp = disk / f"{k}.{os.getpid()}.npz"
    np.savez_compressed(tmp, loc=b.astype("<u2"), w=v, sha=src, n=len(v))
    tmp.replace(p)
    return dict(sha=src, bins=len(v))


def keys(wide=False):
    return "all_cable.json" if wide else "anchor_cable.json"


def main():
    wide = "--wide" in sys.argv
    z = catalogue(wide)
    print("total", len(z), flush=True)
    with ThreadPoolExecutor(max_workers=2) as pool:
        for j, (k, entry) in enumerate(zip(z, pool.map(prepare, z))):
            z[k].update(entry)
            if j % 100 == 0:
                print(j, k, entry["bins"], flush=True)
    print(
        "total binned",
        sum(v["bins"] for v in z.values()),
        "missing",
        sum(not v["bins"] for v in z.values()),
        flush=True,
    )
    save(keys(wide), list(z.values()))


if __name__ == "__main__":
    main()
