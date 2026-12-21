"""Compare an oral event, a sensory contact and a sample inside a projected disk."""
from pathlib import Path
import json, hashlib, math, sys

repo = Path(__file__).resolve().parents[1]
out = repo / "results/survival2"
read = lambda f: json.loads((out / (f + ".json")).read_bytes())
h = hashlib.sha256(read("frozen")["revision"].encode())
for f in ["water.mjs", "WATER.md"]:
    h.update((repo / "survival2" / f).read_bytes())
pick = []
for i in range(1, 11):
    d = read(f"1-{i:02}-normal")
    move = next(
        v for v in d["cfg"]["events"] if v["type"] == "move" and v["index"] == 2
    )
    if d["grade"][0]["errors"] != ["waterSessions"]:
        continue
    if any(
        math.hypot(t["flies"][0]["x"] - move["x"], t["flies"][0]["y"] - move["y"])
        <= d["cfg"]["food"][2]["r"]
        for t in d["trace"]
        if 9 * 3600 < t["second"] <= 39 * 3600
    ):
        pick.append(i)
assert pick == [2, 4, 6]
lines = [
    "# 抵近水面后到底有没有喝",
    "",
    "[场次选择](../../survival2/WATER.md) · [全部水量账目](resources.md) · [判定条件](../../survival2/PLAN.md)",
    "",
    "第一场地在第 9 小时移动水源。对只有一轮独立饮水、且在第一次和第二次移水之间曾被五分钟采样捕捉到身体中心位于水面投影内的三只，重新计算前 28 小时，另加一个实际再次饮水的对照。每只 336 个五分钟体征样本逐字段核对。触足与触唇均为独立水源感受器传入。取液按外部库存减少量，实吞按口腔进入消化道的量，二者可能跨区间。",
    "",
    "| 编号 | 时段 h | 足触 s | 唇触 s | 清醒时唇触 s | 低唤醒时唇触 s | 最长连续唇触 s | 有取液 s | 取液 nL | 实吞 nL |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|",
]
m = [
    "",
    "## 触唇期间的感觉和运动读数",
    "",
    "[摄入驱动计算](../../endocrine/brain.mjs)将口渴和 BiT 的乘积经过饱和函数调制水味觉响应，再叠加牵张和警觉等影响。表中前三项是触唇时的时间加权平均，后三项是峰值，都是模型量。无触唇时不计算平均。",
    "",
    "| 编号 | 时段 h | 口渴 | BiT | 水味觉增益 | MN 活动 | 伸吻 | 口泵 |",
    "|---|---|---:|---:|---:|---:|---:|---:|",
]
for i in [1, *pick]:
    f = f"water-{i}"
    if "--partial" in sys.argv and not (out / (f + ".json")).exists():
        continue
    v = read(f)
    a = read(f"1-{i:02}-normal")
    assert (
        v["checked"] == 336
        and v["tag"] == h.hexdigest() + a["id"]
        and v["cpu"] > 0
        and v["peak"] > 0
    )
    for j, z in enumerate(v["stats"]):
        start, end = (0, 9) if j == 0 else (9, 28)
        p, q = [a["trace"][12 * at] for at in [start, end]]
        assert (
            abs(z["drank"] - (q["flies"][0]["drank"] - p["flies"][0]["drank"])) < 1e-6
        )
        assert abs(z["withdraw"] - (p["stock"][2] - q["stock"][2]) * 150) < 1e-6
        assert 0 <= z["contact"] <= z["lip"] <= (end - start) * 3600000
        assert 0 <= z["longest"] <= z["lip"] and 0 <= z["awake"] + z["cold"] <= z["lip"]
        assert all(x is None or math.isfinite(x) for x in z.values())
        left = f"| [1-{i:02}]({f}.json) | {start}–{end} | "
        lines.append(
            left
            + " | ".join(
                f"{z[k]/1000:.2f}"
                for k in ["foot", "lip", "awake", "cold", "longest", "contact"]
            )
            + f" | {z['withdraw']:.4f} | {z['drank']:.4f} |"
        )
        m.append(
            left
            + (
                " | ".join(f"{z[k]/z['lip']:.4f}" for k in ["thirst", "biT", "gate"])
                + " | "
                + " | ".join(f"{z[k]:.4f}" for k in ["peak", "hinge", "pump"])
                if z["lip"]
                else "— | — | — | — | — | —"
            )
            + " |"
        )
        if j:
            print(lines[-1], m[-1])
if "--partial" in sys.argv:
    sys.exit()
lines += m + ["", "这些是按既有观察挑选的时段。样本只覆盖第 28 小时以前，不能由它们推断其他起点从未接触过独立水源。"]
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "water.md").read_text() == text
else:
    (out / "water.md").write_text(text)
