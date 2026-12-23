"""Independent passive transfer from the measured terminals to a branch-point
proxy for excitability, and to two regional release domains. Not a spike model."""
from pathlib import Path
from collections import Counter, defaultdict
import json, sys, csv, io, hashlib
import numpy as np
import pyarrow.feather as ft
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve
from scipy.sparse.csgraph import dijkstra
from malecns_sites import bundle, decode, skeleton, info

root = Path(__file__).resolve().parents[1]
out = root / "results/unified/perception"
source = json.loads((out / "sites.json").read_text())
typed = ft.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "somaLocation"],
    use_threads=False,
)
focus = [int(x) for x in source["projections"]]
soma = {
    q["bodyId"]: q["somaLocation"]
    for q in typed.filter(np.isin(typed["bodyId"].to_numpy(), focus)).to_pylist()
}
del typed
names = {}
index = {}
for i, r in enumerate(csv.DictReader(open(root / "native_fly/graph/nodes.csv"))):
    k = int(r["bodyId"])
    index[k] = i
    names[k] = r["type"]
scale = info["dimensions"]["x"][0] * 100
assert np.isclose(scale, 8e-7)
params = dict(
    Rm=20800, Ri=266.1, Cm=0.8e-6, frequencies=[0, 10, 50], radius=[1.0, 0.5, 0.125]
)


def get(i, tag):
    raw = skeleton(i) if tag == "swc" else bundle(tag, i)
    assert hashlib.sha256(raw).hexdigest() == source["hashes"][str(i) + tag]
    return np.loadtxt(io.BytesIO(raw)) if tag == "swc" else decode(tag, i, raw)


def network(x):
    n = len(x)
    assert np.array_equal(np.arange(1, n + 1), x[:, 0])
    p = x[:, 2:5]
    kd = cKDTree(p)
    a = np.flatnonzero(x[:, 6] > 0)
    b = x[a, 6].astype(int) - 1
    assert len(a) == len(x) - 1
    lengths = np.linalg.norm(p[a] - p[b], axis=1) * scale
    assert lengths.min() > 0
    s = coo_matrix((lengths * 1e4, (a, b)), shape=(n, n)).tocsr()
    return p, kd, a, b, s, lengths


def run(body):
    x = get(body, "swc")
    p, kd, a, b, s, L = network(x)
    n = len(x)
    q = get(body, "post")
    release = get(body, "pre")
    y, z = q["xyz"][:, 1], release["xyz"][:, 0]
    ornname = "ORN_VA1v" if names[body] == "VA1v_adPN" else "ORN_DA1"
    orn = np.array([names.get(int(i)) == ornname for i in q["pre"]])
    orig = np.array([index.get(int(i), -1) for i in q["pre"]])
    mask = orig >= 0
    local = np.isin(release["roi"], [1, 2])
    remote = np.isin(release["roi"], [41, 42])
    assert orn.any() and local.any() and remote.any()
    err, nodes = kd.query(y)
    outnodes = kd.query(z)[1]

    def medial(coords):
        return kd.query(coords[cKDTree(coords).query(np.median(coords, axis=0))[1]])[1]

    start = kd.query(soma[body])[1]
    triad = [start, medial(y[orn]), medial(z[remote])]
    paths = dijkstra(s, directed=False, indices=triad)
    assert np.all(np.isfinite(paths))
    branch = int(paths.sum(0).argmin())
    assert all(
        abs(paths[i, branch] + paths[j, branch] - paths[i, triad[j]]) < 1e-5
        for i, j in [(0, 1), (0, 2), (1, 2)]
    )
    probes = np.zeros((n, 3))
    probes[branch, 0] = 1
    for j, subset in enumerate([local, remote], 1):
        probes[:, j] = np.bincount(outnodes[subset], minlength=n) / subset.sum()
    sources, code, mult = np.unique(orig[mask], return_inverse=True, return_counts=True)
    code = code.ravel()
    results = []
    special = None
    details = []
    peri = np.isin(q["roi"], [41, 42])
    areas = {
        "ORN": orn,
        "AL": np.isin(q["roi"], [1, 2]),
        "LH": peri,
        "other": ~np.isin(q["roi"], [1, 2, 41, 42]),
    }
    for scaleR in params["radius"]:
        radius = (x[a, 5] + x[b, 5]) * 0.5 * scale * scaleR
        area = np.bincount(
            np.r_[a, b], weights=np.tile(np.pi * L * radius, 2), minlength=n
        )
        cable = np.pi * radius**2 / (params["Ri"] * L)
        graph = coo_matrix(
            (
                np.r_[cable, cable, -cable, -cable],
                (np.r_[a, b, a, b], np.r_[a, b, b, a]),
            ),
            shape=(n, n),
        ).tocsc()
        assert abs(graph.sum(axis=0)).max() < 1e-16
        for hz in params["frequencies"]:
            A = graph + diags(
                area * (1 / params["Rm"] + 2j * np.pi * hz * params["Cm"])
            )
            Z = spsolve(A, probes)
            residual = abs(A @ Z - probes).max()
            assert residual < 1e-7
            if hz == 0:
                assert np.all(Z.real > 0)
                assert np.max(np.abs(area @ Z.real / params["Rm"] - 1)) < 1e-6
            # Reciprocity. Contact-specific current entering this PN at
            # nodes[j] sees this absolute transfer magnitude to each probe.
            mag = abs(Z[nodes])
            base = mag[orn].mean(0)
            f = mag / base
            values = np.bincount(code, weights=f[mask, 0], minlength=len(mult)) / mult
            results.append(values)
            if hz == 50 and scaleR == 1:
                special = (
                    np.bincount(
                        code,
                        weights=np.where(peri[mask], f[mask, 0], 1.0),
                        minlength=len(mult),
                    )
                    / mult
                )
            details.append(
                dict(
                    radius=scaleR,
                    hz=hz,
                    referenceMohm=(base / 1e6).round(8).tolist(),
                    regions={
                        tag: dict(n=int(ix.sum()), mean=f[ix].mean(0).round(8).tolist())
                        for tag, ix in areas.items()
                        if ix.any()
                    },
                    residual=round(float(residual), 13),
                )
            )
    lh = np.bincount(
        code, weights=peri[mask].astype(float), minlength=len(mult)
    ).astype(int)
    records = [
        [int(i), int(cnt), int(l), round(float(isolated), 8), *np.round(r, 8).tolist()]
        for i, cnt, l, isolated, r in zip(
            sources, mult, lh, special, np.stack(results, axis=1), strict=True
        )
    ]
    print(
        body,
        n,
        branch,
        paths[:, branch].round(2),
        details[0]["regions"].get("LH", {}).get("mean"),
        flush=True,
    )
    return dict(
        index=index[body],
        body=body,
        type=names[body],
        n=n,
        projectionError=np.percentile(err * scale * 1e4, [50, 99]).round(5).tolist(),
        branchSWC=branch + 1,
        proxyFrom=paths[:, branch].round(5).tolist(),
        probes=details,
        rows=records,
    )


cases = [run(k) for k in focus]
data = dict(
    parameters=params,
    unit=[
        "sourceIndex",
        "synapses",
        "inLH",
        "50Hz on LH only",
        "gain by radius then frequency",
    ],
    neurons=cases,
)
text = json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n"
path = out / "cable.json"
if "--check" in sys.argv:
    assert path.read_text() == text
else:
    path.write_text(text)
