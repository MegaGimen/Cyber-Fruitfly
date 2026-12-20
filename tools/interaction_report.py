"""Join the two controlled series by initial condition, never by success."""
import json, hashlib, sys
from steering_report import old, read, save, out, base, verify, summarize, labels, clean
from ventilation_report import runhash, models
from retinal_report import digest, opts, desc
from screen_transfer import aggregate

folder = out / "combined"
source = hashlib.sha256((runhash(models()) + digest()).encode())
for f in ["INTERACTION.md", "interaction.mjs"]:
    source.update((base / "retinal" / f).read_bytes())
arms = ["intact", "fixed", "slow", "rawSlow", "static", "occluded", "silent", "prior"]
pairs = [(seed, side) for seed in old for side in (1, -1)]
records = {}
controls = {}


def keep(row):
    return {
        **{
            k: row[k]
            for k in ("seed", "side", "form", "arm", "clips", "cpu", "peakKiB")
        },
        "points": [v[:3] for v in row["points"]],
    }


for seed, side in pairs:
    fn = str(seed) + ("-L" if side == 1 else "-R") + ".json"
    w = read(out / "ventilation" / fn)
    t = read(out / "retinal" / fn)
    d = read(folder / fn)
    assert (
        w["source"] == runhash(w["hashes"])
        and t["source"] == digest()
        and d["source"] == source.hexdigest()
    )
    assert d["seed"] == seed and d["side"] == side and d["conditions"] == opts
    for key in ("columns", "reference", "model", "channels", "settings", "state"):
        assert d[key] == t[key] == w[key]
    assert d["fields"] == w["fields"]
    plan = [
        dict(seed=seed, side=side, form=shape, arm=arm)
        for shape in ("high", "wide")
        for arm in opts
    ]
    assert d["cases"] == plan
    for q, r in zip(plan, d["rows"], strict=True):
        assert q == {k: r[k] for k in q}
        verify(r, d["columns"], d["channels"])
        assert len(r["activity"]) == len(r["reads"])
        for v, z in zip(r["samples"], r["points"], strict=True):
            assert v[0] == z[0] and len(v) == 9
            for k in (0, 1):
                c = v[5 + 3 * k]
                assert 0 <= c <= 1 and abs(z[13 + k] - 2.5 * c / (1 + 1.5 * c)) < 1e-6
        ref = next(
            x for x in w["rows"] if x["arm"] == "intact" and x["form"] == q["form"]
        )
        assert r["samples"][0] == ref["samples"][0]
        key = "intact" if r["arm"] == "fast" else r["arm"]
        records[seed, side, q["form"], key] = keep(r)
    for r in w["rows"]:
        if r["arm"] in [
            "intact",
            "occluded",
            "silent",
            "prior",
            "absent",
            "maskedAbsent",
        ]:
            k = "static" if r["arm"] == "intact" else r["arm"]
            records[seed, side, r["form"], k] = keep(r)
    for r in t["rows"]:
        if r["arm"] in opts:
            controls[seed, side, r["form"], r["arm"]] = r["clips"]
assert len(records) == 108 and len(controls) == 48
names = {**labels, **desc, "intact": "快速补偿", "static": "密集静态"}
table, scores = summarize("combined/", records, pairs, arms, "同初态局部风场条件", names)
lines = [
    "# 同时改变空气和视野时间响应",
    "",
    "[事前条件](../../retinal/INTERACTION.md) · [原气味](retinal.md) · [稳态气味场](ventilation/behavior.md) · [配对结果](combined-scores.json)",
    "",
    "本轮新增 48 场，与先前局部风场中的 60 场对照并列，表格统计包含全部 108 场。原气味的四个响应各自另有 12 场。共用的既有记录只记一次。每行六个场景，三个种子各测两侧。6.4 秒与 30 秒来自同一条轨迹。",
    "",
    *table,
    "",
    "## 比较原气味和局部风场",
    "",
    "下表列出全程没碰内墙、侧绕并清出 1.5 mm 后实际吞咽的场次数。未能通过和侧移错误均保留。",
    "",
    "| 时间 s | 墙 | 响应 | 原气味 | 局部风 | 仅原气味 | 仅局部风 |",
    "|---:|---|---|---:|---:|---:|---:|",
]
for j, horizon in enumerate([6.4, 30]):
    for form, kind in [("high", "高墙"), ("wide", "宽墙")]:
        for arm in opts:
            key = "intact" if arm == "fast" else arm
            matched = [
                (
                    clean(controls[s, d, form, arm][j]),
                    clean(records[s, d, form, key]["clips"][j]),
                )
                for s, d in pairs
            ]
            x = sum(a for a, b in matched)
            y = sum(b for a, b in matched)
            assert y == scores[str(horizon)][form]["arms"][key]["clean"]
            lines.append(
                f"| {horizon} | {kind} | {desc[arm]} | {x} | {y} | {matched.count((True,False))} | {matched.count((False,True))} |"
            )
passed = all(z[k]["reached"] for z in scores.values() for k in ("high", "wide"))
lines += [
    "",
    "首要假设"
    + ("达到进入留出复测的条件。" if passed else "未达到进入留出复测的全部条件。")
    + "有利配对要求完整组无碰绕行后实吞、对照真实碰撞，并且双方在更早的接触之前就已分离超过 0.25 mm。反向配对也列出。不能只凭摄入或远离障碍归因于视觉。",
]
save(out / "combined.md", "\n".join(lines) + "\n")
save(
    out / "combined-scores.json",
    json.dumps(dict(passed=passed, scores=scores), indent=2) + "\n",
)
print("Verified 48 new trials and 108 previous conditions", passed)
