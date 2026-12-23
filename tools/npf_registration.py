"""Cross-modal, blind anatomical test using registered SS45730 stacks."""
import numpy as np, csv, json, io, hashlib, sys, os
from collections import defaultdict
from identity_stacks import volume, score
from npf_skeleton import disk, work, keys
from npf_areas import folder, save, writefile


def bank(rows, prefix):
    # A disk-backed, segmented sparse array. Avoid retaining more than one
    # field and a few hundred thousand cable positions in the scoring loop.
    lengths = np.array([q["bins"] for q in rows])
    offsets = np.cumsum(np.r_[0, lengths])
    count = int(offsets[-1])
    idx = np.memmap(
        work / (prefix + ".ids"), mode="w+", dtype=np.int32, shape=(2, count)
    )
    val = np.memmap(
        work / (prefix + ".weights"), mode="w+", dtype=np.float32, shape=count
    )
    for i, r in enumerate(rows):
        p = disk / (str(r["body"]) + ".npz")
        with np.load(p) as q:
            assert str(q["sha"]) == r["sha"]
            x, y, z = q["loc"].astype("i4").T
            sl = slice(offsets[i], offsets[i + 1])
            idx[0, sl] = x + 303 * (y + 142 * z)
            idx[1, sl] = x + 303 * (y + 142 * (86 - z))
            val[sl] = q["w"]
            assert abs(float(val[sl].sum()) - 1) < 1e-5
    print("bank", len(rows), count, flush=True)

    def evaluate(field):
        s = []
        i = 0
        while i < len(rows):
            j = max(i + 1, np.searchsorted(offsets, offsets[i] + 220000) - 1)
            j = min(j, len(rows))
            sl = slice(offsets[i], offsets[j])
            group = offsets[i:j] - offsets[i]
            result = np.array([score(field, (x[sl], val[sl], group)) for x in idx])
            s.append(result.transpose(1, 0, 2))
            i = j
        return np.concatenate(s)

    return evaluate


def evaluate_group(rows, x):
    m = defaultdict(list)
    for i, r in enumerate(rows):
        m[r["type"]].append(i)
    groups = {k: np.mean(x[a], 0).round(6).tolist() for k, a in m.items()}
    order = sorted(groups, key=lambda k: -groups[k][0][1])
    return dict(
        best=order[:20],
        native=sorted(groups, key=lambda k: -groups[k][0][0])[:20],
        flipped=sorted(groups, key=lambda k: -groups[k][1][1])[:20],
        scores={k: groups[k] for k in order},
    )


def main():
    wide = "--wide" in sys.argv
    prefix = "region" if wide else "anchors"
    rows = [r for r in json.loads((folder / keys(wide)).read_text()) if r["bins"]]
    evaluate = bank(rows, prefix)
    files = json.loads((folder / "stacks.json").read_text())
    data = []
    ranks = []
    interim = work / (prefix + "_partial")
    interim.mkdir(exist_ok=True)
    sig = hashlib.sha256(
        (folder / keys(wide)).read_bytes() + open(__file__, "rb").read()
    ).hexdigest()[:12]
    for sample in files:
        p = work / os.path.basename(sample["key"])
        with open(p, "rb") as f:
            assert hashlib.file_digest(f, "sha256").hexdigest() == sample["sha256"]
        parts = []
        for channel in sample["channels"]:
            path = interim / (
                sig + "-" + sample["sha256"] + "-" + str(channel) + ".npy"
            )
            if "--resume" in sys.argv and path.is_file():
                v = np.load(path)
            else:
                v = evaluate(volume(p, channel))
                np.save(path, v, allow_pickle=False)
            assert v.shape == (len(rows), 2, 2) and np.all(np.isfinite(v))
            parts.append(v)
            ranks.append(
                dict(
                    sample=sample["slide"],
                    sex=sample["sex"],
                    power=sample["power"],
                    channel=channel,
                    centred=[rows[i]["body"] for i in np.argsort(-v[:, 0, 0])[:18]],
                    translated=[rows[i]["body"] for i in np.argsort(-v[:, 0, 1])[:18]],
                )
            )
        z = np.max(parts, axis=0)
        data.append(z)
        print(
            sample["slide"],
            sample["sex"],
            sample["power"],
            [
                (rows[i]["type"], rows[i]["body"], z[i, 0, 1])
                for i in np.argsort(-z[:, 0, 1])[:4]
            ],
            flush=True,
        )
    result = {}
    stream = io.StringIO()
    out = csv.writer(stream, lineterminator="\n")
    out.writerow(
        [
            "body",
            "type",
            "specimens",
            "centred",
            "translated",
            "reflected",
            "reflectedTranslated",
        ]
    )
    for tag, mask in [
        ("all20", lambda v: v["power"] == "20x"),
        ("male", lambda v: v["sex"] == "m"),
        ("female20", lambda v: v["power"] == "20x" and v["sex"] == "f"),
        ("repeat63", lambda v: v["power"] == "63x"),
    ]:
        x = np.mean([v for v, d in zip(data, files) if mask(d)], 0)
        result[tag] = evaluate_group(rows, x)
        print(tag, result[tag]["best"][:5], result[tag]["native"][:5], flush=True)
        for i, r in enumerate(rows):
            out.writerow([r["body"], r["type"], tag, *x[i].round(6).flatten().tolist()])
    writefile(prefix + ".csv", stream.getvalue())
    save(prefix + "_channel.json", ranks)
    save(prefix + "_rank.json", result)


if __name__ == "__main__":
    main()
