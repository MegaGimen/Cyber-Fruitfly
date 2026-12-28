"""Recompute the paired layout and droplet comparisons from complete runs."""

import hashlib
import json
import sys
from pathlib import Path

dir = Path(__file__).resolve().parents[1] / "results/audit"
trials = json.loads((dir / "phase15t_layout.json").read_text())
assert len(trials) == 24 and len({v["seed"] for v in trials}) == 12
for a, b in zip(trials[::2], trials[1::2], strict=True):
    assert b == {**a, "y": -a["y"], "yaw": -a["yaw"]}


def load(stage, name):
    q = json.loads((dir / f"phase15{stage}_{name}.json").read_text())
    assert q["complete"] and not q["gitDirty"] and q["mode"] == name
    assert q["gitHead"].startswith({"s": "efd22be", "t": "2cddcbf"}[stage])
    return q


groups = {
    k: {name: load(k, name) for name in ("field", "pulse", "motion")}
    for k in ("s", "t")
}
assert len({z["harness"] for q in groups.values() for z in q.values()}) == 1


def shots(s):
    d = groups[s]["field"]
    assert d["layout"] == trials and len(d["arms"]) == len(trials)
    for j, t in enumerate(trials):
        q = d["arms"]["trial" + str(j)]
        assert t == q["offset"] and t["scene"] == q["scene"] and not q["cut"]
        assert q["ledger"]["frames"] == 150
        assert (
            q["error"] < 1e-5 and q["ledger"]["swallowed"] == q["foodNL"] + q["waterNL"]
        )
        yield q


left = list(shots("s"))
right = list(shots("t"))


def hit(x):
    return x["foodNL"] + x["waterNL"] > 0


def present(group):
    out = [sum(1 for q in group if k in q["first"]) for k in ("foot", "lip", "swallow")]
    assert out[-1] == sum(map(hit, group))
    return " / ".join(map(str, out))


header = [
    "# 15T · 逐例配对结果",
    "",
    "两版在完全相同的初态上各运行 1.5 秒。每行四次，由两个独立种子各自与左右镜像配对。第一足触、唇触和吞咽独立计数，三者的先后顺序可逐例查证。没有在窗口内摄入的个体保留在分母中。",
    "",
    "| 液滴 | S 足 / 唇 / 吞咽 | T 足 / 唇 / 吞咽 | S / T 合计吞咽 nL |",
    "| --- | --- | --- | --- |",
]
names = {
    "dropHalf": "糖 0.5 µL",
    "dropFruit": "糖 1 µL",
    "dropSmall": "糖 0.2 µL",
    "dropSip": "水 0.6 µL",
    "dropTaste": "水 0.5 µL",
    "dropDry": "水 0.2 µL",
}
assert set(names) == {r["scene"] for r in trials}
for k, n in names.items():
    s, t = ([q for q in trial if q["scene"] == k] for trial in [left, right])
    assert len(s) == len(t) == 4

    def total(group):
        return sum(q["ledger"]["swallowed"] for q in group)

    header.append(
        f"| {n} | {present(s)} | {present(t)} | {total(s):.3f} / {total(t):.3f} |"
    )
a, b = (
    groups["s"]["motion"]["arms"]["original"],
    groups["t"]["motion"]["arms"]["original"],
)
silent = groups["t"]["motion"]["arms"]["silent"]
increased = [
    i for i, (l, r) in enumerate(zip(left, right, strict=True)) if hit(r) and not hit(l)
]
lost = [
    i for i, (l, r) in enumerate(zip(left, right, strict=True)) if hit(l) and not hit(r)
]


def labels(rows):
    return "、".join(str(i) for i in rows) or "无"


header += [
    "",
    f"S 版有 {sum(map(hit, left))} 次发生摄入，T 版有 {sum(map(hit, right))} 次。T 版新增摄入的编号为 {labels(increased)}，失去摄入的编号为 {labels(lost)}。镜像共用种子，不能按 24 个独立样本计算。",
    "",
    "另以固定初态比较 S、T 和静默新增细胞的 T，吞咽量依次为 "
    + "、".join(f"{v['foodNL']:.4f}" for v in [a, b, silent])
    + " nL。静默时保留原始接触分母。",
    "",
    "[布局](phase15t_layout.json) · [S 原始记录](phase15s_field.json) · [T 原始记录](phase15t_field.json) · [S 固定场景](phase15s_motion.json) · [T 固定场景](phase15t_motion.json) · [刺激 S](phase15s_pulse.json) · [刺激 T](phase15t_pulse.json)",
    "",
    "## 全部 24 次",
    "",
    "| 编号 | 初态 | 种子 | 侧向起点变化 mm | S 吞咽 nL | T 吞咽 nL | S 首次唇触 ms | T 首次唇触 ms |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
]
for j, (row, u, v) in enumerate(zip(trials, left, right, strict=True)):
    header.append(
        f"| {j} | {names[row['scene']]} | {row['seed']} | {row['y']:+.4f} | {u['ledger']['swallowed']:.4f} | {v['ledger']['swallowed']:.4f} | {u['first'].get('lip', '—')} | {v['first'].get('lip', '—')} |"
    )
body = "\n".join(header) + "\n"
target = dir / "phase15t_compare.md"
if "--check" in sys.argv:
    assert target.read_text() == body
else:
    target.write_text(body)
print(target, hashlib.sha256(body.encode()).hexdigest())
