"""Cross-check long immobility, oral contact and departure after a source change."""
from pathlib import Path
import json, hashlib, math, sys

root = Path(__file__).resolve().parents[1]
out = root / "results/survival2"
read = lambda k: json.loads((out / (k + ".json")).read_bytes())
index = read("index")
assert index["full"]["records"] == 30
runs = []
for r in index["runs"]:
    if not r["id"].endswith("-normal"):
        continue
    s = read(r["id"])["trace"]
    n = 0
    for i, (p, q) in enumerate(zip(s, s[1:])):
        a = p["flies"][0]
        b = q["flies"][0]
        if b["dist"] - a["dist"] < 0.01 and min(a["awake"], b["awake"]) > 0.8:
            n += 1
        else:
            if n >= 6:
                runs.append((r["id"], n, s[i - n], p))
            n = 0
    if n >= 6:
        runs.append((r["id"], n, s[-n - 1], s[-1]))
assert len(runs) == 1 and runs[0][:2] == ("3-10-normal", 80)
_, n, l, h = runs[0]
ref = read("3-10-normal")
a = l["flies"][0]
b = h["flies"][0]
gate = read("edge")
v = hashlib.sha256(ref["signature"].encode())
for k in ["edge.mjs", "EDGE.md"]:
    v.update((root / "survival2" / k).read_bytes())
assert gate["version"] == v.hexdigest()
timeline = {r["second"]: r for r in ref["trace"]}
start = 47 * 3600
assert (
    gate["init"] == timeline[start]
    and gate["rows"][0]["finish"] == timeline[start + 600]
)
names = dict(
    original="原样", remove="撤去糖源", move="移走糖源", perBrake="撤伸吻制动", taste="关闭味觉通路"
)
assert [r["arm"] for r in gate["rows"]] == list(names)[: len(gate["rows"])]
lines = [
    "# 第三场地 10 号长期停在果面边缘",
    "",
    "[登记方法](../../survival2/EDGE.md) · [十分钟对照](edge.json) · [48 小时原轨迹](3-10-normal.json) · [查看时间轴](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v2-3-10-normal&s=169200)",
    "",
    f"独立正常组 30 只中，仅这一只有连续至少六个五分钟间隔两端均清醒且每段累计移动不足 0.01 mm。从 {l['second']/3600:.2f} 小时到 {h['second']/3600:.2f} 小时，共 {n} 个间隔，累计路径 {b['dist']-a['dist']:.5f} mm，实际进食 {b['consumed']-a['consumed']:.2f} nL。不能据此断定整个时段一直清醒。",
    "",
    "## 从第 47 小时的原状态分叉",
    "",
    "每份观察 600 秒，保留原场地所有其他刺激与神经。糖源中心位置按已执行的外部事件计算。表中原位指距开始时身体中心不超过 1 mm，足与唇分别列出和糖的接触，不直接当成吞咽。",
    "",
    "| 处理 | 原位 s | 最大移位 mm | 承重移动 mm | 原果面外最长连续步行 s | 起飞 | 触壁 s | 足触糖 s | 唇触糖 s | 真正摄食 nL | 消耗 mJ |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
tests = []
for r in gate["rows"]:
    arm = r["arm"]
    p = gate["init"]["flies"][0]
    q = r["finish"]["flies"][0]
    assert r["finish"]["second"] == start + 600 and r["error"] < 1e-5 and r["spent"] > 0
    trace = r["track"]
    assert len(trace) == 601 and all(
        len(x) == 17 and all(map(math.isfinite, x)) for x in trace
    )
    assert all(
        x[0] < y[0] and x[7] <= y[7] and x[16] <= y[16]
        for x, y in zip(trace, trace[1:])
    )
    assert all(
        abs(math.hypot(x[1] - gate["x0"], x[2] - gate["y0"]) - x[4]) < 2e-7
        for x in trace
    )
    assert abs(r["walk"] - trace[-1][16]) < 1e-6
    for j in ["awake", "contact", "pressed", "lip", "foot", "near"]:
        assert 0 <= r[j] <= 600000
    food = q["consumed"] - p["consumed"]
    if arm == "remove":
        oral = read("residue")
        assert oral["signature"] == ref["signature"]
        u = oral["history"]
        assert u[-1]["ms"] == start * 1000 + 1000 and u[-1]["oral"] == 0
        assert abs(food - u[0]["oral"]) < 1e-6
        assert all(x["contact"] == 0 and x["source"] == u[0]["source"] for x in u[1:])
        assert all(
            abs(x["food"] + x["oral"] - u[0]["food"] - u[0]["oral"]) < 1e-6 for x in u
        )
        assert not r["lip"] and not r["foot"]
    if arm in ["remove", "move"]:
        tests.append(
            r["first"] is not None and r["maxDistance"] >= 5 and r["longest"] >= 1000
        )
    lines.append(
        f"| {names[arm]} | {r['near']/1000:.2f} | {r['maxDistance']:.4f} | {r['walk']:.4f} | {r['longest']/1000:.2f} | {q['flights']-p['flights']} | {r['pressed']/1000:.2f} | {r['foot']/1000:.2f} | {r['lip']/1000:.2f} | {food:.3f} | {r['spent']:.2f} |"
    )
print("\n".join(lines[-len(gate["rows"]) :]))
if "--partial" in sys.argv:
    sys.exit()
assert len(gate["rows"]) == 5
lines += [
    "",
    ("撤走和移位两组均能离开，并在原果面外持续承重移动。" if all(tests) else "没有同时满足两个离开条件。")
    + "原始的长期静止是需要解释的行为偏差。物质收支通过、没有压墙以及移动能力可恢复，都不等于数小时原地微量进食已经得到活体研究的验证。",
]
lines += [
    "",
    "撤掉糖源后仍有 0.57482 nL 的吞咽读数。[独立的逐步口腔核查](residue.json)显示，撤去时口腔已有 0.57482 nL。随后一秒内口腔量降到零，所有液源的累计取液量完全不变。不能把这一小口记成撤去之后又吸到了食物。",
]
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "edge.md").read_text() == text
else:
    (out / "edge.md").write_text(text)
