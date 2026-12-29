"""Retrieve the preregistered left muscle and bilateral wing traces.

The remote HDF5 is seekable over HTTP ranges. A file-like reader exposes
only the pages selected by h5py and never buffers the entire download.
Repeat use of the temporary .npz files is offline.
"""

import argparse
import functools
import hashlib
import io
import json
import os
from pathlib import Path

import h5py
import numpy as np
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

url = "https://data.caltech.edu/api/records/aypcy-ck464/files/main_muscle_and_wing_data.h5/content"
size = 2642932080
page = 131072
muscles = [
    "b1",
    "b2",
    "b3",
    "i1",
    "i2",
    "iii1",
    "iii24",
    "iii3",
    "hg1",
    "hg2",
    "hg3",
    "hg4",
]
keys = ["T", "freq", "s1_s2", "phi_wing_L", "phi_wing_R", "t_wbs"] + [
    name + "_wbs" for name in muscles
]
home = Path(os.environ.get("CYBER_HINGE", "/tmp/cyber-hinge"))


class Source(io.RawIOBase):
    def __init__(self):
        super().__init__()
        self.loc = 0
        self.networkBytes = 0
        self.get = functools.lru_cache(maxsize=24)(self.fetch)
        self.client = requests.Session()
        options = Retry(
            total=4,
            backoff_factor=1.5,
            allowed_methods=["GET"],
            status_forcelist=[429, 500, 502, 503, 504],
        )
        self.client.mount("https://", HTTPAdapter(max_retries=options))

    def close(self):
        self.client.close()
        self.get.cache_clear()
        super().close()

    def tell(self):
        return self.loc

    def readable(self):
        return True

    def seekable(self):
        return True

    def seek(self, k, whence=0):
        pos = (k, self.loc + k, size + k)[whence]
        if pos < 0:
            raise OSError("negative position")
        self.loc = int(pos)
        return self.loc

    def fetch(self, i):
        path = home / "chunks" / f"{i:05d}.raw"
        a = i * page
        b = min(a + page, size) - 1
        if path.exists():
            data = path.read_bytes()
        else:
            with self.client.get(
                url,
                headers={"Range": f"bytes={a}-{b}", "Accept-Encoding": "identity"},
                stream=True,
                timeout=(15, 55),
            ) as res:
                if (
                    res.status_code != 206
                    or res.headers.get("Content-Range") != f"bytes {a}-{b}/{size}"
                ):
                    raise OSError(
                        "Expected a partial HDF5 response from CaltechDATA for page "
                        + str(i)
                    )
                data = res.raw.read(page + 1)
            self.networkBytes += len(data)
        if len(data) != b - a + 1:
            raise OSError(f"HDF5 page {i} size {len(data)}")
        return data

    def readinto(self, buf):
        got = 0
        while got < len(buf) and self.loc < size:
            i, off = divmod(self.loc, page)
            pkt = self.get(i)
            n = min(len(buf) - got, len(pkt) - off)
            buf[got : got + n] = pkt[off : off + n]
            self.loc += n
            got += n
        return got


def extract(node):
    names = sorted((s for s in node if s.startswith("mov_")), key=lambda s: int(s[4:]))
    if not names:
        return None
    movie = node[names[0]]
    # Only single-movie channels, no high-speed videos or full imaging runs.
    group = {k: movie[k] for k in keys}
    result = {"name": movie.name, "segments": len(names)}
    for key in sorted(group, key=lambda k: group[k].id.get_offset() or 0):
        v = group[key]
        if v.size > 1000000:
            raise ValueError("Unexpected channel shape")
        result[key] = v[()]
    return result


def get_digest(row):
    h = hashlib.sha256()
    for k in keys:
        v = np.ascontiguousarray(row[k])
        h.update(k.encode("ascii"))
        h.update(str(v.shape).encode("ascii"))
        h.update(v.dtype.str.encode("ascii"))
        h.update(v.tobytes())
    return h.hexdigest()


def run():
    home.mkdir(parents=True, exist_ok=True)
    archive = home / "segments"
    archive.mkdir(exist_ok=True)
    manifest = home / "index.json"
    report = json.loads(manifest.read_bytes()) if manifest.exists() else {}
    with Source() as stream, h5py.File(stream, "r", rdcc_nbytes=1024 * 1024) as data:
        labels = sorted(data)
        assert len(labels) == 74
        for i, k in enumerate(labels):
            dest = archive / f"{k}.npz"
            if dest.is_file():
                with np.load(dest, allow_pickle=False) as item:
                    assert (
                        str(item["name"]).startswith("/" + k + "/mov_")
                        and get_digest(item) == report[k]["sha256"]
                    )
                continue
            try:
                row = extract(data[k])
                if row is None:
                    report[k] = {"index": i, "missing": "No mov group"}
                else:
                    digest = get_digest(row)
                    report[k] = {
                        "index": i,
                        "held": i % 4 == 3,
                        "selected": row["name"],
                        "count": len(row["freq"]),
                        "sha256": digest,
                    }
                    with dest.with_suffix(".tmp").open("wb") as fout:
                        np.savez_compressed(fout, **row)
            except (OSError, KeyError, ValueError, requests.RequestException) as err:
                report[k] = {"index": i, "missing": str(err)[:140]}
            partial = manifest.with_suffix(".tmp")
            partial.write_text(json.dumps(report, indent=2) + "\n")
            partial.replace(manifest)
            if "selected" in report[k]:
                dest.with_suffix(".tmp").replace(dest)
            print(
                i + 1,
                k,
                stream.networkBytes,
                report[k].get("count", report[k].get("missing")),
                flush=True,
            )
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    sample = run()
    print(sum("selected" in v for v in sample.values()), "usable records")
