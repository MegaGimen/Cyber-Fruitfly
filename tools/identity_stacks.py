"""Score pre-registered FlyLight volumes against MaleCNS JRC2018 SWCs.

Uses the snapshot in results/unified/identity. Each image channel is
decoded in order; no uncompressed 3-D brain is retained. No connectivity
or activity is used to fit a candidate.
"""
from pathlib import Path
import hashlib, io, itertools, json, os, sys, time, urllib.request, urllib.parse
import av, h5py, numpy as np
from scipy import ndimage

repo = Path(__file__).resolve().parents[1]
out = repo / "results/unified/identity"
data = Path(os.environ.get("CYBER_MORPH", "/tmp/agg/morph"))
cache = Path(os.environ.get("CYBER_FLYLIGHT", "/tmp/agg/bridge"))
spec = json.loads((out / "stacks.json").read_text())
types = json.loads((out / "anatomy.json").read_text())["screen"]
hashes = {
    bid: paths["sk"]
    for bid, paths in json.loads((out / "skeleton_hashes.json").read_text())
}
for q in json.loads((out / "aipg_hashes.json").read_text()):
    hashes[q["bodyId"]] = q["sha256"]
    types[str(q["bodyId"])] = {"type": q["type"]}


def get(path, uri, digest):
    if not path.exists():
        path.parent.mkdir(exist_ok=True, parents=True)
        with urllib.request.urlopen(uri, timeout=65) as response:
            v = response.read()
            assert hashlib.sha256(v).hexdigest() == digest
            path.write_bytes(v)
    with path.open("rb") as f:
        assert hashlib.file_digest(f, "sha256").hexdigest() == digest
    return path


def volume(path, channel):
    # 2 x 4 x 4 max-pooling. Dimensions added by the codec are not part of the template.
    with h5py.File(path, "r") as h:
        assert h.attrs["alignment_space"] == b"JRC2018_Unisex_20x_HR"
        nx, ny, nz = map(int, h.attrs["image_size"])
        vx, vy, vz = h.attrs["voxel_size"]
        assert (nx, ny, nz) == (1210, 566, 174)
        assert np.allclose([vx, vy, vz], [0.5189161, 0.5189161, 1])
        video = av.open(io.BytesIO(h["Channels/Channel_%d" % channel][:].tobytes()))
        with video:
            video.streams.video[0].thread_count = 1
            dst = np.zeros((87, 142, 303), "uint16")
            for zz, frame in enumerate(video.decode(video=0)):
                if zz >= nz:
                    break
                xy = frame.to_ndarray(format="gray16le")[:ny, :nx]
                ds = (
                    np.pad(xy, ((0, 2), (0, 2)))
                    .reshape(142, 4, 303, 4)
                    .max(axis=(1, 3))
                )
                np.maximum(dst[zz // 2], ds, out=dst[zz // 2])
            assert zz >= nz - 1
    # Apply identical nonlinearity to all channels. A local contrast field
    # discourages matching the diffuse background of densely labelled brains.
    signal = np.log1p(dst.astype("float32"))
    return ndimage.gaussian_filter(signal, 1.5) - ndimage.gaussian_filter(signal, 5.0)


def skeletons():
    result = {}
    for bid, digest in sorted(hashes.items()):
        name = str(bid) + ".swc"
        path = get(
            data / "sk" / name,
            "https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-unisex-template/skeletons-swc/"
            + name,
            digest,
        )
        raw = np.loadtxt(path)
        parent = raw[:, 6].astype(int)
        valid = parent > 0
        assert np.array_equal(raw[:, 0], np.arange(1, len(raw) + 1))
        p = raw[valid, 2:5]
        q = raw[parent[valid] - 1, 2:5]
        # Cable length weights per occupied ~2 um voxel, not number of SWC nodes.
        coords = (p + q) * 0.5
        bins = np.floor(coords / [4 * 0.5189161, 4 * 0.5189161, 2]).astype(int)
        ok = np.all((bins > 2) & (bins < [300, 139, 84]), axis=1)
        b, r = np.unique(bins[ok], axis=0, return_inverse=True)
        weights = np.bincount(r.ravel(), weights=np.linalg.norm((q - p)[ok], axis=1))
        result[bid] = b, (weights / weights.sum()).astype(np.float32)
    return result


def transform(swc, flipZ):
    ids = []
    w = []
    starts = []
    length = 0
    for bid, (b, weight) in swc.items():
        starts.append(length)
        length += len(weight)
        x, y, z = b.T
        if flipZ:
            z = 86 - z
        ids.append(x + 303 * (y + 142 * z))
        w.append(weight)
    return np.concatenate(ids), np.concatenate(w), starts


def score(field, geometry):
    idx, weights, start = geometry
    view = field.ravel()
    # Test translations of 0 or approximately 4 um in each axis.
    offsets = [
        x + 303 * (y + 142 * z) for x, y, z in itertools.product([0, -2, 2], repeat=3)
    ]
    scores = np.array(
        [np.add.reduceat(view[idx + d] * weights, start) for d in offsets]
    )
    return np.round(np.stack((scores[0], scores.max(0)), axis=1).astype(float), 6)


def run():
    sk = skeletons()
    geom = [transform(sk, f) for f in [False, True]]
    results = []
    resume = cache / "progress"
    resume.mkdir(parents=True, exist_ok=True)
    for j, s in enumerate(spec):
        file = get(
            cache / "assets" / s["key"],
            "https://janelia-flylight-imagery.s3.amazonaws.com/"
            + urllib.parse.quote(s["key"]),
            s["sha256"],
        )
        with h5py.File(file, "r") as h:
            channels = [
                i for i, k in enumerate(h.attrs["channel_spec"].decode()) if k == "s"
            ]
            sample = str(h.attrs["sample_id"])
        for c in channels:
            dest = resume / (
                s["sha256"]
                + "-"
                + str(c)
                + "-"
                + hashlib.sha256(Path(__file__).read_bytes()).hexdigest()[:12]
                + ".json"
            )
            if "--resume" in sys.argv and dest.exists():
                entry = json.loads(dest.read_text())
            else:
                v = volume(file, c)
                scores = [score(v, g) for g in geom]
                entry = {
                    "j": j,
                    "sample": sample,
                    "channel": c,
                    "line": s["line"],
                    "scores": np.stack(scores, axis=1).tolist(),
                }
                dest.write_text(json.dumps(entry))
            results.append(entry)
            summary = []
            for f in [0, 1]:
                x = np.array(entry["scores"])[:, f, 1]
                summary.append(
                    [
                        (types[str(list(sk)[k])]["type"], round(x[k], 3))
                        for k in np.argsort(-x)[:3]
                    ]
                )
            print(j, s["line"], c, summary, flush=True)
        if "--pilot" in sys.argv:
            break
    if "--pilot" in sys.argv:
        return
    report = {
        "bodyIds": list(sk),
        "dimensions": ["cell", "zNative_or_reversed", "centred_or_translated"],
        "channels": results,
    }
    target = out / "volumes.json"
    if "--check" in sys.argv:
        assert json.loads(target.read_text()) == report
    else:
        target.write_text(json.dumps(report) + "\n")


if __name__ == "__main__":
    run()
