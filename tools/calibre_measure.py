"""Apply the pre-existing PN to lateral-horn unitary potential relation, blind to movement."""
from calibre_source import base, store, select, dest, load
from statistics import mean, median
from collections import Counter
import gzip, io, sys, json, hashlib, math, re, struct
import numpy as np


def surface(body, fine):
    p = dest(body, fine)
    if not p.is_file():
        raise FileNotFoundError("Run tools/calibre_source.py first")
    buf = gzip.decompress(p.read_bytes())
    if fine:
        assert b"neuclease" in buf[:90] and b'"scale": 3' in buf[:365]
    else:
        assert b"NeuTu" in buf[:80]
    raw = np.loadtxt(io.BytesIO(buf), ndmin=2)
    unit = 0.001 if fine else 0.008
    assert raw.shape[1] == 7 and raw[:, 5].min() >= 0
    ids = np.argsort(raw[:, 0])
    assert np.all(np.diff(raw[ids, 0]) > 0)
    i = np.flatnonzero(raw[:, 6] > 0)
    j = ids[np.searchsorted(raw[ids, 0], raw[i, 6])]
    assert np.array_equal(raw[i, 6], raw[j, 0])
    length = np.linalg.norm(raw[i, 2:5] - raw[j, 2:5], axis=1) * 0.008
    area = round(float(2 * np.pi * (length * raw[i, 5] * unit).sum()), 6)
    return [
        area,
        round(float(length.sum()), 6),
        len(raw),
        len(raw) - len(i),
        hashlib.sha256(buf).hexdigest(),
    ]


def write(file, data):
    txt = (
        json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
        + "\n"
    )
    if "--check" in sys.argv:
        assert file.read_text() == txt, file
    else:
        file.write_text(txt)


def main():
    cohort = select()
    loc = load("sap/slice.json")["cells"]
    ref = load("results/unified/contact/calibration.json")
    fits = load("results/unified/contact/surfaces.json")["ratios"]
    beta = ref["beta"]
    area = [q["size"] for q in ref["reference"].values()]
    lo, hi = min(area), max(area)
    peak = max((math.exp(-k / 200) - math.exp(-k / 50)) / 3 for k in range(1, 1001))
    gain = beta / (0.275 * peak)
    assert abs(peak - load("results/unified/contact/sensitivity.json")["peak"]) < 5e-10
    path = base / "fly-brain/public/data/neurons.bin"
    power = []
    rows = []
    with path.open("rb") as f:
        count, _ = struct.unpack("<II", f.read(8))
        assert count == 165122
        for idx, body, name, extra in cohort:
            i = loc[idx][0]
            f.seek(8 + 8 * i)
            assert struct.unpack("<q", f.read(8))[0] == body
            f.seek(8 + count * 30 + i)
            nt = f.read(1)[0]
            assert nt <= 7
            if nt == 1:
                assert loc[idx][3] == 1
            m = surface(body, False)
            refit = surface(body, True) if extra else None
            s = m[0]
            adj = s / fits["coarse"]["median"]
            ratios = [round(gain / y, 8) if y else None for y in [s, adj]]
            inRange = [lo <= a <= hi for a in [s, adj]]
            power.append([idx, i, body, nt, ratios, inRange])
            rows.append([idx, name, body, m, refit])
            if not (idx % 75):
                print(idx, body, round(s), ratios, flush=True)
    assert len(power) == 549 and sum(t[4] != None for t in rows) == 94
    other = [[q[3][0], q[4][0]] for q in rows if q[4] and q[3][0] * q[4][0] > 0]
    ratios = [a / b for a, b in other]
    corrected = [t * fits["fine"]["median"] / fits["coarse"]["median"] for t in ratios]
    profile = {
        "beta": beta,
        "peak": peak,
        "range": [lo, hi],
        "medians": [fits[k]["median"] for k in ("coarse", "fine")],
        "nPairs": len(other),
        "missing": [q[2] for q in rows if q[3][0] == 0],
        "ratios": [median(ratios), median(corrected)],
        "relativeErrors": [median(abs(x - 1) for x in t) for t in (ratios, corrected)],
    }
    d = base / "results/unified/calibre"
    d.mkdir(exist_ok=True, parents=True)
    write(
        d / "geometry.json",
        {
            "fit": profile,
            "fields": ["areaUm2", "lengthUm", "nodes", "components", "sha256"],
            "rows": rows,
        },
    )
    write(base / "calibre/surface.json", power)
    print(profile)
    print(Counter(q[3] for q in power))
    print(
        "eligible",
        [
            [sum(q[5][k] and loc[q[0]][5] == z for q in power) for k in (0, 1)]
            for z in sorted(set(v[5] for v in loc))
        ],
    )


if __name__ == "__main__":
    main()
