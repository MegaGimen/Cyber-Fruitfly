"""Audit of a proposed transient visual input to the steering motor population."""
from pathlib import Path
from collections import Counter
from statistics import median
from math import isfinite
import sys, json
from validation_report import abrupt

root = Path(__file__).resolve().parents[1]
out = root / "results/night"
read = lambda path: json.loads(path.read_bytes())


def save(path, text):
    if "--check" in sys.argv:
        assert path.read_text() == text, path
    else:
        path.write_text(text)


def wiring():
    a = read(root / "ocelli/projection.json")
    b = read(out / "ocelli.json")
    native = read(root / "motor/projections.json")
    assert a["groups"]["steerMN"] == native["groups"]["steerMN"]
    assert b["groups"] == {k: len(t) for k, t in a["groups"].items()}
    assert b["counts"] == {k: sum(t[2::3]) for k, t in a["edges"].items()}
    assert len(b["rows"]) == 54
    wire = []
    cells = lambda k: [a["cells"][str(i)] for i in a["groups"][k]]
    assert len(cells("ocellar")) == 12
    assert (
        sum(q[3] == 1 for q in cells("ocellar"))
        == sum(q[3] == -1 for q in cells("ocellar"))
        == 6
    )
    assert sum(q[1] == "DNp28" for q in cells("descending")) == 2
    for name, e in a["edges"].items():
        pre, post = name.split(">")
        assert max(e[0::3]) < len(a["groups"][post]) and max(e[1::3]) < len(
            a["groups"][pre]
        )
        wire.append(f"| {pre} → {post} | {len(e)//3:,} | {b['counts'][name]:,} |")
    lines = [
        "# 照明突然消失后，单眼输入是否足以让果蝇停下",
        "",
        "[方法与假设](../../ocelli/PROTOCOL.md) · [解剖连接](../../ocelli/projection.json) · [隔离电流](ocelli.json) · [程序](../../ocelli/lamp.mjs)",
        "",
        f"以 12 枚 OCG01 和两枚 DNp28 为入口。按能否通过直接投射或单个腹神经索中继到达 14 枚翼转向运动神经元筛选下行细胞，另保留 DNp28。候选从 {a['allDirectDNs']} 枚下行缩至 {b['groups']['descending']} 枚，有 {b['groups']['relay']:,} 枚腹神经索中继。统一亮度不提供方位。OCG01 的传出符号估计六正、六负。",
        "",
        "| 投射 | 细胞对 | 触点 |",
        "|---|---:|---:|",
        *wire,
        "",
        "## 同样的亮度下降",
        "",
        "全局照明从 1 降至 0。表中为 50 ms 时对双侧运动池的平均附加输入，尚未通过末端传递和饱和曲线，单位为模型相对量。负数是减少输入。模型的 10 和 100 ms 两个时间尺度为外推。所有 54 组都核对变化前为零和恒定暗处的衰减。",
        "",
        "| 传入 | 断路 | b1 | b2 | b3 | i1 | i2 | ps1 | tp2 |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    pairs = {}
    for item in b["rows"]:
        t = item["trace"]
        assert [r[0] for r in t] == list(range(0, 451, 10))
        assert all(len(r) == len(b["labels"]) and all(map(isfinite, r)) for r in t)
        assert all(v == 0 for v in t[0])
        key = item["mode"], item["block"]
        assert key not in pairs
        pairs[key] = t
        if key[1] == "ocellar":
            assert all(max(map(abs, r[2:])) == 0 for r in t)
        if key[0] == "normal" or key[1] == "full":
            lines.append(
                f"| {key[0]} | {key[1]} | "
                + " | ".join(f"{x:.2f}" for x in t[5][2:])
                + " |"
            )
    for u, v in zip(pairs["normal", "full"], pairs["reversed", "full"], strict=True):
        assert all(abs(x + y) < 1e-5 for x, y in zip(u[1:], v[1:]))
    lines += [
        "",
        "normal、positive 和 constantScale 分别为保留带符号变化、逐级非负整流和统一分母。reversed 反转输入极性。fast、slow 改变背景时间。full 未切断通路。ocellarIN 关闭中继路径，ocellarDirect 关闭直达路径，其余名称表示对应群体被阻断。",
        "",
        "在以突然变暗引起去极化为先验的情况下，b1 和 b2 两个基底肌运动池均出现负输入。这个方向不支持仅凭单眼正响应就解释抬头。反转初级输入会改变符号，但效果好不能证明反转的生理依据。",
    ]
    return lines


def flying():
    d = read(out / "step-turns.json")
    n = [
        "unmodified",
        "input",
        "gentle",
        "direct",
        "relay",
        "dn",
        "columns",
        "limited",
        "negative",
        "weakNegative",
        "disconnected",
    ]
    arms = dict(
        zip(
            n,
            [
                "原模型",
                "正向",
                "正向较弱",
                "仅直达",
                "仅中继",
                "仅 DNp28",
                "仅 OCG01 来源",
                "非负整流",
                "反相",
                "反相较弱",
                "阻断新增输出",
            ],
        )
    )
    assert [(v["seed"], v["mode"]) for v in d["cases"]] == [
        (seed, k) for seed in [40000, 40173, 40346] for k in n
    ]
    assert len(d["rows"]) == 33
    groups = {k: [] for k in n}
    for q, x in zip(d["cases"], d["rows"], strict=True):
        k = q["mode"]
        assert x["error"] < 1e-5
        assert x["cpu"] > 0 and x["peakKiB"] > 0
        a = abrupt({"edge": 4}, x)
        if k == "unmodified":
            ref = x
        assert [z for z in x["light"] if z[0] <= 4] == [
            z for z in ref["light"] if z[0] <= 4
        ]
        if k == "disconnected":
            assert x["light"] == ref["light"] and x["events"] == ref["events"]
        assert all(
            len(z) == len(d["columns"]) and all(map(isfinite, z)) for z in x["trace"]
        )
        assert all(z[1] == 0 for z in x["trace"] if z[0] <= 4000)
        if a["active"]:
            groups[k].append(a)
    outp = [
        "",
        "## [自由飞行短窗](step-turns.json)",
        "",
        "每个条件都是同一批三个开发种子。均以第 4 秒身体朝向投影考察随后 150 ms 的前进速度，失去飞行状态时停止取样。俯仰读数为作用力轴的近似变化，翼频是模型胸部振子的频率。二者均列关灯后的分场最大变化的中位数。",
        "",
        "| 条件 | 正在飞行 | 可比较前进 | 过零 | 过零中位 ms | 抬头增量 ° | 翼频变化 % |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]

    def mid(a):
        return f"{median(a):.2f}" if a else "—"

    for k, values in groups.items():
        ahead = [v for v in values if v["forward"] > 0]
        stopped = [v["haltMS"] for v in ahead if v["haltMS"] != None]
        pitch = [v["pitchIncrease"] for v in values if v["pitchIncrease"] != None]
        hz = [v["frequencyIncrease"] for v in values if v["frequencyIncrease"] != None]
        outp.append(
            f"| {arms[k]} | {len(values)}/3 | {len(ahead)} | {len(stopped)} | {mid(stopped)} | {mid(pitch)} | {mid(hz)} |"
        )
    outp += [
        "",
        "所有 33 场在亮度改变前的物理采样与原臂相同。切断新增的运动输入后，关灯后的身体轨迹和起落也相同。仅 DNp28 表示阻断 OCG01 输入，反过来关闭 DNp28 会保留其他下降投射。该短窗没有用来改变初始起飞状态或生命试验配置。",
    ]
    return outp


if __name__ == "__main__":
    lines = wiring()
    if (
        "--steps" in sys.argv
        or (out / "step-turns.json").exists()
        and len(read(out / "step-turns.json")["rows"]) == 33
    ):
        lines.extend(flying())
    lines += ["", "复核使用 `python3 tools/ocelli_report.py --check`。"]
    save(out / "ocelli.md", "\n".join(lines) + "\n")
    print("Ocellar wiring, signs, temporal and projection controls checked")
