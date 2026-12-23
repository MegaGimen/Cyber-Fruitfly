"""Independent IS2 and JRC2018U ROI landmarks. Read one compressed mask
at a time and verify voxel orientation against native VFB before matching."""
from fru_recordings import work, dest
from concurrent.futures import ThreadPoolExecutor
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
import json, sys, gzip, warnings, hashlib, requests
import numpy as np
import zstandard as zs
import rdata

meta = json.loads((dest / "template.json").read_text())
source = "https://brainglobe.s3.us-west-2.amazonaws.com/atlas/annotation-sets/vfb_jrc2018u_neuropils_fly-annotation/3_0/annotations.ome.zarr/"
surface = "https://raw.githubusercontent.com/natverse/nat.flybrains/98a3931bdad8580c7db21fccc79ae5ee4225f9c9/data/IS2NP.surf.rda"
voxel = np.array([0.5189161, 0.5189161, 1.0])
nxyz = np.array([1210, 566, 174])


def ensure(p, url, sha):
    if not p.is_file():
        p.parent.mkdir(exist_ok=True, parents=True)
        r = requests.get(url, timeout=45)
        r.raise_for_status()
        assert hashlib.sha256(r.content).hexdigest() == sha
        p.write_bytes(r.content)
    assert hashlib.sha256(p.read_bytes()).hexdigest() == sha
    return p


def chunk(k):
    return ensure(work / "bg" / k, source + k, meta["parts"][k])


def read_grid():
    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(chunk, meta["parts"]))
    z = json.loads(chunk("s0/zarr.json").read_text())
    assert z["shape"] == [47, 566, 174, 1210] and z["data_type"] == "uint8"
    assert z["chunk_grid"]["configuration"]["chunk_shape"] == [1, 256, 256, 256]
    indices = np.frombuffer(
        zs.ZstdDecompressor().decompress(chunk("annotation_values/c/0").read_bytes()),
        "<u4",
    )
    return {meta["ids"][str(i)]: j for j, i in enumerate(indices) if i != 999}


def fill(mask, layer):
    tag = f"s0/c/{layer}/"
    for path in sorted(v for v in meta["parts"] if v.startswith(tag)):
        loc = 256 * np.array([int(i) for i in path.split("/")[-3:]])
        b = np.frombuffer(
            zs.ZstdDecompressor().decompress(chunk(path).read_bytes()), "u1"
        ).reshape(256, 256, 256)
        size = np.minimum(256, mask.shape - loc)
        sl = tuple(slice(a, a + n) for a, n in zip(loc, size))
        mask[sl] |= b[tuple(slice(0, v) for v in size)]


def read_cloud(index, group):
    # BrainGlobe stores ASR. Flip axes zero and two to recover LPS.
    buf = np.zeros((566, 174, 1210), np.uint8)
    for name in group:
        fill(buf, index[name])
    grid = buf[::-1, :, ::-1].transpose(2, 0, 1)
    if group == ["LH"]:
        marker = ensure(
            work / "test.image_nrrd",
            meta["independent"],
            meta["raw"]["test.image_nrrd"],
        )
        with marker.open("rb") as f:
            while f.readline().strip():
                pass
            with gzip.GzipFile(fileobj=f) as zz:
                for i in range(174):
                    plane = np.frombuffer(zz.read(1210 * 566), "u1").reshape(566, 1210)
                    assert np.array_equal(plane, 255 * grid[:, :, i].T)
                assert zz.read(1) == b""
        assert grid.sum() == 537308
    # Extract the physical faces of the voxel set. A face between occupied
    # neighbours is internal. Include both sides of the midsagittal plane.
    parts = [[], []]
    for z in range(174):
        point = grid[:, :, z]
        if not point.any():
            continue
        x, y = np.where(point)
        weights = np.zeros(len(x), float)
        for dx, dy, dz, h in [
            (1, 0, 0, voxel[1]),
            (0, 1, 0, voxel[0]),
            (0, 0, 1, voxel[0] * voxel[1]),
        ]:
            for sign in (-1, 1):
                u, v, w = x + sign * dx, y + sign * dy, z + sign * dz
                same = np.zeros(len(x), bool)
                ok = (u >= 0) & (v >= 0) & (u < 1210) & (v < 566) & (w >= 0) & (w < 174)
                if ok.any():
                    same[ok] = grid[u[ok], v[ok], w] > 0
                weights += h * (~same)
        for j, hemi in enumerate((x < 605, x >= 605)):
            sel = hemi & (weights > 0)
            if sel.any():
                parts[j].append(
                    np.column_stack(
                        (x[sel], y[sel], np.full(sel.sum(), z), weights[sel])
                    )
                )
    return [np.concatenate(t) for t in parts]


def source_regions():
    v = ensure(work / "IS2NP.surf.rda", surface, meta["raw"]["IS2NP.surf.rda"])
    with warnings.catch_warnings():
        warnings.filterwarnings(
            "ignore", message="Missing constructor for R class .*", category=UserWarning
        )
        shape = rdata.read_rda(v)["IS2NP.surf"]
    nodes = shape["Vertices"].to_numpy(dtype=float)
    assert np.array_equal(nodes[:, 3], np.arange(1, len(nodes) + 1))
    clouds = {}
    for name, t in shape["Regions"].items():
        tri = nodes[t.to_numpy(dtype=int) - 1, :3]
        centre = tri.mean(axis=1)
        area = (
            np.linalg.norm(
                np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1
            )
            * 0.5
        )
        clouds[name] = (tri, area, np.average(centre, axis=0, weights=area))
    return clouds


def target_regions(keys):
    index = read_grid()
    names = sorted(set(k[:-2] if k.endswith(("_L", "_R")) else k for k in keys))
    merged = {
        "MB_ML": ["bL", "b'L", "gL"],
        "MB_VL": ["aL", "a'L"],
        "MB_CA": ["CA"],
        "MB_PED": ["PED"],
    }
    targets = {}
    for k in names:
        pieces = read_cloud(index, merged.get(k, [k]))
        groups = (
            {k: np.vstack(pieces)}
            if k in keys
            else {k + "_R": pieces[0], k + "_L": pieces[1]}
        )
        for name, p in groups.items():
            x = p[:, :3] * voxel
            targets[name] = (x, p[:, 3], np.average(x, axis=0, weights=p[:, 3]))
        print(k, sum(map(len, pieces)), flush=True)
    assert set(targets) == set(keys)
    return targets


def warp(src, dst, nonlinear):
    a = np.column_stack([src, np.ones(len(src))])
    matrix = np.linalg.lstsq(a, dst, rcond=None)[0]

    def affine(x):
        return x @ matrix[:3] + matrix[3]

    if not nonlinear:
        return affine
    residual = dst - affine(src)
    field = RBFInterpolator(
        src / 100, residual, kernel="linear", smoothing=0.08, degree=0
    )
    return lambda x: affine(x) + field(x / 100)


def compare(reg, src, dst):
    # Sample each face by area with a fixed random stream. Do not use
    # matching partners, SWCs, responsive-cell labels or activity.
    rng = np.random.default_rng(23901)
    tri, area, centre = src
    n = 12000
    t = tri[rng.choice(len(area), n, p=area / area.sum())]
    p = np.einsum("ijk,ij->ik", t, rng.dirichlet(np.ones(3), size=n))
    x = reg(p)
    coords, wt, ref = dst
    y = coords[rng.choice(len(wt), n, p=wt / wt.sum())]
    dx = cKDTree(y).query(x)[0]
    dy = cKDTree(x).query(y)[0]
    return dict(
        centre=round(float(np.linalg.norm(reg(centre[None, :])[0] - ref)), 5),
        forward=np.percentile(dx, [50, 90]).round(5).tolist(),
        reverse=np.percentile(dy, [50, 90]).round(5).tolist(),
    )


def main():
    A = source_regions()
    B = target_regions(A)
    labels = sorted(A)
    held = ["LH_L", "LH_R"]
    index = [k for k in labels if k not in held]
    src = np.vstack([A[k][2] for k in index])
    dst = np.vstack([B[k][2] for k in index])
    maps = {}
    for method, control, nonlinear in [
        ("affine", False, False),
        ("smooth", False, True),
        ("opposite", True, True),
    ]:
        f = warp(src, dst, nonlinear)
        if control:
            reg = lambda xyz: np.array([1210 * voxel[0], 0, 0]) + f(xyz) * np.array(
                [-1, 1, 1]
            )
        else:
            reg = f
        report = {k: compare(reg, A[k], B[k]) for k in held}
        print(method, report, flush=True)
        maps[method] = report
    error = {}
    # Leave the corresponding side of a structure out too.
    group = np.array([k[:-2] if k[-2:] in ("_L", "_R") else k for k in index])
    for name in sorted(set(group)):
        take = group != name
        transform = warp(src[take], dst[take], True)
        z = np.linalg.norm(transform(src[~take]) - dst[~take], axis=1)
        error[name] = z.round(5).tolist()
    quality = all(
        max(r["forward"][0], r["reverse"][0]) <= 8 for r in maps["smooth"].values()
    )
    result = dict(
        trained=index,
        held=held,
        um=voxel.tolist(),
        source=src.tolist(),
        target=dst.tolist(),
        surface=maps,
        leavePairOut=error,
        passGeometry=quality,
    )
    path = dest / "registration.json"
    s = json.dumps(result, indent=2, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert s == path.read_text()
    else:
        path.write_text(s)


if __name__ == "__main__":
    main()
