"""Reconcile oral contacts against every published five-minute record in the interval."""
import math, json, sys
from pathlib import Path

folder = Path(__file__).resolve().parents[1] / "results/survival3"


def get(n):
    return json.loads((folder / (n + ".json")).read_text())


q = get("contact")
b = get(q["id"])
assert b["signature"] == q["signature"] and b["grade"][0]["errors"] == ["waterSessions"]
s = q["summary"]
assert [t[0] for t in q["marks"]] == list(range(q["start"], q["end"] + 1, 300000))
assert len(q["marks"]) == s["epochs"] == 31
f = b["cfg"]["food"][2]
assert f["pure"]
for k, d, z, foot, lipL, lipR, thirst, biT, tip, awake in q["marks"]:
    sample = b["trace"][k // 300000]["flies"][0]
    last = [
        j
        for j in b["cfg"]["events"]
        if j["type"] == "move" and j["index"] == 2 and j["at"] * 1000 < k
    ][-1]
    x, y = last["x"], last["y"]
    assert abs(math.hypot(sample["x"] - x, sample["y"] - y) - f["r"] - d) < 1e-6
    assert sample["z"] == z and sample["thirst"] == thirst and sample["awake"] == awake
a = q["areas"]
assert sum(e["ms"] for e in a) == s["contact"]
assert sum(e["foot"] for e in a) == s["footMs"]
assert s["outside"] + s["vertical"] == s["high"] == s["footMs"]
assert sum(e["lip"] for e in a) == s["lipMs"] == 0
assert s["drink"] == s["draw"] == 0
assert all(e["last"] - e["first"] == e["ms"] > 0 for e in a)
assert all(h["last"] < k["first"] for h, k in zip(a, a[1:]))
# The height condition is necessary even at maximum loading and brake,
# zero body clearance and best-case overlap in the horizontal plane.
need = (0.68 - 0.25 - 0.1) / 0.77
assert all(e["peakTip"] < need and e["minHeight"] > 0.25 for e in a)
assert min(e["minHeight"] for e in a) == s["minimum"]
assert max(e["peakTip"] for e in a) == s["peak"]
lines = [
    "# 在水面上方，为什么没有第二次吞水",
    "",
    "[原样本](1-01-normal.json) · [重算区间](../../survival3/CONTACT.md) · [逐段记录](contact.json) · [独立补水与总水账](BALANCE.md) · [打开第二天的实测记录](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-01-normal&s=94500)",
    "",
    f"第一场地的 01 号正常个体活满两天。它吃了 {b['final']['flies'][0]['meals']} 轮，但从独立水源只喝过一轮，原生活判据未通过。第二天的 24:10 和 26:15 两个五分钟样本中，身体中心都在水盘上方。为排除采样遗漏，复算了第 24 小时整至 26 小时 30 分的 {s['used']:,} 次身体积分。包括起点在内的 31 个五分钟样本全部与原始记录一致。",
    "",
    f"前足上出现水味的时间合计 {s['footMs']/1000:.2f} 秒，分成 {len(a)} 个连续区间。相邻步态会使信号时断时续，这个数不能当作独立访问次数。唇瓣投影有 {s['outside']/1000:.2f} 秒在水盘外，余下 {s['vertical']/1000:.2f} 秒至少一侧在盘内。最低唇高 {s['minimum']:.4f} mm，模型水面高度 0.25 mm，仍差 {s['minimum']-.25:.4f} mm。触唇、从盘中取水和实吞均为零。",
    "",
    "| 仿真小时 | 连续区间 | 前足触水 s | 唇高最低 mm | 最大伸吻比例 | 最大 MN9 读数 | 最大口渴读数 | 最大水味增益 | 最低体水 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for lo, hi in [(24, 25), (25, 26), (26, 26.5)]:
    z = [e for e in a if lo * 36e5 <= e["first"] < hi * 36e5]
    assert max(e["last"] for e in z) <= hi * 36e5
    lines.append(
        "| "
        + " | ".join(
            [
                f"{lo}–{hi}",
                str(len(z)),
                f"{sum(r['foot'] for r in z)/1e3:.2f}",
                f"{min(r['minHeight']for r in z):.4f}",
                *[
                    f"{max(r[k]for r in z):.4f}"
                    for k in ["peakTip", "peakMN", "peakThirst", "peakGate"]
                ],
                f"{100*min(r['lowestBody']for r in z):.2f}%",
            ]
        )
        + " |"
    )
lines += [
    "",
    f"按[前端接触几何](../../habitat/sense.mjs)，即使在地板上、足端负重和口器压低量都取最大值时，伸吻比例仍需达到 (0.68 − 0.10 − 0.25) / 0.77 ≈ {need:.4f} 才有可能触水。足端触水时实测最大值 {s['peak']:.4f}。上表为每列各自极值，未假设它们同时发生。",
    "",
    "[前足到伸吻](../../motor/water.mjs)仍有行为实验约束的功能输入。在[神经端](../../endocrine/brain.mjs)，口渴读数与 BiT 相乘后通过饱和函数调节伸吻。表中的水味增益是该函数输出，不是通路的解剖权重。这个个体在这段时间并不缺水。不能凭此把模型门槛认作活体生理阈值，也不能用口器未接触解释所有个体。",
    "",
    "复查用 `node survival3/contact_audit.mjs --check` 和 `python3 tools/survival_contact.py --check`。无本地第 24 小时存档时，第一条命令从释放状态重算。第一次从存档复算时已经核对了起点，但统计表遗漏该行，30/31 的完整性检查失败。补齐起点记录后重新积分，原验收和原轨迹不变。",
]
path = folder / "CONTACT.md"
data = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert path.read_text() == data
else:
    path.write_text(data)
print(len(a), s["used"], s["epochs"], s["peak"], need)
