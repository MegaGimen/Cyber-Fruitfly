"""Check all pre-stimulus trajectories before comparing grounded responses."""
import json, sys, math
from pathlib import Path
from itertools import product
from collections import Counter
from statistics import median

p = Path(__file__).resolve().parents[1] / "results/life"


def load(name):
    return json.loads((p / f"motion-{name}.json").read_bytes())


def records(d):
    arms = [("baseline", 0)] + list(product(("LC16", "MDN"), (1, -1, 0)))
    assert d["cut"] == {"flight": True} and d["steps"] == 250
    assert len(d["rows"]) == 28
    out = {}
    for (seed, (arm, side)), x in zip(
        product((13691, 46337, 29371, 72617), arms), d["rows"], strict=True
    ):
        key = (seed, arm, side)
        assert key == (x["seed"], x["arm"], x["side"])
        assert x["intake"] == x["contacts"] == 0
        assert len(x["history"]) == 50
        for i, row in enumerate(x["history"]):
            assert (i + 1) * 5 == row[0]
            assert all(map(math.isfinite, row)) and len(row) == len(d["columns"])
        out[key] = x
    return out


def main():
    first = load("ground")
    second = load("linked")
    assert first["conditions"] == second["conditions"] and second["transfer"] == dict(
        gap=1, rateScale=35
    )
    assert (
        first["options"] == second["options"] and first["columns"] == second["columns"]
    )
    ref = records(first)
    act = records(second)
    assert all(ref[key]["history"][:10] == act[key]["history"][:10] for key in ref)
    out = [
        "# 后胸抑制与电耦合进入关节模型后",
        "",
        "[试验约定](../../motion/GROUND.md) · [隔离神经响应](mdn.md) · [相同的步行对照](ground.md) · [新增配对](motion-linked.json)",
        "",
        "与相同初态、同样抑制飞行的原条件比较，每种干预均从零时刻独立模拟 2.5 秒。前 0.50 秒未刺激的十个采样逐值核对。每次激活后相对同一处理、同一初态的未刺激对照，观察净偏航和有符号的身体轴前进位移。偏航为弧度，位移为 mm。预期左侧输入后偏航相对减小，右侧后偏航相对增加，双侧后净前进位移减少。",
        "",
        "| 初态 | 输入 | 窗口 s | 原左、右偏航差 | 新左、右偏航差 | 原、新双侧前进量 | 新双侧承重 s |",
        "|---|---|---:|---|---|---|---:|",
    ]
    count = Counter()
    for (seed, arm), (t, k) in product(
        product((13691, 46337, 29371, 72617), ("LC16", "MDN")),
        [(0.7, "through120"), (2, "through250")],
    ):
        values = []
        for label, data in [("original", ref), ("new", act)]:
            q = data[seed, "baseline", 0][k]
            a, b, c = [data[seed, arm, j][k] for j in [1, -1, 0]]
            dl = a["yaw"] - q["yaw"]
            dr = b["yaw"] - q["yaw"]
            count[label, arm, t, "turn"] += int(dl < 0 < dr)
            count[label, arm, t, "less"] += int(c["along"] < q["along"])
            count[label, arm, t, "back"] += int(c["along"] < 0)
            count[label, arm, t, "support"] += int(
                min(q["support"], a["support"], b["support"], c["support"])
                >= 0.8 * t - 1e-6
            )
            values.append((dl, dr, c["along"], c["support"]))
        a, b = values
        out.append(
            f"| {seed} | {arm} | {t:.1f} | {a[0]:.3f} / {a[1]:.3f} | {b[0]:.3f} / {b[1]:.3f} | {a[2]:.2f} / {b[2]:.2f} | {b[3]:.2f} |"
        )
    out += [
        "",
        "| 输入 | 窗口 s | 处理 | 两侧方向均符合 | 前进减少 | 净后退 | 均承重至少 80% |",
        "|---|---:|---|---:|---:|---:|---:|",
    ]
    for arm, t, (label, desc) in product(
        ("LC16", "MDN"), (0.7, 2), [("original", "原"), ("new", "新增")]
    ):
        out.append(
            f"| {arm} | {t:.1f} | {desc} | "
            + " | ".join(
                f"{count[label,arm,t,k]}/4" for k in ("turn", "less", "back", "support")
            )
            + " |"
        )
    out += [
        "",
        "电耦合只在已有神经状态间扩散，不能预先选择偏航方向。新增支路接入腿运动神经元以后，由原有肌肉与接触求解器产生步态。没有运动物体、气味或外来转向指令。该实验不能单独证明自然避障。",
        "",
        "复核用 `python3 tools/mdn_transfer.py --check`。",
    ]
    target = p / "mdn-transfer.md"
    text = "\n".join(out) + "\n"
    if "--check" in sys.argv:
        assert target.read_text() == text
    else:
        target.write_text(text)
    print(
        "28 pairs checked. First-window success after MDN stimulation",
        count["new", "MDN", 0.7, "turn"],
    )


if __name__ == "__main__":
    main()
