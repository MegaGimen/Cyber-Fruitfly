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


def make_record(path, expected=None):
    data = path.read_bytes()
    if expected:
        assert sha256(data).hexdigest() == expected
    d = json.loads(data)
    assert d["status"] == "finished"
    cfg = d["cfg"]
    ident = d["id"]
    group = "development" if ident.startswith("develop-") else cfg["control"]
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
    # The first completed normal release is shown even when it failed.
    default = next(
        (r["id"] for r in records if r["group"] == "normal"),
        next(r["id"] for r in records if r["group"] == "development"),
    )
    manifest = dict(
        records=records,
        default=default,
        groups=cache["groups"],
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
        "registered trials plus three development records",
    )


if __name__ == "__main__":
    build()
