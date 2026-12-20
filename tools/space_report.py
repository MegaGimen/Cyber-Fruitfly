"""Separate collision-limited flight from loss of lift without editing any trial."""
from pathlib import Path
import json, math, hashlib, sys

root = Path(__file__).resolve().parents[1]
out = root / "results/night"
read = lambda key: json.loads((out / (key + ".json")).read_bytes())
h = hashlib.sha256()
for k in ["SPACE.md", "space.mjs"]:
    h.update((root / "dimming" / k).read_bytes())
d = read("space")
assert d["version"] == h.hexdigest() and d["arms"] == dict(
    original=[0, 0], high=[0, 100], wide=[100, 0], large=[100, 100]
)
names = dict(original="原箱", high="升高顶面", wide="外移四壁", large="两者同时")
plan = [(i, t, k) for i in (1, 2, 3) for t in (16, 39) for k in names]
assert len(d["rows"]) <= 24
if "--partial" not in sys.argv:
    assert len(d["rows"]) == 24
z = {}
lines = [
    "# 暗处飞行能否在外壁之间保持净空",
    "",
    "[事前方案](../../dimming/SPACE.md) · [全部记录](space.json) · [原始暗期](floor1/days/)",
    "",
    "同一身体状态各观察 300 秒，改变外壁位置时不调节神经、气流或食物位置。内墙和原来的身体都保留。临顶与近侧壁分别指空中距对应外表面不超过 4 mm，二者可能重叠。净空长度取逐步观察与 100 ms 复核中较短者。已在空中的窗口不把此前的离地计为新起飞。",
    "",
    "| 起点 | 布置 | 起飞 | 落地 | 伸足兼减速 | 近顶 s | 近侧壁 s | 最长净空 s | 连续五秒 | 完整循环 | 食物 nL | 末能量 |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for j, r in enumerate(d["rows"]):
    i, t, k = plan[j]
    key = f"{i}-12-normal"
    assert (r["id"], r["hour"], r["arm"]) == (key, t, k)
    assert (
        r["error"] < 1e-5
        and r["init"]["second"] == t * 3600
        and r["finish"]["second"] == t * 3600 + 300
    )
    assert all(r[x] > 0 and math.isfinite(r[x]) for x in ["peakKiB", "cpu", "elapsed"])
    ref = read(f"joint-{key}-{t}")
    assert r["tag"] == ref["tag"] and r["init"] == ref["rows"][0]["init"]
    events = r["events"]
    if k == "original":
        assert r["finish"] == ref["rows"][0]["finish"]
        assert [v["event"] for v in events] == ref["rows"][0]["events"]
    radius = d["rows"][j - j % 4]["limits"]
    x, y = d["arms"][k]
    assert r["limits"] == dict(x=radius["x"] + x, y=radius["y"] + x, z=radius["z"] + y)
    a = r["init"]["flies"][0]
    b = r["finish"]["flies"][0]
    diff = lambda k: b["motor"][k] - a["motor"][k]
    assert len(events) - r["carry"] == diff("sustained")
    assert sum(v["event"]["touch"] is not None for v in events) == diff("landings")
    duration = []
    cycles = 0
    joint = 0
    for m, v in enumerate(events):
        e = v["event"]
        assert (
            0 <= v["secondsAir"] <= 300.001
            and min(v["side"], v["top"], v["clear"], v["sampled"]) >= 0
        )
        assert v["sampled"] % 100 == 0
        span = min(v["sampled"], v["clear"]) / 1000
        duration.append(span)
        if e["touch"] is None:
            assert m == len(events) - 1
            continue
        if e["extension"] and e["slowing"]:
            joint += 1
            if (
                span >= 5
                and m + 1 < len(events)
                and events[m + 1]["event"]["precedingSupport"] >= 0.08 - 1e-7
            ):
                cycles += 1
    assert joint == diff("resolved")
    total = lambda key: sum(e[key] for e in events) / 1000
    z[i, t, k] = cycles
    lines.append(
        f"| {i} 号 {t} h | {names[k]} | {diff('sustained')} | {diff('landings')} | {joint} | {total('top'):.2f} | {total('side'):.2f} | {max(duration,default=0):.2f} | {sum(v>=5 for v in duration)} | {cycles} | {b['consumed']-a['consumed']:.2f} | {b['e']:.5f} |"
    )
print("Verified", len(z), "windows")
if "--partial" in sys.argv:
    sys.exit()
for k, label in names.items():
    positive = {
        (i, t)
        for i, t, a in plan
        if a == k and z[i, t, k] > 0 and not z[i, t, "original"]
    }
    negative = {
        (i, t)
        for i, t, a in plan
        if a == k and not z[i, t, k] and z[i, t, "original"] > 0
    }
    cases = len({i for i, t in positive})
    lines += [
        "",
        f"{label}累计 {sum(v for (i,t,a),v in z.items() if a==k)} 轮完整循环。相对原箱新增 {len(positive)} 个窗口，涉及 {cases} 只，反向 {len(negative)} 个窗口。",
    ]
lines += [
    "",
    f"完整循环同时要求连续净空、主动伸足、相对下降峰值减速、落地和承重后再次起飞。合计 CPU {sum(r['cpu'] for r in d['rows']):.1f} 秒，峰值 {max(r['peakKiB']for r in d['rows'])/1024:.1f} MiB。各窗口之间有相同个体，不能当成 24 只独立动物。",
]
body = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "space.md").read_text() == body
else:
    (out / "space.md").write_text(body)
