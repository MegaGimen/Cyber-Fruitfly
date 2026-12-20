"""Independently check a burst of starts and the replay at identical state."""
from pathlib import Path
import sys, json, math
from statistics import median

R = Path(__file__).resolve().parents[1]
D = R / "results/night"
read = lambda key: json.loads((D / (key + ".json")).read_bytes())
x = read("reconstruction")
y = read("incident")
orig = read("../cohort/1-01-normal")
assert x["revision"] == orig["revision"] == y["revision"]
assert x["id"] == y["id"] == orig["id"]
assert x["comparedAtFiveMinutes"] == 192
assert x["startHour"] == 15 and x["endHour"] == 16
assert (y["at"], y["end"]) == (55200, 55500)
t = orig["trace"]


def motor(n):
    return t[n]["flies"][0]["motor"]


def change(k):
    return motor(192)[k] - motor(180)[k]


assert not any(z["light"] for z in t[180:193])
events = x["events"]
assert len(events) == change("sustained") == change("landings") == change("repeat")
assert sum(e["ceilingSubsteps"] for e in events) == change("ceiling")
assert sum(e["slowing"] for e in events) == change("slowing")
assert sum(e["extension"] for e in events) == change("legs")
assert sum(e["extension"] * e["slowing"] for e in events) == change("resolved")
labels = x["labels"]
a = x["rows"]
assert all(len(pt) == len(labels) and all(map(math.isfinite, pt)) for pt in a)
assert all(abs(v[0] - u[0] - v[1] / 1000) < 1e-6 for u, v in zip(a, a[1:]))
assert 29.9 < a[-1][0] - a[0][0] <= 30.001
assert abs(a[0][0] - events[0]["start"] - 0.04) < 1e-6
dur = lambda e: round(e["touch"] - e["start"], 6)
for i, e in enumerate(events):
    assert e["start"] >= 54000 and e["touch"] <= 57600 and dur(e) >= 0.05
    assert (
        e["actuatorPulses"] > 0
        and e["impulse"] > 0
        and e["precedingSupport"] >= 0.079999
    )
    if i:
        assert events[i - 1]["touch"] < e["start"]
    assert e["slowing"] == (e["peakDown"] > 1 and e["impact"] < 0.9 * e["peakDown"])
    assert e["extension"] == (
        e["touchReach"] > 0.025
        and e["firstReach"] != None
        and e["firstReach"] < e["touch"]
    )
assert x["cpu"] > 0 and x["wall"] > 0 and x["peakKiB"] > 0
short = sum(dur(e) <= 0.1 for e in events)


def number(k):
    return sum(bool(e[k]) for e in events)


def fmt(v):
    return f"{v:.2f}"


out = [
    "# 为什么一小时内会有这么多次起飞记录",
    "",
    "[原始 48 小时记录](../cohort/1-01-normal.json) · [逐次事件和 30 秒逐步数据](reconstruction.json) · [从同一状态重算](incident.json) · [诊断方法](../../night/PROTOCOL.md)",
    "",
    f"第 15 至 16 小时共确认 {len(events)} 次离地和 {change('landings')} 次接地。{short} 次从离地到接地不超过 100 ms，{sum(dur(e)>=1 for e in events)} 次至少持续一秒。离地到接地时长的中位数为 {median(map(dur,events))*1000:.0f} ms。全小时没有一段持续净空超过 {max(e['clear']for e in events):.2f} 秒。不能把这些离地都理解成长距离飞行。",
    "",
    "## 从原初态重新计算",
    "",
    f"使用原来的冻结版本，模拟至第 16 小时。起点和随后的 {x['comparedAtFiveMinutes']} 个五分钟采样逐字段一致。第 15 至 16 小时保留全部起落事件，首段逐步数据自第 {a[0][0]:.2f} 秒起，含 {len(a)} 步。进程最高驻留内存 {x['peakKiB']/1024:.1f} MiB，累计 CPU {x['cpu']:.1f} 秒，有效用时 {x['wall']:.1f} 秒。重建中断过一次，回退到第 15 小时的检查点，被舍弃的部分小时不计耗时。",
    "",
    f"每次确认都需要至少 5 个连续无支撑且振翅的 10 ms 样本、相对支撑点至少 0.75 mm 的上升，以及平均超过体重三成的竖直气动力。除第一轮以外，前一次实际支撑时间最短 {min(e['precedingSupport'] for e in events[1:]):.2f} 秒，中位数 {median(e['precedingSupport'] for e in events[1:]):.2f} 秒。它们之间有一段真实承重，单次接触造成的连续颤动解释不了全部计数。确认到落地间的 air、peak 和 rims 从达到门槛的那步起记录。这里使用最初离地的 start 和实际接地的 touch 作时间差，不用较短的 air 估计整段时长。",
    "",
    f"确认至接地有 {number('rims')} 段记录过躯体边界接触，{number('ceilingSubsteps')} 段测到触顶，{number('clear')} 段出现过四周净空大于 4 mm。触顶子步数和边界接触持续步数不同，计数可能重叠。接触下降速度中位数为 {median(e['impact'] for e in events):.1f} mm/s。有 {number('slowing')} 段的接地速度低于该段此前下降峰值的九成，{number('extension')} 段达到提前伸足标准。速度下降本身不能证明神经主动制动。",
    "",
    "## 同一个体的五分钟对照",
    "",
    "在第 15 小时 20 分恢复完整状态，保留原身体、神经活动、资源和随机数状态。每组在恢复后安装指定替代回路，新传感器从静息开始。所有组均在第 15 小时 25 分结束。选择这段是因为已知有异常，不能据此估计新个体的发生率。原版所有接地事件与长时重算逐字段一致。",
    "",
    "| 改动 | 高唤醒 s | 近外墙 s | 离地 | 靠墙离地 | 跳肌有脉冲 | 起飞信号强 | 接地 | 伸足 | 减速 | 两项均有 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
names = {
    "original": "原版",
    "full": "光照全量调制",
    "half": "光照半量调制",
    "flat": "再保留视动基线",
    "reaction": "再加入翅反力和损失",
    "flow": "再接触角气流",
    "pressure": "再接翅负荷与延迟",
}
assert [z["mode"] for z in y["rows"]] == list(names)
for q in y["rows"]:
    name = q["mode"]
    ev = [z["measured"] for z in q["events"]]
    pre = [z["pre"] for z in q["events"]]
    if q["ongoing"]:
        pre.append(q["ongoing"])
    assert q["final"]["second"] == y["end"]
    assert q["starts"] == len(pre) == (len(ev) + int(bool(q["ongoing"])))
    assert q["cpu"] > 0
    if name == "original":
        assert q["final"] == t[185]
        assert ev == [
            e for e in events if e["start"] >= y["at"] and e["touch"] <= y["end"]
        ]
    assert all(
        abs(e["start"] - p["start"]) < 1e-6 and p["confirm"] < e["touch"]
        for e, p in zip(ev, pre)
    )
    assert all(
        p["jumpPulses"] >= 0 and p["confirm"] - p["start"] > 0.039999 for p in pre
    )
    s = q["seconds"]
    out.append(
        f"| {names[name]} | {s['awake']:.2f} | {s['near']:.2f} | {len(pre)} | {sum(p['border']<3 for p in pre)} | {sum(p['jumpPulses']>0 for p in pre)} | {sum(p['before']>.5 for p in pre)} | {len(ev)} | {sum(e['extension'] for e in ev)} | {sum(e['slowing'] for e in ev)} | {sum(e['extension']*e['slowing'] for e in ev)} |"
    )
out += [
    "",
    "唤醒读数大于 0.5 计高唤醒。躯体中心距离最近外墙小于 3 mm 计近墙，不含内部障碍。跳肌脉冲统计从离地前约 300 ms 到确认离地，强启动信号指离地及之前约 300 ms 内的启动池输出峰值大于 0.5。两种读数均可独立于实际离地。靠墙计数依赖靠墙暴露时间，不能单凭比例宣称由墙触发起飞。",
    "",
    "原始个体的多次短暂离地伴有新的腿部运动信号。把照明调制开到全量时，这段时间没有飞行，因而也没有着陆可供判断。半量调制保留起飞并出现伸足，仍有大量下降未减速。各组从首次差异后，触角、足部、温度、运动和环境暴露都会继续相互影响。",
    "",
    "复现使用 `node night/reconstruct.mjs`、`node night/incident.mjs`，最后运行 `python3 tools/incident_report.py --check`。",
]
path = D / "incident.md"
text = "\n".join(out) + "\n"
if "--check" in sys.argv:
    assert path.read_text() == text
else:
    path.write_text(text)
print("Checked all", len(events), "landings and", len(names), "matched exposures")
