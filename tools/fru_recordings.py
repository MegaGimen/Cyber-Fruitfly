"""Read spike times directly from the public frulhns package. Evaluate the
published and actual-count tests separately. No stimulus is tuned here."""
from pathlib import Path
from collections import Counter
import hashlib, os, sys, json
import rdata
import requests
import numpy as np
from scipy.stats import binom, false_discovery_control

ref = "b34e53240c3cd0c378868504a781754c8a018ff3"
sha = {
    "allspikes.rda": "c54c0e01bcfaf240e70dcb122373cb840931f484365a542befc8723a38c57133",
    "asr.rda": "89730879b22060eec7c0bd2c0f39fa47fede6dcfa225b6cbb1ac52fe1d7d08f7",
    "fixedUseful.rda": "e0765c408cd0224dd7cf91184aab3724acf06165d8ece211d8be5f300c9a8bbf",
}
work = Path(os.getenv("CYBER_FRU", "/tmp/cyber-frulhns"))
dest = Path(__file__).resolve().parents[1] / "results/unified/central"


def read(k):
    work.mkdir(exist_ok=True, parents=True)
    p = work / k
    if not p.exists():
        z = requests.get(
            f"https://raw.githubusercontent.com/jefferis/frulhns/{ref}/data/{k}",
            timeout=50,
        )
        z.raise_for_status()
        assert hashlib.sha256(z.content).hexdigest() == sha[k]
        p.write_bytes(z.content)
    assert hashlib.sha256(p.read_bytes()).hexdigest() == sha[k]
    if k != "allspikes.rda":
        return rdata.read_rda(p)[p.stem]
    # Preserve sweep metadata. A missing sweep and a sweep with no spikes
    # have different representations in Igor's export.
    constructors = dict(
        rdata.conversion.DEFAULT_CLASS_MAP, spiketimes=lambda v, att: (v, att)
    )
    return rdata.conversion.convert(
        rdata.parser.parse_file(p), constructor_dict=constructors
    )[p.stem]


def extract(sweeps, meta, preferred):
    channels = meta["oddconf"]
    index = np.flatnonzero(channels.odour == "cVA").item()
    assert list(meta["stimRange"]) == [2000, 2500]
    # Reconstructed control channel convention, verified sweep-for-sweep
    # against both columns of the independent summary file.
    for channel in [preferred, 21, 33, 25]:
        match = np.flatnonzero(
            (channels.chan == channel) & channels.odour.isin(["ctr", "oil"])
        )
        if len(match):
            break
    assert len(match)
    control = match[0]
    counts = []
    rate = []
    baseline = []
    for frame in sweeps.values():
        samples = frame.to_numpy(dtype=float, na_value=np.nan)
        col = []
        for j in (control, index):
            t = samples[samples[:, 1] == j, 0]
            col.append(float(((t > 2150) & (t < 2650)).sum()) if t.size else np.nan)
        counts.append(col)
        if not t.size:
            continue
        base = ((t > 0) & (t < 2000)).sum() * 0.5
        baseline.append(base)
        rate.append(
            [5 * ((t > w) & (t < w + 200)).sum() - base for w in range(2150, 3150, 200)]
        )
    return (
        np.array(counts),
        int(channel),
        np.mean(rate, axis=0),
        float(np.mean(baseline)),
    )


def paired(counts):
    b, v = np.nansum(counts[:4], axis=0)
    m, n = np.isfinite(counts[:4]).sum(axis=0)
    assert n > 0 and m > 0
    return [
        binom.sf(v * 2 - 1, 2 * (b + v), 0.5),
        binom.sf(v - 1, b + v, 0.5),
        binom.sf(v - 1, b + v, n / (n + m)),
    ]


def stats(rows):
    z = {}
    for col in ["author", "count", "exposure", "all"]:
        subset = [v for v in rows if col == "all" or v[col] < 0.01]
        rates = np.array([v["bins"] for v in subset])
        z[col] = dict(
            n=len(subset),
            meanHz=round(float(np.mean([v["delta"] for v in subset])), 6),
            medianPeak=round(float(np.median(rates.max(axis=1))), 6),
            meanProfile=np.mean(rates, axis=0).round(6).tolist(),
        )
    return z


def main():
    records = read("allspikes.rda")
    summary = read("asr.rda")
    chosen = read("fixedUseful.rda")
    assert (
        len(records) == 288
        and set(chosen.index) == set(summary)
        and len(summary) == 254
    )
    channels = Counter()
    p = []
    examples = []
    total = np.zeros(2, int)
    unequal = 0
    for k, cell in chosen.iterrows():
        counts, c, bins, base = extract(*records[k], cell.PreferredBlank)
        channels[c] += 1
        rates = summary[k]
        assert list(rates.coords["dim_1"].values[:2]) == ["blank", "cVA"]
        np.testing.assert_array_equal(2 * counts, rates.to_numpy()[:, :2])
        total += np.isfinite(counts).sum(0)
        unequal += int(np.diff(np.isfinite(counts[:4]).sum(0)).item() != 0)
        if (
            cell.cluster == "aSP-f"
            and cell.sex == "male"
            and cell.shortGenotype in ("fru", "JK1029", "JK56", "Or67d")
        ):
            delta = float(np.diff(np.nanmean(counts, axis=0)).item() * 2)
            examples.append(
                dict(
                    row=len(p),
                    id=k,
                    genotype=cell.shortGenotype,
                    control=c,
                    windows=np.isfinite(counts).sum(0).tolist(),
                    first4=np.nansum(counts[:4], axis=0).astype(int).tolist(),
                    delta=round(delta, 7),
                    baseline=round(base, 7),
                    bins=bins.round(7).tolist(),
                )
            )
        p.append(paired(counts))
    p = np.array(p)
    q = false_discovery_control(p, axis=0)
    for v in examples:
        a, b, c = q[v["row"]]
        v.update(author=a, count=b, exposure=c)
    for a, k in ((p[:, 0], "pval.cVA"), (q[:, 0], "pval.cVA.fdr")):
        np.testing.assert_allclose(
            a, chosen[k].to_numpy(dtype=float), rtol=1e-11, atol=1e-30
        )
    assert np.array_equal(q[:, 0] < 0.01, chosen["resp.cVA"].to_numpy())
    results = dict(
        ref=ref,
        sha=sha,
        correction=len(p),
        channels=channels,
        valid=total.tolist(),
        unequal=unequal,
        groups={},
        rows=examples,
    )
    for tag in ("normal", "Or67d"):
        subset = [r for r in examples if (r["genotype"] == "Or67d") == (tag == "Or67d")]
        results["groups"][tag] = dict(total=len(subset), estimates=stats(subset))
    assert (
        results["groups"]["normal"]["total"] == 37
        and results["groups"]["normal"]["estimates"]["author"]["n"] == 20
    )
    print(total, channels, unequal, results["groups"], flush=True)
    out = dest / "recordings.json"
    s = json.dumps(results, indent=2, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert s == out.read_text()
    else:
        out.write_text(s)


if __name__ == "__main__":
    main()
