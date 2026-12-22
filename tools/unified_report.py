"""Audit the shared-world recordings and render the mixed-behaviour table."""
from pathlib import Path
import json, sys

folder = Path(__file__).resolve().parents[1] / "results/unified"


def read(name):
    return json.loads((folder / (name + ".json")).read_text())


short, long = read("competition"), read("long")
assert short["version"] == long["version"]
seeds = [4119, 105821, 271723, 891211]
rows = short["rows"]
assert len(rows) == 12 and len(long["rows"]) == 1
assert [(r["seed"], r["id"], r["seconds"]) for r in rows] == [
    (s, k, 60) for s in seeds for k in ("orchard", "hungry", "thirst")
]
r = long["rows"][0]
assert (r["seed"], r["id"], r["seconds"]) == (4119, "orchard", 4500)
assert len(r["history"]) == 451
assert r["history"][:7] == rows[0]["history"][::10]
assert all(v["error"] < 1e-5 for v in rows + [r])
doc = """# 统一观察室实测

[预先约定](../../unified/PLAN.md) · [60 秒原始记录](competition.json) · [75 分钟原始记录](long.json) · [断路对照](contrasts.json) · [抽样检查](life.json)

三种初态只改变雄蝇的储备。表内为雄蝇累计吞入量、鸣唱驱动大于 0.2 的累计秒数、是否接合、离地次数和记忆写入次数。接合不保证转移，写入不证明学会辨别。4119 来自看过的近距离初态，另三组是新噪声种子，未更换布局。[早期试放](pilot.txt)保留在案。

|种子|初态|果汁 nL|纯水 nL|鸣唱秒|接合|离地|写入|
|---:|---|---:|---:|---:|---|---:|---:|
"""
for v in rows:
    assert len(v["history"]) == 61
    a = v["history"][-1]["flies"][0]
    name = {"orchard": "充足", "hungry": "饥饿", "thirst": "口渴"}[v["id"]]
    seal = "有" if any(e["locked"] for e in v["events"]) else "无"
    doc += f'|{v["seed"]}|{name}|{a["foodNL"]:.2f}|{a["waterNL"]:.2f}|{v["record"][0]["songSeconds"]:.2f}|{seal}|{a["flights"]}|{a["writes"]}|\n'

ev = r["events"]
assert [e["locked"] for e in ev] == [True, False, True, False]
assert ev[1]["sperm"] == 0 and ev[3]["sperm"] == 4000
m, f = r["history"][-1]["flies"]
assert all(a["alive"] and not a["foodNL"] and not a["waterNL"] for a in [m, f])
assert f["used"] == f["laid"] == len(r["brood"]) == 1
egg = r["brood"][0]
assert egg["stage"] == 0 and egg["mother"] == 2
assert not r["history"][0]["flies"][1]["sperm"]


def first(k):
    return next(h["ms"] // 1000 for h in r["history"] if h["flies"][1][k])


assert (
    0
    < first("sperm")
    <= first("stored")
    < first("ovulated")
    <= first("used")
    <= first("laid")
)
doc += f"""
留出组里，饥饿雄蝇 3/3 吃到果汁，口渴雄蝇 2/3 喝到水。271723 口渴时接合且未饮水，891211 饮水并接合。样本很小。

## 果园 4119 连续 4500 秒

初始没有卵在场地上，雌蝇有三枚成熟卵，无储精。前 60 秒与短窗每 10 秒的共同采样点完全一致。

- 第一次接合 {ev[0]["at"]:.2f}–{ev[1]["at"]:.2f} 秒，中断时没有转移。第二次 {ev[2]["at"]:.2f}–{ev[3]["at"]:.2f} 秒，分离时累计转移 {f["sperm"]} 个模型精子。
- 首次观察到接收、储存、排卵、受精和产卵分别在 {first("sperm")}、{first("stored")}、{first("ovulated")}、{first("used")}、{first("laid")} 秒。这里每 10 秒采样，按卵龄反推约第 {4500-egg["age"]:.1f} 秒产下。结束时储精 {f["stored"]}，消耗一枚精子，受精卵仍在卵期。
- 雄、雌离地分别 {m["flights"]}、{f["flights"]} 次，落地 {m["landings"]}、{f["landings"]} 次，剩余能量 {m["energy"]:.3f}、{f["energy"]:.3f}，体水 {m["water"]:.3f}、{f["water"]:.3f}。均存活且无补给。最大收支误差 {r["error"]:.2g}，进程峰值 {r["peakKiB"]/1024:.1f} MiB。
"""
cuts = read("contrasts")["records"]
assert len(cuts) == 12
for arm, field, n in [
    ("P1", "seal", 3),
    ("ppk28", "water", 3),
    ("frozen", "changes", 4),
]:
    cases = [v for v in cuts if v["arm"] == arm]
    assert [v["seed"] for v in cases] == seeds
    assert [sum(bool(v["stats"][i][field]) for v in cases) for i in range(2)] == [n, 0]
assert sum(v["first"] is not None for v in cases) == 2
doc += """
## 12 秒配对干预

同一初态同时比较完整和干预模型。果园阻断 P1 后接合从 3/4 到 0/4。口渴时阻断 ppk28 后饮水从 3/4 到 0/4。饥饿时冻结可塑性，改变的突触数从 204–239 降到零，仅 2/4 对的空间距离超过 0.01 mm。没有据此判断长期学习收益。

归档模拟源见 b278a8d。此后引入[性成熟神经调制](maturation.md)，以上历史数据不能代替新版长窗验证。完整 75 分钟仅一对，尚无同一谱系从自然产卵到下一代繁殖的长时检验。
"""
out = folder / "README.md"
if "--check" in sys.argv:
    assert out.read_text() == doc
else:
    out.write_text(doc)
print("Checked 12 short trials, 12 intervention pairs and 4500 s continuous history")
