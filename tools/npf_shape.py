"""Orthogonal anatomical check of the candidate annuli against gamma-lobe
compartments. No input/output graph edges to the candidates are queried here.
"""
from npf_areas import acquire, bundle, decode, folder, writefile, save, root, info
from collections import defaultdict
import json, hashlib, csv, io
from statistics import median
import numpy as np

scale = info["dimensions"]["x"][0] * 1e6


def array(v):
    return np.asarray(v).round(6).tolist()


def refs():
    z = {
        int(v["bodyId"]): v["type"]
        for v in csv.DictReader(open(root / "native_fly/graph/nodes.csv"))
        if v["type"] in ("PAM12", "PAM08", "PAM01")
    }
    assert len(z) == 116
    acquire(list(z), "pre")
    samples = defaultdict(list)
    digest = hashlib.sha256()
    for k, t in sorted(z.items()):
        b = bundle("pre", k)
        digest.update(b)
        a = decode("pre", k, b)
        for side, r in [("L", 85), ("R", 86)]:
            xyz = a["xyz"][a["roi"] == r, 0]
            if len(xyz) > 0:
                samples[side, t].append(xyz * scale)
    return {k: np.vstack(v) for k, v in samples.items()}, digest.hexdigest()


def reference(x, y):
    a, b = np.median(x, 0), np.median(y, 0)
    n = b - a
    d = np.linalg.norm(n)
    uz = n / d
    e = np.array([0, 1, 0])
    u = np.cross(uz, e)
    u /= np.linalg.norm(u)
    v = np.cross(uz, u)
    axes = np.stack([u, v, uz], 1)
    edge = (np.percentile((x - a) @ uz, 95) + np.percentile((y - a) @ uz, 5)) / 2
    p = a + edge * uz
    # The local reference radius is an empirical estimate from the two
    # central dopaminergic zones. No registration to an external sex is used.
    z = (np.vstack([x, y]) - p) @ axes
    k = abs(z[:, 2]) <= 0.5 * d
    radius = float(np.percentile(np.linalg.norm(z[k, :2], axis=1), 95))
    return (
        p,
        axes,
        d,
        radius,
        dict(
            inputs=[len(x), len(y)],
            centres=array([a, b]),
            interface=array(p),
            distance=round(float(d), 5),
            radius=round(radius, 5),
            axes=array(axes),
            section=int(k.sum()),
        ),
    )


def test(x, q):
    p, axes, d, R, z = q
    pts = (x - p) @ axes
    k = abs(pts[:, 2]) <= d / 2
    r = np.linalg.norm(pts[:, :2], axis=1) / R
    phi = np.arctan2(pts[:, 1], pts[:, 0])

    def angle(m):
        h = np.histogram(phi[m], bins=np.linspace(-np.pi, np.pi, 13))[0]
        return int((h > 0).sum()), round(
            float(1 - abs(np.mean(np.exp(1j * phi[m])))) if m.any() else 0, 6
        )

    all_cov, all_spread = angle(np.ones(len(r), bool))
    cov, spread = angle(k)
    radius = np.median(r[k]) if np.any(k) else None
    return dict(
        n=len(x),
        local=int(k.sum()),
        coverage=cov,
        dispersion=spread,
        full=all_cov,
        fullDispersion=all_spread,
        axial=round(float(np.median(abs(pts[:, 2])) / d), 6) if len(x) else None,
        normalizedRadius=None if radius is None else round(float(radius), 6),
    )


def main():
    data, digest = refs()
    samples = {}
    for s in "LR":
        for name, u, v in [("g34", "PAM12", "PAM08"), ("g45", "PAM08", "PAM01")]:
            samples[s, name] = reference(data[s, u], data[s, v])
            print(s, name, samples[s, name][-1], flush=True)
    save(
        "reference_lobes.json",
        dict(
            hash=digest,
            description="PAM12, PAM08, PAM01 terminals in gL",
            samples={s + k: r[-1] for (s, k), r in samples.items()},
        ),
    )
    allrows = []

    def analyze():
        rows = list(csv.DictReader(open(folder / "areas.csv")))
        for item in rows:
            k = int(item["body"])
            if not item["prehash"]:
                continue
            b = bundle("pre", k)
            assert hashlib.sha256(b).hexdigest() == item["prehash"]
            a = decode("pre", k, b)
            for s, r in [("L", 19), ("R", 20)]:
                x = a["xyz"][a["roi"] == r, 0] * scale
                if not len(x):
                    continue
                for name in ["g34", "g45"]:
                    allrows.append(
                        dict(
                            type=item["type"],
                            body=k,
                            side=s,
                            ipsilateral=int(item["side"] == s),
                            boundary=name,
                            **test(x, samples[s, name])
                        )
                    )
        b = io.StringIO()
        w = csv.DictWriter(b, fieldnames=list(allrows[0].keys()), lineterminator="\n")
        w.writeheader()
        w.writerows(allrows)
        writefile("ring.csv", b.getvalue())
        count = []
        for t in sorted(set(q["type"] for q in rows if q["category"] != "reference")):
            cells = [q for q in rows if q["type"] == t]
            measures = {}
            for name in ["g34", "g45"]:
                a = [
                    q
                    for q in allrows
                    if q["ipsilateral"] and q["type"] == t and q["boundary"] == name
                ]
                present = [
                    q["normalizedRadius"]
                    for q in a
                    if q["normalizedRadius"] is not None
                ]
                measures[name] = {
                    k: median([v[k] for v in a] + [0] * (len(cells) - len(a)))
                    for k in [
                        "coverage",
                        "dispersion",
                        "local",
                        "full",
                        "fullDispersion",
                    ]
                }
                measures[name]["radius"] = median(present) if present else None
                measures[name]["absent"] = len(cells) - len(a)
            count.append(dict(type=t, n=len(cells), **measures))
        count.sort(key=lambda q: (-q["g34"]["coverage"], -q["g34"]["dispersion"]))
        save("ring_groups.json", count)
        for v in count[:8]:
            print(v["type"], v["n"], v["g34"], v["g45"]["coverage"], flush=True)

    analyze()


if __name__ == "__main__":
    main()
