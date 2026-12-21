"""Follow each flight initiated by 150s without replacing a censored observation."""
from pathlib import Path
from statistics import median
from validation_report import read, write, score, qualify
import sys, hashlib, json

base = Path(__file__).resolve().parents[1]
folder = base / "results/night/warm"
h = hashlib.sha256()
for p in ["TAIL.md", "tail.mjs", "strong.mjs"]:
    h.update((base / "dimming" / p).read_bytes())
partial = "--partial" in sys.argv
summary = {}
lines = [
    "# 截止时仍在飞行的个体后来怎样着陆",
    "",
    "[延长方案](../../../dimming/TAIL.md) · [150 秒结论](README.md) · [每个起点](tail-scores.json)",
    "",
    "全部 36 场从零时重新运行，前 150 秒的轨迹和已完成接地逐点比对，随后继续观察 60 秒。以下只把第 150 秒前已确认的起飞计入首批。新增的飞行不进入首批分母。",
    "",
    "| 条件 | 首批离地 | 已着陆 | 延长后落地 | 仍未着陆 | 后续落地伸足兼减速 | 后续落地超 100 mm/s | 后续最高末速 | 首批累计超 100 mm/s | 另有新离地 | 210 秒仍飞 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
detail = [
    "",
    "| 处理 | 种子 | 阵风 | 原截止时已飞 s | 后续落地时刻 s | 末速 mm/s | 伸足并减速 | 随后承重复飞 |",
    "|---|---:|---|---:|---:|---:|---|---|",
]
for k, label in [("base", "原始"), ("noRoot", "仅撤翼根因子"), ("both", "两项均撤")]:
    f = folder / f"tail-{k}.json"
    if partial and not f.exists():
        continue
    d = read(f)
    orig = read(folder / f"28.3-{k}.json")
    assert (
        d["mode"] == k
        and d["version"] == h.hexdigest()
        and d["original"] == orig["version"]
        and (partial or len(d["rows"]) == 12)
    )
    stats = []
    for i, r in enumerate(d["rows"]):
        q = orig["cases"][i]
        before = orig["rows"][i]
        ref = before["events"]
        trial = {**r, "trace": before["trace"] + r["tail"]}
        observed = score({**q, "seconds": 210}, trial, bounds=(152, 132, 138))
        e = r["events"]
        for j, t in enumerate(ref):
            assert t["start"] == e[j]["start"]
            if t["touch"] is not None:
                assert t == e[j]
        carried = before["started"] - before["landed"]
        assert carried in [0, 1]
        later = None
        if carried:
            j = len(ref) - 1
            a = e[j]
            later = dict(
                start=a["start"], touch=a["touch"], hit=None, safe=False, repeat=False
            )
            if a["touch"] is not None:
                assert 150 < a["touch"] <= 210
                later.update(
                    hit=a["impact"],
                    safe=bool(qualify(a)),
                    repeat=len(e) > j + 1 and e[j + 1]["precedingSupport"] >= 0.08,
                )
            fmt = lambda x: "—" if x is None else f"{x:.2f}"
            detail.append(
                f"| {label} | {q['seed']} | {q['gust']} | {150-a['start']:.2f} | {fmt(later['touch'])} | {fmt(later['hit'])} | {'是'if later['safe']else '否'} | {'是'if later['repeat']else '否'} |"
            )
        stats.append(
            dict(
                seed=q["seed"],
                gust=q["gust"],
                first=len(ref),
                land=before["landed"],
                later=later,
                fast=sum(
                    x["touch"] is not None and x["impact"] > 100 for x in e[: len(ref)]
                ),
                added=len(e) - len(ref),
                open=observed["unfinished"],
            )
        )
    summary[k] = stats
    ended = [s["later"] for s in stats if s["later"] and s["later"]["hit"] is not None]
    total = lambda name: sum(s[name] for s in stats)
    peak = max((r["hit"] for r in ended), default=0)
    print(k, len(stats), len(ended), total("fast"))
    lines.append(
        f"| [{label}]({f.name}) | {total('first')} | {total('land')} | {len(ended)} | {total('first')-total('land')-len(ended)} | {sum(v['safe'] for v in ended)} | {sum(v['hit']>100 for v in ended)} | {peak:.2f} | {total('fast')} | {total('added')} | {total('open')} |"
    )
if partial:
    sys.exit()
lines += ["", "210 秒仍在飞行也可能是延长后新起飞的个体。以下仅列原截止时未完结的飞行。原先对未完成次数的判定不改变。", *detail]
write(folder / "tail.md", "\n".join(lines) + "\n")
write(folder / "tail-scores.json", json.dumps(summary, indent=2) + "\n")
