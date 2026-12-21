"""Verify replicated and perturbed samples against the last complete hour."""
from pathlib import Path
import math, hashlib, json, sys

root = Path(__file__).resolve().parents[1]
out = root / "results/survival2"
read = lambda key: json.loads((out / (key + ".json")).read_bytes())
a = read("3-01-normal")
d = read("failure")
h = hashlib.sha256()
for k in ["FAILURE.md", "failure.mjs", "../dimming/contact.mjs"]:
    h.update((root / "survival2" / k).read_bytes())
assert d["version"] == h.hexdigest() and d["signature"] == a["signature"]
names = dict(
    original="原始",
    remove="临时撤水",
    BiT="关闭 BiT",
    taste="关闭 ppk28",
    initiation="关闭启动募集",
    lit="恢复照明",
    antenna="触角接触",
    compass="解除罗盘压制",
)
trace = {v["second"]: v for v in a["trace"]}
assert d["init"] == trace[147600] and d["rows"][0]["finish"] == trace[147900]
assert [x["arm"] for x in d["rows"]] == list(names)[: len(d["rows"])]
f = a["final"]["flies"][0]
start = d["init"]["flies"][0]
assert not f["alive"] and f["death"] == "energy"
lines = [
    "# 第三场地 01 号在第 41 小时的五分钟对照",
    "",
    "[登记条件](../../survival2/FAILURE.md) · [原始记录](3-01-normal.json) · [干预轨迹](failure.json) · [从第 41 小时查看](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v2-3-01-normal&s=147600)",
    "",
    f"原始个体最终取食在 {f['lastFood']/3600:.2f} 小时，最后饮水在 {f['lastWater']/3600:.2f} 小时，能量于 {f['failedAt']/3600:.2f} 小时耗尽。以下窗口位于第 41 小时起的 300 秒。八个处理从同一存档分叉，原样副本的初末态逐字段与正式记录相同。数据只解释该个体的一个时段。",
    "",
    "| 处理 | 起飞 | 在飞 s | 承重移动 mm | 距糖最近 mm | 当时离地 mm | 足触糖 s | 唇触糖 s | 唇触水 s | 食物 nL | 水 nL | 翼支出 mJ | 末能量 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
results = {}
for r in d["rows"]:
    k = r["arm"]
    z = r["finish"]["flies"][0]
    t = r["track"]
    assert r["finish"]["second"] == 147900 and r["error"] < 1e-5
    assert len(t) == 301 and all(len(v) == 11 and all(map(math.isfinite, v)) for v in t)
    assert all(v[0] > u[0] and v[6] >= u[6] and v[7] >= u[7] for u, v in zip(t, t[1:]))
    for key, j in [("e", 4), ("w", 5), ("consumed", 6), ("drank", 7)]:
        assert abs(t[-1][j] - z[key]) < 1e-7
    assert (
        0 <= r["water"] <= r["lips"] <= 300000
        and 0 <= r["flight"] <= 300000
        and r["len"] >= 0
    )
    food = z["consumed"] - start["consumed"]
    water = z["drank"] - start["drank"]
    if k == "remove":
        assert not r["water"] and water == 0
    if food > 0:
        assert r["lips"] > r["water"]
    if water > 0:
        assert r["water"] > 0
    count = z["motor"]["sustained"] - start["motor"]["sustained"]
    results[k] = (food, water, z["e"])
    lines.append(
        f"| {names[k]} | {count} | {r['flight']/1000:.2f} | {r['len']:.2f} | {r['near']:.2f} | {r['minZ']:.2f} | {r['tarsal']/1000:.2f} | {(r['lips']-r['water'])/1000:.2f} | {r['water']/1000:.2f} | {food:.2f} | {water:.2f} | {r['cost']['stroke']:.2f} | {z['e']:.4f} |"
    )
print("\n".join(lines[8:]))
if "--partial" in sys.argv:
    sys.exit()
assert len(results) == 8
count = sum(
    results[k][0] > 1 and results[k][2] > results["original"][2]
    for k in ["remove", "BiT", "taste"]
)
lines += [
    "",
    f"在临时撤水、关闭 BiT、关闭 ppk28 的三个比较中，{count} 个符合摄入食物超过 1 nL 且末能量提高的条件。水平距离按身体中心至剩余糖源中心计算。食物半径 5.8 mm，水平接近不等于足端或唇瓣接触。",
    "",
    "同一起点的[全程无独立水源对照](3-01-noWater.json)以另一条轨迹活满 48 小时。它与临时撤水的副本在第 41 小时时已经有不同的位置、储备和神经活动，不应把两者直接相减来判定水源致死。",
]
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "failure.md").read_text() == text
else:
    (out / "failure.md").write_text(text)
