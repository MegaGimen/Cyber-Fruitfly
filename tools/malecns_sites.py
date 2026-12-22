"""Read selected MaleCNS Neuroglancer annotation bundles by body ID via HTTP ranges.
Dataset attribution and license in NOTICE.md. No need to download the 13GB point table.
"""
from pathlib import Path
import gzip, os, struct, json, time
import mmh3
import numpy as np
import requests

root = "https://storage.googleapis.com/flyem-male-cns/v1.0/male-cns-v1.0-synapses-precomputed"
cache = Path(os.getenv("CYBER_ANTENNA", "/tmp/agg/cva"))
shards = cache / "shards"
shards.mkdir(parents=True, exist_ok=True)
session = requests.Session()


def fetch(path, url, limits=None):
    if path.is_file():
        data = path.read_bytes()
        if not limits or len(data) == limits[1] - limits[0]:
            return data
    headers = {"Accept-Encoding": "identity"}
    if limits:
        a, b = limits
        headers["Range"] = f"bytes={a}-{b-1}"
    for k in range(3):
        try:
            with session.get(url, headers=headers, stream=True, timeout=45) as r:
                r.raise_for_status()
                if limits and (
                    r.status_code != 206
                    or not r.headers.get("Content-Range", "").startswith(
                        f"bytes {a}-{b-1}/"
                    )
                ):
                    raise IOError("No valid byte range for " + url)
                data = r.content
                if limits and len(data) != b - a:
                    raise IOError("Incomplete range")
            temp = path.with_suffix(".tmp-" + str(os.getpid()))
            temp.write_bytes(data)
            temp.replace(path)
            return data
        except (requests.RequestException, IOError):
            if k == 2:
                raise
            time.sleep(k + 1)


info = json.loads(fetch(cache / "ninfo", root + "/info"))
assert info["annotation_type"] == "line"
assert all(a == [8e-9, "m"] for a in info["dimensions"].values())
assert [v["id"] for v in info["properties"]][4:7] == [
    "body_pre_u32",
    "body_post_u32",
    "primary_roi",
]


def chunk(tag, code, a, b):
    path = shards / (tag + "-" + code + "-%d-%d" % (a, b))
    return fetch(path, f"{root}/by_rel_body_{tag}/{code}.shard", (a, b))


def bundle(tag, x):
    sh = next(r["sharding"] for r in info["relationships"] if r["id"] == "body_" + tag)
    assert sh["hash"] == "murmurhash3_x86_128"
    assert sh["minishard_index_encoding"] == sh["data_encoding"] == "gzip"
    h = mmh3.hash64(
        (int(x) >> sh["preshift_bits"]).to_bytes(8, "little"),
        x64arch=False,
        signed=False,
    )[0]
    m = sh["minishard_bits"]
    total = 16 * (1 << m)
    code = f"{(h>>m)% (1<<sh['shard_bits']):03x}"
    index = np.frombuffer(chunk(tag, code, 0, total), dtype="<u8").reshape(-1, 2)
    a, b = map(int, index[h % (1 << m)])
    r = np.frombuffer(
        gzip.decompress(chunk(tag, code, total + a, total + b)), dtype="<u8"
    ).reshape(3, -1)
    ids = np.cumsum(r[0])
    offsets = np.cumsum(r[1]) + np.cumsum(r[2]) - r[2] + total
    assert x in ids, x
    w = int(np.where(ids == x)[0][0])
    start = int(offsets[w])
    end = start + int(r[2, w])
    return gzip.decompress(chunk(tag, code, start, end))


def decode(tag, x, buf):
    n = struct.unpack_from("<Q", buf)[0]
    assert len(buf) == 8 + 72 * n
    r = np.frombuffer(buf, "<u4", count=n * 16, offset=8).reshape(-1, 16)
    assert np.all(r[:, 10 if tag == "pre" else 11] == x)
    return dict(
        pre=r[:, 10],
        post=r[:, 11],
        roi=r[:, 12] % 65536,
        xyz=r[:, :6].view("<f4").astype(float).reshape(n, 2, 3),
        id=np.frombuffer(buf, "<u8", offset=8 + n * 64, count=n),
    )


def skeleton(x):
    stem = str(x) + ".swc"
    return fetch(
        cache / stem,
        "https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-swc/"
        + stem,
    )
