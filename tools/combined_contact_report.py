"""Check the lighting-by-contact intervention against each original record."""
from pathlib import Path
import json, hashlib, math, sys

root = Path(__file__).resolve().parents[1]
out = root / "results/night"
read = lambda key: json.loads((out / (key + ".json")).read_bytes())
h = hashlib.sha256()
for k in ["contact.mjs", "gain.mjs", "combined.mjs", "COMBINED.md"]:
    h.update((root / "dimming" / k).read_bytes())
names = dict(
    revert="原始", antenna="仅触角", unit="仅单位增益", paired="触角及单位增益", saturated="触角及全校正"
)
plan = dict(
    revert=dict(disabled=True),
    antenna=dict(noLeg=True),
    unit=dict(disabled=True, fraction=0),
    paired=dict(noLeg=True, fraction=0),
    saturated=dict(noLeg=True, fraction=1),
)
summary = {k: [] for k in names}
lines = [
    "# 暗期触觉与启动募集的组合",
    "",
    "[事前条件](../../dimming/COMBINED.md) · [触觉对照](front-repeat.md) · [光照对照](saturation.md)",
    "",
    "每行 300 秒，按同一初态复制。两路触角传入为前部刚毛代理。单位增益和全校正只作用于启动募集对照度的响应。合计不按清醒时间重新加权，未醒和无接触窗口也保留。",
    "",
    "| 记录 | 处理 | 离地 | 接地 | 伸足兼减速 | 碰壁 s | 食物 nL | 水 nL | 末能量 | 睡眠 s |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|",
]
missing = []
partial = "--partial" in sys.argv
for i in [1, 2, 3]:
    key = f"{i}-12-normal"
    ref = "floor1/days/" + key
    original = read(ref) if (out / (ref + ".json")).exists() else None
    if not partial:
        assert original
    for t in [16, 39]:
        start = t * 3600
        file = f"joint-{key}-{t}"
        if original and original["ms"] <= start * 1000:
            assert (
                not original["final"]["flies"][0]["alive"]
                and not (out / (file + ".json")).exists()
            )
            missing.append((i, t))
            continue
        if partial and not (out / (file + ".json")).exists():
            continue
        d = read(file)
        assert (
            d["version"] == h.hexdigest()
            and d["arms"] == plan
            and (d["id"], d["hour"]) == (key, t)
        )
        rows = d["rows"]
        assert [r["arm"] for r in rows] == list(names)[: len(rows)] and (
            len(rows) == 5 or partial
        )
        if original:
            trace = {a["second"]: a for a in original["book"]["trace"]}
            assert (
                original["hash"] == d["tag"]
                and trace[start] == rows[0]["init"]
                and trace[start + 300] == rows[0]["finish"]
            )
        for r in rows:
            arm = r["arm"]
            assert (
                r["init"] == rows[0]["init"]
                and r["error"] < 1e-5
                and r["finish"]["second"] == start + 300
            )
            if i == 1 and arm in ("antenna", "revert", "unit"):
                prior = read("saturation" if arm == "unit" else "front-touch")
                v = next(a for a in prior["rows"] if a["hour"] == t and a["arm"] == arm)
                for k in ["finish", "events", "carry", "air"]:
                    assert r[k] == v[k], k
                assert r["wall"] == v["rim"]
            if i > 1 and arm in ("antenna", "revert"):
                v = next(a for a in read(f"front-{key}-{t}")["rows"] if a["arm"] == arm)
                assert v == r
            a = r["init"]["flies"][0]
            b = r["finish"]["flies"][0]
            m = r["meter"]
            assert not m["foreleg"] and 0 <= m["changed"] <= m["antenna"] <= 300000
            if arm in ("revert", "unit"):
                assert not m["changed"]
            assert len(r["path"]) == 300 and all(
                x[0] == (start + j + 1) * 1000
                and len(x) == 11
                and all(map(math.isfinite, x))
                for j, x in enumerate(r["path"])
            )
            for n, k in enumerate(["x", "y", "z", "e", "w", "consumed", "drank"], 1):
                assert abs(r["path"][-1][n] - b[k]) < 1e-7
            delta = lambda k: b["motor"][k] - a["motor"][k]
            fly = delta("sustained")
            land = delta("landings")
            ok = delta("resolved")
            assert fly == len(r["events"]) - r["carry"] and land == sum(
                e["touch"] is not None for e in r["events"]
            )
            assert ok == sum(
                bool(e["extension"] and e["slowing"])
                for e in r["events"]
                if e["touch"] is not None
            )
            food = b["consumed"] - a["consumed"]
            water = b["drank"] - a["drank"]
            summary[arm].append((fly, food))
            lines.append(
                f"| [{i} 号 {t} h]({file}.json) | {names[arm]} | {fly} | {land} | {ok} | {r['wall']/1000:.2f} | {food:.2f} | {water:.2f} | {b['e']:.5f} | {b['slept']-a['slept']:.2f} |"
            )
print(
    {
        k: (len(v), sum(x for x, y in v), round(sum(y for x, y in v), 2))
        for k, v in summary.items()
    }
)
if partial:
    sys.exit()
n = len(summary["paired"])
assert n + len(missing) == 6
total = lambda k, j: sum(x[j] for x in summary[k])
passed = (
    0 < total("paired", 0) < total("antenna", 0)
    and total("paired", 1) >= total("antenna", 1)
    and all(
        q[1] >= 1
        for p, q in zip(summary["antenna"], summary["paired"], strict=True)
        if p[1] > 0
    )
)
lines += [
    "",
    f"共 {n} 个有效起点。触角与单位增益合用时离地 {total('paired',0)} 次、摄食 {total('paired',1):.2f} nL，仅触角时分别为 {total('antenna',0)} 次和 {total('antenna',1):.2f} nL。"
    + ("达到" if passed else "未达到")
    + "同时减少离地和保留摄入的事前条件。",
]
if missing:
    lines += ["", f"提前死亡未进入的窗口为 {missing}。"]
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "joint.md").read_text() == text
else:
    (out / "joint.md").write_text(text)
