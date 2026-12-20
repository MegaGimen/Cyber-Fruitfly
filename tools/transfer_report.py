"""Paired test of two interpretations of elastic pressure and travel."""
import json, sys, math
from collections import defaultdict
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "results/reproduction"
read = lambda k: json.loads((root / (k + ".json")).read_bytes())


def fmt(t):
    return f"{t:.2f}" if t is not None else "—"


def main():
    old = read("sites-repeat")
    result = [
        "# 接触形变与累计推进的独立对照",
        "",
        "[事前条件](../../reproduction/burrow/PROTOCOL.md) · [物理解释](../../essay.md#939-后端压入子宫推进和卵的去向) · [配对程序](../../reproduction/burrow/material-trials.mjs)",
        "",
        "每个初态分别用两种力学解释从头模拟。A 先按每次的压入深度计入做功，排出时又要求瞬时压痕充分。B 保留做功和卸载时的松弛，按累计推进传递做功。两组都要有实际触地、子宫收缩、足够推进及体内卵，原有的排出阈值不变。不能将排出与成功埋入等同。",
        "",
    ]
    signs = ["右", "左"]
    for held in (False, True):
        key = "transfer-held" if held else "transfer-repeat"
        data = read(key)
        trials = data["trials"]
        rows = data["rows"]
        n = 24 if held else 50
        assert len(trials) == len(rows) == n and data["columns"] == old["columns"]
        assert old["version"] == data["baseline"]
        if held:
            assert data["version"] == version
            assert {(x["seed"], x["side"], x["arm"]) for x in trials} == {
                (seed, side, arm)
                for seed in (88127, 59999, 41057, 75193)
                for side in (-1, 1)
                for arm in ("intact", "virgin", "CMU")
            }
        else:
            version = data["version"]
            assert trials == old["trials"]
        figures = defaultdict(lambda: defaultdict(int))
        details = []
        matched = 0
        violations = []
        for j, (t, q) in enumerate(zip(trials, rows, strict=True)):
            name = t["arm"]
            k = figures[name]
            k["n"] += 1
            a, b = (q["b"] if held else old["rows"][j]), q["a"]
            if held:
                assert "b" in q
                assert all(
                    abs(s["x"]) == 18.8 and s["r"] == 18 for s in t["cfg"]["substrates"]
                )
            assert a["used"] == b["used"] == int(t["mated"])
            ends = []
            for state in (a, b):
                egg = state["egg"]
                stop = state["first"].get("laid")
                ends.append(stop)
                assert bool(egg) == bool(stop) == (not state["retained"])
                assert state["history"][-1][0] == data["seconds"]
                assert all(
                    x[0] < y[0] and x[-1] <= y[-1]
                    for x, y in zip(state["history"], state["history"][1:])
                )
                assert all(
                    len(x) == len(data["columns"]) and all(map(math.isfinite, x))
                    for x in state["history"]
                )
                index = state["history"][-1][-1]
                if not egg:
                    assert index == -1
                else:
                    slot = egg["site"]
                    surf = t["cfg"]["substrates"][slot]
                    assert (
                        0 <= slot < len(state["subs"])
                        and state["subs"][slot]["contact"] > 0
                    )
                    assert (
                        math.hypot(surf["x"] - egg["x"], surf["y"] - egg["y"])
                        <= surf["r"]
                    )
                    assert index == slot and state["first"]["touch"] <= stop
                    assert egg["fertilized"] == t["mated"] and egg["spermUsed"] == int(
                        t["mated"]
                    )
                    assert (
                        abs(egg["depositedAt"] + 0.01 - state["initial"] - stop) < 1e-6
                    )
                    if name in ("CMU", "noGround", "oviDN", "premotorBridge"):
                        violations.append((j, name))
            if b["egg"]:
                edge = b["depth"]
                assert (
                    edge["compression"] > 0
                    and edge["advance"] >= 0.3
                    and edge["z"] < 0
                    and edge["contraction"] > 0
                )
            end = min([x for x in ends if x] + [float("inf")])
            pre = lambda rec: [
                x[:-2]
                for x in rec["history"]
                if x[0] < end and abs(x[0] * 10 - round(x[0] * 10)) < 1e-6
            ]
            x = pre(a)
            assert x == pre(b) and len(x) == q["matched"] > 0
            matched += len(x)
            success = bool(a["egg"]), bool(b["egg"])
            k["a"] += success[0]
            k["b"] += success[1]
            k["gain"] += not success[0] and success[1]
            k["loss"] += success[0] and not success[1]
            k["both"] += all(success)
            k["left"] += bool(
                success[1] and t["cfg"]["substrates"][b["egg"]["site"]]["x"] < 0
            )
            k["altered"] += all(success) and a["egg"]["site"] != b["egg"]["site"]
            details.append(
                f"| {t['seed']} | {signs[t['side']==-1]} | {name} | {fmt(ends[0])} | {fmt(ends[1])} | {fmt(b['depth']['compression'] if b['depth'] else None)} | {fmt(b['depth']['advance'] if b['depth'] else None)} | {len(x)} |"
            )
        result += [
            "## " + ("额外的独立初态" if held else "原有的全部初态"),
            "",
            f"每场 {data['seconds']} 秒。[记录]({key}.json)中有 {n} 对，首次实际排出前共 {matched:,} 个 100 毫秒样本的姿态、感觉和神经读数逐项相同。配对仅排除直接受测的排出量和卵去向，不比较两组之一已经落卵之后的动作。分母包含未接触或未落卵的个体。",
            "",
            "| 条件 | 对数 | A 落卵 | B 落卵 | 仅 A | 仅 B | 两者都有 | 两者都有但异侧 |",
            "|---|---:|---:|---:|---:|---:|---:|---:|",
        ]
        for k, v in figures.items():
            result.append(
                f"| {k} | {v['n']} | {v['a']} | {v['b']} | {v['loss']} | {v['gain']} | {v['both']} | {v['altered']} |"
            )
        assert not violations, violations
        if held:
            i = figures["intact"]
            u = figures["virgin"]
            c = figures["CMU"]
            better = i["b"] >= i["a"] and i["b"] > 0 and u["b"] > u["a"] and c["b"] == 0
            result += [
                "",
                f"已有储精组 B 为 {i['b']}/{i['n']}，未交配组为 {u['b']}/{u['n']}。CMU 失活时 B 为 {c['b']}/{c['n']}。B {'满足'if better else '未满足'}本轮登记的改进条件。只有四个新种子和镜像条件，不能据此确定真实卵在体内的位移曲线。",
            ]
        result += [
            "",
            "每个时刻单位为秒，压入形变和累计推进均为模型内相对量。试验前已经把一枚卵置于子宫。",
            "",
            "| 种子 | 无糖面 | 条件 | A 排出 | B 排出 | B 压入 | B 推进 | 一致样本数 |",
            "|---:|---|---|---:|---:|---:|---:|---:|",
            *details,
            "",
        ]
        print(key, matched, dict(figures["intact"]), dict(figures["virgin"]))
    target = root / "travel.md"
    text = "\n".join(result)
    if "--check" in sys.argv:
        assert target.read_text() == text
    else:
        target.write_text(text)


if __name__ == "__main__":
    main()
