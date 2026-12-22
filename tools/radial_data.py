"""Build measured visual projection tables. Axes carry angles, never stimuli."""
import hashlib, json, sys
from collections import Counter, defaultdict
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.sparse import csr_matrix
from scipy.stats import spearmanr
from optic_source import root, cache, Cells, output
from optic_fields import field_axes, normalize
from optic_axes import direction, angles, dist
from optic_columns import shard, optic_sites
from malecns_sites import bundle, decode, info

report = output.parent / "radial"
CHANNELS = ["Mi1", "Mi4", "Mi9", "Tm3", "Tm1", "Tm2", "Tm4", "Tm9", "CT1"]
MOTION = [f"T{j}{letter}" for j in (4, 5) for letter in "abcd"]
CHECK = "--check" in sys.argv


def save(file, obj, compact=False):
    dest = report / file
    text = (
        json.dumps(
            obj,
            ensure_ascii=False,
            allow_nan=False,
            indent=None if compact else 2,
            separators=(",", ":") if compact else None,
        )
        + "\n"
    )
    if CHECK:
        assert dest.read_bytes() == text.encode(), str(dest)
    else:
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(text)
    print("verified" if CHECK else "wrote", file, len(text), flush=True)


class Eye:
    def __init__(self):
        self.pin = {}
        self.unit = []
        self.hv = []
        self.edges = []
        self.lr = []
        for s in "LR":
            h, ang, inside = field_axes(s)
            self.edges.append(len(self.unit))
            for (a, b), u in zip(h, direction(ang)):
                self.pin[s, a, b] = len(self.unit)
                self.hv.append([b - a, a + b])
                self.unit.append(u)
                self.lr.append(s)
        self.n = len(self.unit)
        self.hv = np.array(self.hv)
        self.unit = np.array(self.unit)
        self.lr = np.asarray(self.lr)
        assert len(self.pin) == self.n == 1771


def position(c, eye):
    # Recalculate each mode from public site labels. The validation subset was
    # defined by the row number of the original feather table before filtering.
    import pyarrow.feather as ft

    raw = ft.read_table(
        root / "doomfly/connectome_data/malecns_v1/annotations.feather",
        columns=["status"],
        use_threads=False,
    )
    ref = np.flatnonzero(np.array(raw["status"].to_pylist()) == "Traced")
    assert len(ref) == c.n
    order = np.full(c.n, -1, dtype=int)
    groups = defaultdict(list)
    checks = Counter()
    table = defaultdict(Counter)
    for i, k in enumerate(c.types):
        if k not in CHANNELS[:-1]:
            continue
        assigned = np.isfinite(c.xy[i]).all()
        if assigned:
            order[i] = eye.pin.get((c.names[i][-1], *map(int, c.xy[i])), -1)
            table[c.names[i]]["assigned" if order[i] >= 0 else "outsideAxes"] += 1
        if not assigned or (k == "Tm4" and ref[i] % 4 == 0):
            groups[shard(int(c.ids[i]))].append(i)

    def measure(todo):
        return [(i, optic_sites(int(c.ids[i]), c.ptr[i] == c.ptr[i + 1])) for i in todo]

    evidence = hashlib.sha256()
    with ThreadPoolExecutor(max_workers=2) as pool:
        for j, group in enumerate(pool.map(measure, groups.values())):
            for i, record in group:
                name = c.names[i]
                if record is None:
                    table[name]["noPre"] += 1
                    continue
                _, digest, votes = record
                evidence.update(f"{c.ids[i]} {digest}\n".encode())
                if not votes:
                    table[name]["noMedullaColumn"] += 1
                    continue
                if len(votes) > 1 and votes[0][1] == votes[1][1]:
                    table[name]["tie"] += 1
                    continue
                label, n = votes[0]
                side = "L" if label // 10000 == 47 else "R"
                if side != name[-1]:
                    table[name]["opposite"] += 1
                    continue
                a, b = label // 100 % 100, label % 100
                if np.isfinite(c.xy[i]).all():
                    da, db = (c.xy[i] - [a, b]).astype(int)
                    checks[str(max(abs(da), abs(db), abs(da - db)))] += 1
                else:
                    order[i] = eye.pin.get((side, a, b), -1)
                    table[name]["inferred" if order[i] >= 0 else "outsideAxes"] += 1
            if j % 50 == 0:
                print("position groups", j, len(groups), flush=True)
    return order, dict(
        census=dict(sorted(table.items())),
        checkTm4=dict(checks),
        sha256=evidence.hexdigest(),
    )


def registered(c):
    load = lambda s: json.loads((root / "motor" / (s + ".json")).read_text())
    p, g = load("projections"), load("initiation")
    for db in (p, g):
        for k, ids in db["groups"].items():
            for i in ids:
                assert c.ids[i] == db["cells"][str(i)][0], (k, i)
    t = np.array([i for i, k in enumerate(c.types) if k in MOTION])
    ip = np.array(
        [
            i
            for i, k in enumerate(c.types)
            if (k or "").startswith("LPi") and not k.endswith("unclear")
        ]
    )
    q = {
        k: np.asarray(p["groups"][k]) for k in ["loom", "gf", "long", "swerve", "land"]
    }
    q.update(
        T=t,
        LPi=ip,
        launch=np.asarray(g["groups"]["drive"]),
        OA=np.asarray(g["groups"]["oct"]),
    )
    assert len(t) == 13580 and len(q["loom"]) == 542
    return q


def remap(n, ix):
    mask = np.full(n, -1, dtype=np.int32)
    mask[ix] = np.arange(len(ix))
    return mask


def contacts(c, src, dest):
    # Include original graph indices rather than assigning types to fictitious cells.
    tag = remap(c.n, dest)
    e = np.concatenate([np.arange(c.ptr[i], c.ptr[i + 1]) for i in src])
    sender = np.repeat(np.arange(len(src)), np.diff(c.ptr)[src])
    post = tag[c.post[e]]
    ok = post >= 0
    return sender[ok], post[ok], c.counts[e[ok]]


def ct1(c, eye, t):
    tag = remap(c.n, t)
    rows = []
    audit = {}
    for index, name in enumerate(c.types):
        if name != "CT1":
            continue
        body = int(c.ids[index])
        buf = bundle("pre", body)
        v = decode("pre", body, buf)
        col = (
            np.frombuffer(buf, "<u4", count=16 * len(v["id"]), offset=8).reshape(
                -1, 16
            )[:, 12]
            >> 16
        )
        known = Counter()
        modes = Counter()
        for label, recipient, roi in zip(col, v["post"], v["roi"]):
            j = c.index.get(recipient)
            if j is None or tag[j] < 0:
                continue
            known[j] += 1
            tname = c.types[j]
            group = tname[:2]
            if not label or roi not in (43, 44, 47, 48):
                modes[group + "NoSite"] += 1
                continue
            side = "L" if roi in (43, 47) else "R"
            a, b = divmod(int(label), 100)
            key = eye.pin.get((side, a, b))
            if key is None:
                modes[group + "Outside"] += 1
                continue
            if c.names[j][-1] != side:
                modes[group + "Opposite"] += 1
                continue
            modes[group + side] += 1
            if group == "T5":
                rows.append((int(tag[j]), key))
        pp, n = c.out(index)
        assert known == {int(j): int(w) for j, w in zip(pp, n) if tag[j] >= 0}
        audit[body] = dict(
            instance=c.names[index],
            sha256=hashlib.sha256(buf).hexdigest(),
            all=dict(modes),
        )
    assert len(audit) == 2
    x = Counter(rows)
    return np.array([[i, j, w] for (i, j), w in sorted(x.items())], dtype=int), audit


def afferents(c, eye, t, pins):
    post = []
    pre = []
    values = []
    report = {}
    for channel, k in enumerate(CHANNELS):
        if k == "CT1":
            row, report["CT1sites"] = ct1(c, eye, t)
            dest, p, v = row.T
            total = sum(
                x["all"].get("T5" + s, 0)
                for x in report["CT1sites"].values()
                for s in "LR"
            )
        else:
            source = np.flatnonzero(np.array(c.types, object) == k)
            j, d, v = contacts(c, source, t)
            on = channel < 4
            valid = np.array([c.types[i].startswith("T4" if on else "T5") for i in t])
            total = int(v[valid[d]].sum())
            keep = valid[d] & (pins[source[j]] >= 0)
            dest, p, v = d[keep], pins[source[j[keep]]], v[keep]
            assert np.all(
                c.sign[source[j[keep]]] == (-1 if k in ["Mi4", "Mi9"] else 1)
            ), k
        assert np.all(p >= 0)
        report[k] = dict(
            total=total,
            used=int(v.sum()),
            fieldUnits=len(np.unique(p)),
            targets=len(np.unique(dest)),
        )
        pre.append(p + eye.n * channel)
        post.append(dest)
        values.append(v)
    M = csr_matrix(
        (
            np.concatenate(values).astype(np.int32),
            (np.concatenate(post), np.concatenate(pre)),
        ),
        shape=(len(t), eye.n * len(CHANNELS)),
    )
    M.sort_indices()
    # This traced T5a has 45 contacts from other cell classes, but no
    # synapse from any of the five T5 input types above. Keep its row
    # and every outgoing weight. Do not synthesize a response or an axis.
    unsupported = c.ids[t[M.sum(axis=1).A1 == 0]].tolist()
    assert unsupported == [152777], unsupported
    report["withoutSelectedInput"] = unsupported
    return M, report


def inputs(c, groups):
    edges = {}
    census = {}
    for src, dst in [
        ("T", "loom"),
        ("T", "LPi"),
        ("LPi", "loom"),
        ("LPi", "T"),
        ("LPi", "LPi"),
    ] + [("loom", k) for k in ["gf", "long", "swerve", "land", "launch"]]:
        a, b, n = contacts(c, groups[src], groups[dst])
        key = src + "_" + dst
        matrix = csr_matrix(
            (n.astype(int), (b, a)), shape=(len(groups[dst]), len(groups[src]))
        )
        matrix.sort_indices()
        assert matrix.nnz == len(a)
        edges[key] = matrix
        totals = Counter()
        for i, j, w in zip(a, b, n):
            totals[c.types[groups[src][i]] + ">" + c.types[groups[dst][j]]] += int(w)
        census[key] = dict(
            pairs=len(n), contacts=int(n.sum()), table=dict(sorted(totals.items()))
        )
    return edges, census


def centres(s, coordinates):
    n = s.sum(1).A1
    return (s @ coordinates) / np.maximum(1, n[:, None]), n


def summary(c, eye, g, A, B):
    t = g["T"]
    o = g["loom"]
    k = np.array([MOTION.index(c.types[i]) for i in t])
    name = np.array([c.types[i] for i in o])
    nominal = np.array([[1, 0], [-1, 0], [0, 1], [0, -1]])
    U = eye.n

    def m(j):
        return A[:, U * j : U * (j + 1)]

    core = m(0) + m(4) + m(5)
    location, num = centres(core, eye.hv)
    uv = normalize(core @ eye.unit)
    out = {
        "withoutAnchor": c.ids[t[num == 0]].tolist(),
        "offsets": {},
        "lobula": {},
        "gradient": {},
    }
    for q in [1, 2, 7, 8]:
        xy, n = centres(m(q), eye.hv)
        table = {}
        for r in range(4):
            kept = (k == r + (4 if q > 3 else 0)) & (n > 0) & (num > 0)
            delta = xy[kept] - location[kept]
            score = (delta @ nominal[r]) * (1 if q in [1, 8] else -1)
            table["abcd"[r]] = dict(
                n=len(delta),
                median=np.median(delta, axis=0).round(6).tolist(),
                positive=int((score > 0).sum()),
                reversed=int((score < 0).sum()),
                equal=int((score == 0).sum()),
            )
        out["offsets"][CHANNELS[q]] = table
    M = B["T_loom"].multiply((num > 0)[None, :]).tocsr()
    v, n = centres(M, location)
    field = normalize(M @ uv)
    az = angles(field)
    for neuron in sorted(set(name)):
        select = name == neuron
        arms = {}
        passed = select & (n > 0)
        for j, letter in enumerate("abcd"):
            arm = M[:, k % 4 == j]
            z, w = centres(arm, location[k % 4 == j])
            valid = select & (w > 0)
            dv = z[valid] - v[valid]
            along = dv @ nominal[j]
            arms[letter] = dict(
                n=len(dv),
                contacts=int(w[valid].sum()),
                median=np.median(dv, axis=0).round(5).tolist(),
                outward=int((along > 0).sum()),
            )
            passed &= (w > 0) & (((z - v) @ nominal[j]) > 0)
        out["lobula"][neuron] = dict(
            total=int(select.sum()),
            allFour=int(passed.sum()),
            arms=arms,
            unmapped=int((select & (n == 0)).sum()),
        )
    gf = B["loom_gf"].sum(0).A1
    for s in "LR":
        idx = (name == "LPLC2") & np.array([c.names[i][-1] == s for i in o]) & (n > 0)
        z = az[idx, 1]
        table = {}
        for key, values in [
            ("GF", gf[idx]),
            ("up", M[idx][:, k % 4 == 2].sum(1).A1),
            ("down", M[idx][:, k % 4 == 3].sum(1).A1),
        ]:
            table[key] = dict(
                rho=round(float(spearmanr(z, values).statistic), 6),
                median=round(float(np.median(values)), 3),
                above=float(np.median(values[z > 0])),
                below=float(np.median(values[z < 0])),
            )
        out["gradient"][s] = dict(n=len(z), **table)
    return out, uv, az


def build():
    c = Cells()
    eye = Eye()
    g = registered(c)
    pins, raw = position(c, eye)
    A, meta = afferents(c, eye, g["T"], pins)
    B, tables = inputs(c, g)
    evidence, axis, az = summary(c, eye, g, A, B)
    payload = dict(eye=eye.unit, side=eye.lr, direction=axis, centres=az)
    for key, idx in g.items():
        payload[key] = idx
        payload[key + "Type"] = np.array([c.types[i] for i in idx])
        payload[key + "Side"] = np.array([c.names[i][-1] for i in idx])
        payload[key + "Body"] = c.ids[idx]
    for key, m in {"afferent": A, **B}.items():
        payload[key + "Ptr"] = m.indptr.astype("<u4")
        payload[key + "Pre"] = m.indices.astype("<u2")
        payload[key + "Count"] = m.data.astype("<u2")
        assert m.indices.max() < 65536 and m.data.max() < 65536 and m.data.min() > 0
    sha = hashlib.sha256()
    for key, data in sorted(payload.items()):
        sha.update(key.encode() + np.ascontiguousarray(data).tobytes())
    np.savez(cache / "motion.npz", **payload)
    rec = {
        "source": raw,
        "channels": meta,
        "layers": tables,
        "geometry": evidence,
        "hash": sha.hexdigest(),
    }
    save("anatomy.json", rec)
    print("geometry", evidence["lobula"]["LPLC2"], evidence["gradient"])
    print("afferent", A.nnz, A.sum(), A.data.max(), "CT1", meta["CT1sites"])
    print("T5 no anchor", evidence["withoutAnchor"])


if __name__ == "__main__":
    build()
