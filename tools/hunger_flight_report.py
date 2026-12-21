"""Quantify exposure by pre-window signal without assigning a causal threshold."""
import json, hashlib, math, sys
from pathlib import Path
from collections import defaultdict

root = Path(__file__).resolve().parents[1]
out = root / "results/night"


def read(k):
    return json.loads((out / (k + ".json")).read_bytes())


h = hashlib.sha256()
for k in ["hunger.mjs", "HUNGER.md", "../motor/initiation.mjs"]:
    h.update((root / "dimming" / k).read_bytes())
names = dict(revert="原始", composite="撤综合项", direct="撤直接项", remove="两者均撤")
arms = dict(
    revert={},
    composite=dict(composite=True),
    direct=dict(direct=True),
    remove=dict(composite=True, direct=True),
)
lines = [
    "# 饥饿活动与离地募集",
    "",
    "[原始假设](../../dimming/HUNGER.md) · [三只近地力版](floor1/days/) · [激素与觅食](../../essay.md)",
    "",
    "用每个五分钟窗口开始时的综合饥饿活动分层，统计下一窗口新确认离地次数和实际暴露时长，包括睡眠和死亡前的不足五分钟。按原始时钟切分明暗。分层是在观测后提出，不能用阈值判定该不该飞。可比较层内频率与时长，但这些时段来自相同三只，不能作独立动物统计。",
    "",
    "| 分界值 | 光照 | 低活动时长 h | 低活动起飞 | 次/h | 高活动时长 h | 高活动起飞 | 次/h |",
    "|---:|---|---:|---:|---:|---:|---:|---:|",
]
exposure = defaultdict(float)
freq = defaultdict(int)
traces = {}
for i in (1, 2, 3):
    trace = read(f"floor1/days/{i}-12-normal")["book"]["trace"]
    traces[i] = {v["second"]: v for v in trace}
    for u, v in zip(trace, trace[1:]):
        a = u["flies"][0]
        b = v["flies"][0]
        dt = v["second"] - u["second"]
        assert 0 < dt <= 300.000001
        launch = b["motor"]["sustained"] - a["motor"]["sustained"]
        assert launch >= 0
        for cut in [0.8, 0.9, 0.95]:
            key = (cut, int(u["second"] % 86400 < 43200), int(a["hunger"] >= cut))
            exposure[key] += dt / 3600
            freq[key] += launch
for cut in [0.8, 0.9, 0.95]:
    for light in [1, 0]:
        row = []
        for level in (0, 1):
            key = (cut, light, level)
            t = exposure[key]
            n = freq[key]
            row.extend([f"{t:.2f}", str(n), f"{n/t:.2f}" if t else "—"])
        lines.append(f"| {cut} | {'明' if light else '暗'} | " + " | ".join(row) + " |")
print("\n".join(lines[10:12]))
lines += [
    "",
    "## 仅在启动募集处干预",
    "",
    "每个窗口 300 秒。AKHR 活动仍会调节综合饥饿输入，撤直接项只阻断它在起飞募集处的单独贡献。各活动列为时间加权均值。承重移动只计步末有支撑时的水平距离。",
    "",
    "| 记录 | 处理 | 综合饥饿 | AKHR | OA | 起飞 | 降落 | 伸足减速 | 承重移动 mm | 触边 s | 摄入 nL | 末能量 |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
stats = {}
partial = "--partial" in sys.argv
for i in [1, 2, 3]:
    for t in [16, 39]:
        key = f"{i}-12-normal"
        f = f"hunger-{key}-{t}"
        if partial and not (out / (f + ".json")).exists():
            continue
        d = read(f)
        assert (
            d["version"] == h.hexdigest()
            and d["id"] == key
            and d["hour"] == t
            and d["arms"] == arms
        )
        assert [r["arm"] for r in d["rows"]] == list(names)[: len(d["rows"])] and (
            len(d["rows"]) == 4 or partial
        )
        ref = read(f"joint-{key}-{t}")
        assert ref["tag"] == d["tag"]
        for r in d["rows"]:
            arm = r["arm"]
            assert (
                r["init"] == traces[i][t * 3600]
                and r["finish"]["second"] == t * 3600 + 300
            )
            assert r["error"] < 1e-5 and len(r["path"]) == 300
            if arm == "revert":
                assert r["finish"] == traces[i][t * 3600 + 300]
                for k in ["air", "carry", "events", "wall"]:
                    assert r[k] == ref["rows"][0][k]
            m = r["meter"]
            assert all(0 <= m[k] <= 300000 for k in ["oa", "hunger", "akhr"])
            a = r["init"]["flies"][0]
            b = r["finish"]["flies"][0]
            delta = lambda k: b["motor"][k] - a["motor"][k]
            n = delta("sustained")
            land = delta("landings")
            safe = delta("resolved")
            assert n == len(r["events"]) - r["carry"]
            assert land == sum(e["touch"] is not None for e in r["events"])
            assert safe == sum(
                e["extension"] and e["slowing"]
                for e in r["events"]
                if e["touch"] is not None
            )
            assert abs(r["path"][-1][-1] - m["ground"]) < 1e-7
            food = b["consumed"] - a["consumed"]
            stats[i, t, arm] = (n, food, b["e"])
            lines.append(
                f"| [{i} 号 {t} h]({f}.json) | {names[arm]} | {m['hunger']/300000:.3f} | {m['akhr']/300000:.3f} | {m['oa']/300000:.3f} | {n} | {land} | {safe} | {m['ground']:.2f} | {r['wall']/1000:.2f} | {food:.2f} | {b['e']:.5f} |"
            )
print(len(stats), "paired runs checked")
if partial:
    sys.exit()
assert len(stats) == 24


def count(k):
    return sum(u[0] for (_, _, a), u in stats.items() if a == k)


wins = losses = 0
for i in [1, 2, 3]:
    for t in [16, 39]:
        n, a, e = stats[i, t, "revert"]
        m, b, z = stats[i, t, "composite"]
        wins += a == 0 and b > 1 and z > e
        losses += b == 0 and a > 1 and e > z
passed = 0 < count("composite") < count("revert") and wins > 0
lines += [
    "",
    f"仅撤综合项时，起飞总数由 {count('revert')} 变成 {count('composite')}。在原本未进食而新增实吞超过 1 nL 并提高末能量的配对中，有 {wins} 个正向和 {losses} 个反向。"
    + ("达到" if passed else "未达到")
    + "预登记的短时条件。单次干预的窗口并不能证明整日生存改善。",
]
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "hunger.md").read_text() == text
else:
    (out / "hunger.md").write_text(text)
