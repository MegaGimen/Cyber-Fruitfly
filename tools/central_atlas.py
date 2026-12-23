"""Build a compact, read-only 3D reference for the 10 ms central raster."""

from pathlib import Path
from array import array
import gzip, json, hashlib, sys, struct

root = Path(__file__).resolve().parents[1]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write(file, data):
    if "--check" in sys.argv:
        assert data == file.read_bytes(), file
    else:
        file.write_bytes(data)


def main():
    assert sys.byteorder == "little"
    src = (root / "observe/anatomy.bin").read_bytes()
    cloud, edges = struct.unpack_from("<ii", src)
    ref = json.loads((root / "docs/cns/index.json").read_bytes())
    n = ref["n"]
    centres_at = 8 + cloud * 6 + edges * 8
    assert n == 165122 and len(src) - centres_at == 6 * n
    table = gzip.decompress((root / "docs/cns" / ref["nodes"]["file"]).read_bytes())
    assert sha(table) == ref["nodes"]["contentHash"]
    ids = array("I")
    ids.frombytes(table[16 + 4 * n : 16 + 8 * n])
    inputs = json.loads((root / "tools/inputs.json").read_bytes())

    def brain(name):
        path = "fly-brain/public/data/" + name
        data = (root / path).read_bytes()
        assert sha(data) == inputs[path]["sha256"]
        return data

    details = brain("neurons.bin")
    assert struct.unpack_from("<I", details)[0] == n
    full = array("q")
    full.frombytes(details[8 : 8 + n * 8])
    assert full.tolist() == ids.tolist()
    meta = json.loads(brain("meta.json"))
    assert len(meta["types"]) == len(meta["instances"]) == n
    tags = [
        inst or typ or "未标注" for inst, typ in zip(meta["instances"], meta["types"])
    ]
    labels = list(dict.fromkeys(tags))
    codes = {label: i for i, label in enumerate(labels)}
    names = array("H", (codes[tag] for tag in tags))
    assert len(labels) <= 65536
    legend = json.dumps(labels, ensure_ascii=False, separators=(",", ":")).encode()
    centres = array("h")
    centres.frombytes(src[centres_at:])
    valid = sum(centres[k * 3] != -32768 for k in range(n))
    # Body IDs and cluster labels are for lookup. Never feed either back to the graph.
    blob = (
        struct.pack("<III", 0x414E4643, cloud, n)
        + ids.tobytes()
        + src[8 : 8 + cloud * 6]
        + src[centres_at:]
        + names.tobytes()
        + legend
    )
    payload = gzip.compress(blob, compresslevel=6, mtime=0)
    payload = payload[:9] + bytes([255]) + payload[10:]
    name = "atlas-" + sha(payload)[:12] + ".gz"
    da1 = json.loads((root / "unified/da1_sites.json").read_bytes())
    assert da1["original"] == n and len(da1["counts"]) == len(da1["parents"]) * 2
    spec = {
        "file": name,
        "n": n,
        "landmarks": cloud,
        "parents": da1["parents"],
        "labels": len(labels),
        "located": valid,
        "originSHA256": sha(src),
        "bytes": len(payload),
        "raw": len(blob),
        "contentHash": sha(blob),
        "digest": ref["digest"],
    }
    write(root / "docs/cns" / name, payload)
    write(root / "central/atlas.json", (json.dumps(spec, indent=2) + "\n").encode())
    print(
        name,
        valid,
        "of",
        n,
        "cells,",
        cloud,
        "skeleton samples,",
        len(payload),
        "compressed bytes",
    )


if __name__ == "__main__":
    main()
