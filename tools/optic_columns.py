"""Register photoreceptors to MaleCNS optic columns, before inspecting behaviour."""
import csv, hashlib, io, json, sys
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from optic_source import Cells, cache, write, sheet
from malecns_sites import bundle, decode, info, mmh3

regions = info["properties"][6]["enum_labels"]
assert regions[47:49] == ["ME(L)", "ME(R)"]
assert (
    info["properties"][7]["id"] == "optic_column"
    and info["properties"][7]["type"] == "uint16"
)
sharding = next(a for a in info["relationships"] if a["id"] == "body_pre")["sharding"]


def shard(body):
    n = mmh3.hash64(
        (body >> sharding["preshift_bits"]).to_bytes(8, "little"),
        x64arch=False,
        signed=False,
    )[0]
    return (n >> sharding["minishard_bits"]) & ((1 << sharding["shard_bits"]) - 1)


def optic_sites(body, no_edges):
    try:
        buf = bundle("pre", body)
    except AssertionError as e:
        # Only the explicit absent-key assertion in bundle() can be accepted.
        # HTTP failures, corrupt unpacking and any disagreement with the CSR are fatal.
        if not no_edges or e.args != (body,):
            raise
        return None
    rec = decode("pre", body, buf)
    n = len(rec["id"])
    words = np.frombuffer(buf, "<u4", count=n * 16, offset=8).reshape(n, 16)
    col = words[:, 12] >> 16
    roi = rec["roi"]
    mask = ((roi == 47) | (roi == 48)) & (col > 0)
    labels = roi[mask].astype(np.int64) * 10000 + col[mask]
    keys, counts = np.unique(labels, return_counts=True)
    return (
        n,
        hashlib.sha256(buf).hexdigest(),
        sorted(zip(keys.tolist(), counts.tolist()), key=lambda kv: (-kv[1], kv[0])),
    )


def raw_sites(c):
    groups = defaultdict(list)
    for i, t in enumerate(c.types):
        if (
            t == "L3"
            or (t or "").startswith(("R7", "R8"))
            or (t in ("L1", "L2", "Mi1") and i % 10 == 0)
            or (t in ("L1", "L2") and not np.isfinite(c.xy[i]).all())
        ):
            groups[shard(int(c.ids[i]))].append(i)

    def one(todo):
        return {i: optic_sites(int(c.ids[i]), c.ptr[i] == c.ptr[i + 1]) for i in todo}

    out = {}
    with ThreadPoolExecutor(max_workers=2) as pool:
        for j, q in enumerate(pool.map(one, groups.values())):
            out.update(q)
            if not j % 100:
                print("reading", j, len(groups), len(out), flush=True)
    return out


def discrepancy(c, side):
    header, *rows = sheet(
        "ME_" + ("L_" if side == "L" else "") + "columnar-cells_location.xlsx"
    )
    summary = {
        "rows": len(rows),
        "columns": len(set(r[:2] for r in rows)),
        "assigned": {},
    }
    for kind in ["L1", "L2", "L3", "Mi1"]:
        if kind not in header:
            continue
        keys = defaultdict(set)
        for r in rows:
            v = r[header.index(kind)]
            if v:
                keys[v].add(r[:2])
        delta = Counter()
        for body, choices in keys.items():
            if body not in c.index:
                delta["not_traced"] += 1
                continue
            i = c.index[body]
            if not np.isfinite(c.xy[i]).all():
                delta["unassigned"] += 1
                continue
            offsets = [tuple((c.xy[i] - v).astype(int)) for v in choices]
            a, b = min(
                offsets, key=lambda e: max(abs(e[0]), abs(e[1]), abs(e[0] - e[1]))
            )
            delta[str(max(abs(a), abs(b), abs(a - b)))] += 1
        summary["assigned"][kind] = {
            "bodies": len(keys),
            "difference": dict(sorted(delta.items())),
        }
    return summary


def build():
    c = Cells()
    report = {"spreadsheets": {s: discrepancy(c, s) for s in "RL"}}
    raw = raw_sites(c)
    h = hashlib.sha256()
    notes = defaultdict(Counter)
    positions = {}
    lamina = ("L1", "L2", "L3")
    missing = []
    validator = defaultdict(Counter)
    for i in sorted(raw):
        v = raw[i]
        name = c.names[i]
        r = notes[name]
        r["sampled"] += 1
        if v is None:
            r["missingPreNoOutput"] += 1
            missing.append(int(c.ids[i]))
            continue
        h.update(f"{i} {c.ids[i]} {v[1]}\n".encode())
        _, _, votes = v
        if not votes:
            r["noMEColumn"] += 1
            continue
        label, weight = votes[0]
        if len(votes) > 1 and votes[1][1] == weight:
            r["tied"] += 1
            continue
        code, y = divmod(label, 100)
        roi, x = divmod(code, 100)
        side = regions[roi][-2]
        if side != name[-1]:
            r["opposite"] += 1
            continue
        if np.isfinite(c.xy[i]).all():
            assert c.types[i] in ("L1", "L2", "L3", "Mi1")
            delta = (c.xy[i] - [x, y]).astype(int)
            validator[name][
                str(max(abs(delta[0]), abs(delta[1]), abs(delta[0] - delta[1])))
            ] += 1
        positions[i] = (x, y, weight, sum(t[1] for t in votes))
        r["withPeak"] += 1
    report["bundleCount"] = len(raw)
    report["bundleHash"] = h.hexdigest()
    report["missingPreNoOutput"] = missing
    report["sites"] = dict(sorted(notes.items()))
    report["validation"] = {
        k: dict(sorted(v.items())) for k, v in sorted(validator.items())
    }
    table = {}
    # The local v1.0 column labels remain authoritative. A site peak is used
    # only when v1.0 did not assign a position. No extrapolation from behaviour.
    for i, t in enumerate(c.types):
        if t not in lamina and not (t or "").startswith(("R7", "R8")):
            continue
        x, y, v, u = positions.get(i, (None, None, 0, 0))
        named = np.isfinite(c.xy[i]).all()
        method = "ME_pre" if x is not None else "unlocated"
        if named:
            x, y = map(int, c.xy[i])
            method = "assigned"
        table[i] = (method, x, y, v, u)
    n = defaultdict(Counter)
    for i, t in enumerate(c.types):
        if t != "R1-R6":
            continue
        name = c.names[i]
        cols = Counter()
        dest, fiber = c.out(i)
        for j, w in zip(dest, fiber):
            if c.types[j] not in lamina:
                continue
            n[name][c.types[j] + "_contacts"] += int(w)
            _, a, b, _, _ = table[j]
            if a is not None and c.names[j][-1] == name[-1]:
                cols[a, b] += int(w)
        if not cols or (
            len(cols) > 1 and cols.most_common(2)[0][1] == cols.most_common(2)[1][1]
        ):
            table[i] = ("no_L_peak", None, None, 0, sum(cols.values()))
        else:
            (a, b), votes = cols.most_common(1)[0]
            table[i] = ("L_post", a, b, votes, sum(cols.values()))
    report["R1to6"] = dict(sorted(n.items()))
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(
        [
            "index",
            "bodyId",
            "instance",
            "registration",
            "hex1",
            "hex2",
            "votes",
            "total",
            "edges",
        ]
    )
    census = defaultdict(Counter)
    cols = defaultdict(set)
    for i, (method, x, y, v, u) in sorted(table.items()):
        name = c.names[i]
        census[name][method] += 1
        if x is not None:
            cols[name].add((x, y))
        w.writerow([i, c.ids[i], name, method, x, y, v, u, c.ptr[i + 1] - c.ptr[i]])
    report["census"] = {
        k: {**v, "columns": len(cols[k])} for k, v in sorted(census.items())
    }
    report["cells"] = len(table)
    write("columns.csv", buf.getvalue())
    write("columns.json", report)


if __name__ == "__main__":
    build()
