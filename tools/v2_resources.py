"""Reconcile actual water and energy independently of the drinking-session gate."""
from pathlib import Path
from hashlib import sha256
import json, sys

root = Path(__file__).resolve().parents[1] / "results/survival2"
index = json.loads((root / "index.json").read_bytes())
lines = [
    "# 第二批的食物水、独立饮水与能量",
    "",
    "[整合试验](README.md) · [判据](../../survival2/PLAN.md) · [第一批对照](../cohort/controls.md)",
    "",
    "独立饮水轮数和水量分别列出。独立水源必须实际吞咽，每轮不少于 1 nL，与上一轮同类摄入间隔至少 60 秒。食物中也有水，能够维持体水不等于完成了两轮独立饮水。初末体水按该模型 650 nL 的量程表示。吞入和吸收的差留在消化道。溢出是超过储水上限的模型通量。",
    "",
    "| 场次 | 初始体水 | 最低 | 末体水 | 食物水 nL | 独立水 nL | 轮数 | 吸收 nL | 蒸发 nL | 溢出 nL | 基础 / 步行 / 翼 J | 结果 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|",
]
low = []
normal = alive = 0
for r in index["runs"]:
    if r["status"] != "finished":
        continue
    key = r["id"]
    buf = (root / (key + ".json")).read_bytes()
    assert sha256(buf).hexdigest() == r["sha256"]
    d = json.loads(buf)
    c = d["cfg"]
    state = d["final"]
    for j, (q, a, g) in enumerate(
        zip(c["flies"], state["flies"], d["grade"], strict=True)
    ):
        b = a["budget"]
        f = a["fluid"]
        w = f["swallowed"] - f["pure"]
        costs = [b[k] for k in ("basal", "walking", "stroke")]
        assert abs(sum(costs) - f["spentEnergy"]) < 1e-5 and b["eggs"] == 0
        assert (
            abs(w - a["foodNL"] * c["food"][0]["waterFraction"]) < 1e-5
            and abs(a["waterNL"] - f["pure"]) < 1e-5
        )
        assert abs(f["swallowed"] - f["absorbed"] - f["gut"]) < 1e-5
        assert (
            abs(
                f["absorbed"]
                - f["evaporated"]
                - f["overflow"]
                - 650 * (a["water"] - q["water"])
            )
            < 1e-5
        )
        if c["control"] == "noWater":
            assert a["drinks"] == 0 and f["pure"] == 0
        if c["control"] in ["noFood", "sweetOnly"]:
            assert f["ingestedEnergy"] == 0 and abs(q["energy"] - sum(costs)) < 1e-5
        if c["control"] == "normal":
            normal += 1
            alive += a["alive"]
            if a["alive"] and g["errors"] == ["waterSessions"]:
                low.append(key)
        label = key + (" · " + str(j + 1) if len(c["flies"]) > 1 else "")
        status = {"energy": "能量耗尽", "water": "失水"}.get(
            a["death"],
            a["death"]
            or (
                "通过"
                if g["success"]
                else "独立饮水不足"
                if g["errors"] == ["waterSessions"] and c["control"] != "noWater"
                else "存活"
            ),
        )
        line = " / ".join(f"{4.1*x:.3f}" for x in costs)
        lines.append(
            f"| [{label}]({key}.json) | {q['water']:.1%} | {a['monitor']['minWater']:.1%} | {a['water']:.1%} | {w:.2f} | {f['pure']:.2f} | {a['drinks']} | {f['absorbed']:.2f} | {f['evaporated']:.2f} | {f['overflow']:.2f} | {line} | {status} |"
        )
lines += [
    "",
    f"正常组已结束 {normal}/30，活满两天 {alive} 只。仅因独立饮水轮数未通过的有 {len(low)} 只。"
    + ("对应记录为 " + "、".join(low) + "。" if low else "")
    + "这些记录保持未通过。",
]
if low:
    lines += [
        "",
        "## 只饮过一轮或未单独饮水的存活者",
        "",
        "仅对生活判据只差独立饮水轮数的个体做固定收支核对。以初始体水和每步监测最低值中较小者为基准，直接减去该个体全程单独喝下的水量除以 650 nL。保持原有食物吸收与流失不变，这样比只减去到当时已经吸收的独立水量更保守。若下界仍高于模型的 47% 失水死亡线，说明该账面下界仍在失水死亡线以上。低于该线则不能下结论。这里没有重新模拟改变供给后的行为或热交换，也不能据此断定没有口渴。",
        "",
        "| 个体 | 独立水 nL | 最低体水 | 全量扣除下界 | 仍高于死亡线 |",
        "|---|---:|---:|---:|---|",
    ]
    for key in low:
        q = json.loads((root / (key + ".json")).read_bytes())
        a = q["final"]["flies"][0]
        lowest = min(q["cfg"]["flies"][0]["water"], a["monitor"]["minWater"])
        lower = lowest - a["waterNL"] / 650
        lines.append(
            f"| {key} | {a['waterNL']:.2f} | {lowest:.1%} | {lower:.1%} | {'是'if lower>.47 else '无法确定'} |"
        )
    lines += [
        "",
        "## 另一个独立的排泄量级检查",
        "",
        "这一列保留所有实际饮水。[抗干燥研究综述](https://doi.org/10.1111/brv.12709)给出的排泄失水约占总失水的 5%。假设原蒸发项完全没有计入排泄，且相同量级适用于这次试验，则额外失水约为原蒸发量的 5/95。把两天的这一总量全部从最低点扣除，只计算固定输入的下界，不与上一表的撤水假设叠加。实际测量、环境和饮食都不同，这个估算不用于修改原参数。",
        "",
        "| 个体 | 最低点距失水线 nL | 假设额外流失 nL | 保留饮水的体水下界 |",
        "|---|---:|---:|---:|",
    ]
    for key in low:
        q = json.loads((root / (key + ".json")).read_bytes())
        a = q["final"]["flies"][0]
        m = min(q["cfg"]["flies"][0]["water"], a["monitor"]["minWater"])
        lost = a["fluid"]["evaporated"] * 5 / 95
        lines.append(f"| {key} | {(m-.47)*650:.2f} | {lost:.2f} | {m-lost/650:.1%} |")
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (root / "resources.md").read_text() == text
else:
    (root / "resources.md").write_text(text)
print(lines[-1])
