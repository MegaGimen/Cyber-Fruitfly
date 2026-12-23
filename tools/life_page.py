"""Publish only terminal records. Transit samples are measured, never interpolated."""
from pathlib import Path
from hashlib import sha256
import json, sys

base = Path(__file__).resolve().parents[1]
site = base / "docs"
src = base / "observe/life"
target = site / "life"
target.mkdir(exist_ok=True)
cohort = base / "results/cohort"
cache = json.loads((cohort / "index.json").read_text())
lock = json.loads((cohort / "frozen.json").read_text())
columns = "sec light T RH x y z e w ak i itp hunger mn NPFR awake capacity speed consumed drank dist slept flights collisions bodyTemp bodyRH crop alive".split()


def compact(t):
    return json.dumps(t, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def export(f, text):
    if "--check" in sys.argv:
        assert f.read_text() == text, f.name
    elif not f.exists() or f.read_text() != text:
        f.write_text(text)


def make_record(path, expected=None, supplement=None, series="floor"):
    data = path.read_bytes()
    if expected:
        assert sha256(data).hexdigest() == expected
    d = json.loads(data)
    if series in {"v2", "v3"}:
        assert d["status"] == "finished"
        d["state"] = d["final"]
        d["meta"] = {k: d[k] for k in ("seconds", "peakKiB")}
        d["id"] = series + "-" + d["id"]
    elif series == "follow":
        ref = json.loads((path.parent / "3-01-normal.json").read_bytes())
        assert ref["signature"] == d["signature"] and d["from"] in [0, 41]
        d["cfg"] = ref["cfg"]
        d["state"] = d["final"]
        d["meta"] = dict(seconds=d["elapsed"], peakKiB=d["peak"])
        d["id"] = path.stem
    elif series == "antenna":
        assert d["grade"] and d["terminal"] and d["id"] == supplement["id"]
        d["state"] = d["final"]
    else:
        assert d["status"] == "finished"
    if supplement:
        if series != "antenna":
            assert (
                d["version"]
                == {"floor": "floor1", "room": "room100", "half": "akh-half"}[series]
            )
            assert d["id"] == supplement["id"]
            d["state"] = d["final"]
            d["trace"] = d["book"]["trace"]
        d["cfg"] = supplement["cfg"]
        d["meta"] = {k: d[k] for k in ("seconds", "peakKiB")}
        d["id"] = "life-" + series + "-" + str(d["cfg"]["layout"])
    cfg = d["cfg"]
    ident = d["id"]
    group = "development" if ident.startswith("develop-") else cfg["control"]
    if supplement:
        group = "pressure" if series == "floor" else series
    if series == "follow":
        group = "follow"
    if series in {"v2", "v3"}:
        group = series + "-" + group
    animals = []
    for j, a in enumerate(d["state"]["flies"]):
        samples = []
        for x in d["trace"]:
            b = x["flies"][j]
            row = [x["second"], x["light"], x["temperature"], x["humidity"]]
            row.extend(b.get(k) for k in columns[4:])
            assert len(row) == len(columns)
            samples.append([round(v, 6) if type(v) is float else v for v in row])
        assert samples[0][0] == 0 and samples[-1][0] == round(
            d["state"]["ms"] / 1000, 6
        )
        for k, meters in [("consumed", "foodNL"), ("drank", "waterNL")]:
            assert abs(samples[-1][columns.index(k)] - a[meters]) < 1e-5
        entries = []
        for key, kind in [("foodMeals", "food"), ("waterMeals", "water")]:
            for info in a[key]:
                entries.append(
                    dict(kind=kind, at=info["start"], end=info["last"], nl=info["nL"])
                )
        entries.sort(key=lambda e: e["at"])
        assert sum(x["nl"] >= 1 and x["kind"] == "food" for x in entries) == a["meals"]
        g = (d.get("grade") or [{}] * len(cfg["flies"]))[j]
        animals.append(
            dict(
                samples=samples,
                entries=entries,
                death=a["death"],
                at=a["failedAt"],
                meals=a["meals"],
                drinks=a["drinks"],
                errors=g.get("errors", []),
                passed=g.get("success", None),
            )
        )
    packed = dict(
        id=ident,
        columns=columns,
        group=group,
        seed=cfg["seed"],
        environment=cfg["env"],
        events=cfg["events"],
        boxes=cfg["boxes"],
        stock=[x["stock"] for x in d["trace"]],
        sources=cfg["food"],
        animals=animals,
        seconds=d["meta"]["seconds"],
        peak=d["meta"]["peakKiB"],
        steps=d["state"]["steps"],
        error=d["state"]["maxError"],
    )
    if series == "room":
        packed["limits"] = dict(x=152, y=132, z=138)
        for a in animals:
            for row in a["samples"]:
                assert all(
                    abs(row[columns.index(k)]) <= v + 1e-5
                    for k, v in packed["limits"].items()
                )
    payload = compact(packed) + "\n"
    export(target / (ident + ".json"), payload)
    return dict(
        id=ident,
        group=group,
        layout=cfg.get("layout", 0),
        count=len(animals),
        source=path.relative_to(base).as_posix(),
        hash=sha256(payload.encode()).hexdigest()[:12],
        seed=cfg["seed"],
    )


def build():
    records = []
    for row in cache["runs"]:
        if row["status"] == "finished":
            records.append(make_record(cohort / (row["id"] + ".json"), row["sha256"]))
    for variant in ["0d53399e", "a8a2a243", "918e5252"]:
        records.append(
            make_record(
                base
                / (
                    "results/habitat/development/develop-119531-normal-"
                    + variant
                    + ".json"
                )
            )
        )
    additional = 0
    for series, subdir in [
        ("floor", "floor1/days"),
        ("room", "room100/days"),
        ("half", "akh-half/days"),
        ("antenna", "antenna"),
    ]:
        extra = base / "results/night" / subdir
        audit = extra / ("pairs.json" if series == "antenna" else "summary.json")
        if not audit.exists():
            continue
        report = json.loads(audit.read_bytes())
        completed = (
            set(report) if series == "antenna" else {r["id"] for r in report["rows"]}
        )
        for spec in json.loads((base / "night/freeze.json").read_bytes())["crossing"]:
            if spec["id"] in completed:
                records.append(
                    make_record(
                        extra / (spec["id"] + ".json"), supplement=spec, series=series
                    )
                )
                additional += 1
    assert len(records) == len(cache["runs"]) + 3 + additional
    v2 = base / "results/survival2"
    revisions = {}
    for series, directory in [("v2", v2), ("v3", base / "results/survival3")]:
        source = json.loads((directory / "index.json").read_bytes())
        frozen = json.loads((directory / "frozen.json").read_bytes())
        assert source["revision"] == frozen["revision"]
        done = 0
        for v in source["runs"]:
            if v["status"] == "finished":
                records.append(
                    make_record(
                        directory / (v["id"] + ".json"), v["sha256"], series=series
                    )
                )
                done += 1
        revisions[series] = dict(
            count=done,
            revision=source["revision"][:10],
            groups=[
                dict(layout=a["layout"], pass_count=a["pass"], records=a["records"])
                for a in source["groups"]
            ],
        )
    for cut in [41, 0]:
        records.append(make_record(v2 / f"follow-{cut}.json", series="follow"))
        additional += 1
    assert len({r["id"] for r in records}) == len(records)
    # The first completed normal release is shown even when it failed.
    default = next(
        (r["id"] for r in records if r["group"] == "normal"),
        next(r["id"] for r in records if r["group"] == "development"),
    )
    manifest = dict(
        records=records,
        default=default,
        groups=cache["groups"],
        second=revisions["v2"],
        third=revisions["v3"],
        complete=cache["complete"],
        passed=cache["passed"],
        count=len(cache["runs"]),
        total=len(lock["cases"]),
        revision=cache["commit"][:7],
    )
    doc = (
        (src / "index.html")
        .read_text()
        .replace("/*STYLE*/", (src / "style.css").read_text())
        .replace("/*MANIFEST*/", compact(manifest))
        .replace("/*APP*/", (src / "viewer.mjs").read_text())
    )
    export(site / "life.html", doc)
    print(
        "Audited",
        len(records),
        "life histories:",
        len(cache["runs"]),
        "first series,",
        revisions["v2"]["count"],
        "second series,",
        revisions["v3"]["count"],
        "third series, three development records and",
        additional,
        "supplementary runs",
    )


if __name__ == "__main__":
    build()
