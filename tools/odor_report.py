"""Inspect every paired trial, including olfactory losses and failures."""
import json, math, sys
from pathlib import Path

base = Path(__file__).resolve().parents[1] / "results/life"
early = json.loads((base / "wind.json").read_text())
new = json.loads((base / "wind-trace.json").read_text())
assert len(early["rows"]) == 96 and len(new["rows"]) == 132
labels = {
    "intact": "正常风场",
    "odorless": "无挥发物",
    "smell": "嗅觉断路",
    "JO": "风向输入断路",
    "pulse": "暂停释放 0.8 秒",
    "shift": "气味源和横风同时换侧",
    "detour": "高墙侧路",
    "loss": "双触角清洁空气 0.8 秒",
    "noTrace": "清洁空气，关闭短时痕迹",
    "gapMove": "清洁空气，液滴同时换侧并移远",
    "plain": "同上，关闭双侧对比调制",
}


def inspect(data):
    assert not set(data["holdout"]) & set(data["development"])
    rows = data["rows"]
    for r in rows:
        assert len(r["series"]) * 5 == r["steps"]
        assert all(math.isfinite(v) for t in r["series"] for v in t)
        assert r["intake"] >= 0
        if r["firstSip"]:
            assert r["firstLip"] and r["firstLip"] <= r["firstSip"] and r["intake"] > 0
        if r["kind"] in ("loss", "noTrace", "gapMove", "plain"):
            assert (
                len([t for t in r["series"] if 30 < t[0] <= 110 and t[4] == t[5] == 0])
                == 16
            )
        if r["kind"] in ("odorless", "smell"):
            assert r["peak"] == 0
    out = {}
    for key in {r["kind"] for r in rows}:
        group = [r for r in rows if r["kind"] == key and r["seed"] in data["holdout"]]
        assert len(group) == 6 and {(x["side"], x["seed"]) for x in group} == {
            (i, j) for i in (-1, 1) for j in data["holdout"]
        }
        out[key] = group
    return out


def n(rows, k="firstSip"):
    return sum(bool(r[k]) for r in rows)


orig = inspect(early)
group = inspect(new)
assert not set(new["holdout"]) & set(early["holdout"])
for state in (group, orig):
    for k in ("intact", "pulse", "shift", "detour"):
        assert n(state[k]) >= 4
    for k in ("odorless", "smell"):
        assert n(state[k]) < n(state["intact"])
    assert all(r["clearance"] > 0 and r["around"] > 0 for r in state["detour"])
assert n(group["loss"]) > n(group["noTrace"])
assert n(group["gapMove"]) > n(group["plain"])
assert all(
    r["recovered"] and r["firstLip"] > r["recovered"]
    for r in group["gapMove"]
    if r["firstSip"]
)
lines = [
    "| 处理 | 进入半径 | 唇瓣接触 | 首次吞咽 | 至少 1 nL | 首次吞咽范围 s |",
    "|---|---:|---:|---:|---:|---:|",
]
for key, label in labels.items():
    rows = group[key]
    times = [x["firstSip"] * 0.01 for x in rows if x["firstSip"]]
    rangeText = f"{min(times):.2f}–{max(times):.2f}" if times else "—"
    lines.append(
        f"| {label} | {n(rows,'firstApproach')}/6 | {n(rows,'firstLip')}/6 | {n(rows)}/6 | {sum(x['intake']>=1 for x in rows)}/6 | {rangeText} |"
    )
table = "\n".join(lines)
report = f"""# 风、气味中断与重新找到液滴

[清单](../../SURVIVAL.md) · [论文与假说](../../essay.md#919-短时气味历史和感官对照) · [全部轨迹](wind-trace.json) · [原始对照](wind.json) · [程序](../../observe/world/plume-study.mjs)

## 关节小室的留出结果

使用 MuJoCo 关节和局部神经投射。初始能量 32%，体水 94%。外界风为 x 方向 −7 mm/s、横风 ±5 mm/s。气味由三维网格随风扩散，每 10 ms 采样真实触角位置，不提供目标坐标。两侧各 3 个留出初态，左右互换共享种子。计数包括全部失败，时间范围只统计已发生的吞咽。

{table}

第 0.30 秒起中断 0.80 秒。暂停释放时旧蒸气仍在空间里。清洁空气只改变触角所在位置的可闻浓度，风和物理接触保留。主试验观察 2.80 秒，高墙和同时移动液滴的两组观察 5.00 秒。清洁空气组有 {sum(r['firstSip']<=110 for r in group['loss'] if r['firstSip'])} 场在恢复输入前已吞咽。它们可能靠原方向和足部接触走完最后一段。另 {sum(r['firstSip']>110 for r in group['loss'] if r['firstSip'])} 场在恢复后开始吞咽。

**同时换侧并向前移 8 mm** 保持原横风。成功的 {n(group['gapMove'])} 场均在气味回到触角后才碰到新液滴。种子 98227 的负侧试验恢复了气味但没有抵达，正侧到 4.93 秒才吞咽，5 秒仅约 0.65 nL。不能把它算成完整一餐。断开风向传入的近距离试验仍能成功，故未证明风向支路在这个距离是必需的。

高墙顶为 39.9 mm，距顶棚仅 0.1 mm。6 场均由侧面经过且无该墙接触，身体参考点经过墙厚区间时最小侧向净空 {min(r['clearance'] for r in group['detour']):.2f} mm。此处没有足够证据证明主动视觉避障。主动避障另有独立验收条件。

## 失败是怎样修复的

原始模型在留出 86537、63793、73499 的清洁空气条件中 {n(orig['loss'])}/6 吞咽，部分个体刚离开气味就起飞。只加短时痕迹后，[两场移远试验](wind-trace-only.json)仍失败。使两个嗅觉中继的左右差对逆风分量产生连续增益调制后，[开发](wind-pilot.json)两侧都找到了。最后用另外三个种子 80857、33739、98227 检查，按相同初态重复断开痕迹或对比增益。保留了高墙、无味、嗅觉断路和风向断路等全部处理。每个数据文件内另列开发种子。

用 `node observe/world/plume-study.mjs` 重做基线，附加 `--trace` 重做候选回路。用 `python3 tools/odor_report.py --check` 核查原始记录。感官冲击和温差对照见[关节感官记录](sensory.json)。
"""
path = base / "wind.md"
if "--check" in sys.argv:
    assert report == path.read_text()
else:
    path.write_text(report)
print("Verified all 228 odor trials.")
