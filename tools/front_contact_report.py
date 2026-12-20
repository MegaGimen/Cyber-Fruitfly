"""Quantify physical contacts independently of flight or navigation labels."""
import json, math, hashlib, sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / "results/night"
read = lambda f: json.loads((out / f).read_bytes())
ref = read("saturation.json")
trial = read("front-touch.json")
names = dict(
    revert="撤下新增接触",
    intact="触角和前足",
    antenna="仅补触角",
    legs="仅补前足",
    noTLA="关闭 TLA",
    noMDN="关闭 MDN",
    none="撤下全部刚毛",
    unit="两侧接触、照度增益 1",
)
h = hashlib.sha256(ref["tag"].encode())
for part in ["contact.mjs", "contact_trials.mjs", "CONTACT.md", "gain.mjs"]:
    h.update((root / "dimming" / part).read_bytes())
assert h.hexdigest() == trial["hash"]
assert (
    list(trial["arms"]) == list(names)
    and trial["hours"] == [39, 16]
    and trial["seconds"] == 300
)
lines = [
    "# 接触到墙面后的退行与找食",
    "",
    "[条件和假设](../../dimming/CONTACT.md) · [16 次完整记录](front-touch.json) · [原有光照干预](saturation.md)",
    "",
    "相同个体的两个时刻各自观察 300 秒。用已有触角采气点和前足味觉采样点的运动计算几何接触。这里把两者作为原有前部刚毛输入的代理，并未证明实际的触角感受器通过这些神经进入 TLA。关闭新增接触时，原始状态、起落和末态与之前的数字实验相同。各神经列是整个窗口的时间平均活动。左右混合为双侧均值。",
    "",
    "| 时刻 h | 处理 | 触角 s | 前足 s | 信号改变 s | TLA | MDN | 触壁 s | 起飞 | 接地 | 伸足并减速 | 食物 nL | 水 nL | 末能量 |",
    "|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
summary = {}
for (hour, arm), row in zip(
    [(q, k) for q in [39, 16] for k in names], trial["rows"], strict=True
):
    assert (row["hour"], row["arm"]) == (hour, arm)
    refrow = next(
        v for v in ref["rows"] if v["hour"] == hour and v["arm"] == "original"
    )
    if arm == "revert":
        for field in ("finish", "events", "carry", "air", "rim"):
            assert row[field] == refrow[field]
    assert row["error"] < 1e-5 and row["carry"] == int(hour == 16)
    m = row["meter"]
    assert 0 <= m["changed"] <= m["either"] <= 300000
    assert max(m["foreleg"], m["antenna"]) <= m["either"] <= m["foreleg"] + m["antenna"]
    if arm in ("revert", "none", "legs"):
        assert not m["antenna"]
    if arm in ("revert", "none", "antenna"):
        assert not m["foreleg"]
    hist = row["history"]
    assert len(hist) == 300 and row["finish"]["second"] == hour * 3600 + 300
    assert all(
        len(v) == 14
        and all(map(math.isfinite, v))
        and v[0] == hour * 3600000 + (i + 1) * 1000
        for i, v in enumerate(hist)
    )
    for y, x in zip(hist, hist[1:]):
        assert all(x[k] >= y[k] for k in range(6, 14))
    z = row["finish"]["flies"][0]
    a = refrow["initial"]["flies"][0]
    for k, j in [(4, "e"), (5, "w"), (6, "consumed"), (7, "drank")]:
        assert abs(hist[-1][k] - z[j]) < 1e-7
    assert abs(hist[-1][11] - m["changed"]) < 1e-7
    diff = lambda k: z["motor"][k] - a["motor"][k]
    assert diff("sustained") == len(row["events"]) - row["carry"]
    assert diff("landings") == sum(e["touch"] is not None for e in row["events"])
    assert diff("resolved") == sum(
        e["extension"] and e["slowing"] for e in row["events"] if e["touch"] is not None
    )
    food = z["consumed"] - a["consumed"]
    water = z["drank"] - a["drank"]
    summary[hour, arm] = dict(
        start=diff("sustained"), rim=row["rim"], energy=z["e"], food=food
    )
    lines.append(
        f"| {hour} | {names[arm]} | {m['antenna']/1000:.2f} | {m['foreleg']/1000:.2f} | {m['changed']/1000:.2f} | {m['tla']/300000:.4f} | {m['mdn']/300000:.4f} | {row['rim']/1000:.2f} | {diff('sustained')} | {diff('landings')} | {diff('resolved')} | {food:.2f} | {water:.2f} | {z['e']:.3f} |"
    )
passed = (
    all(summary[t, "intact"]["start"] > 0 for t in (16, 39))
    and sum(summary[t, "intact"]["rim"] for t in (16, 39))
    < sum(summary[t, "revert"]["rim"] for t in (16, 39))
    and summary[39, "intact"]["food"] > 0
    and summary[39, "intact"]["energy"] > summary[39, "revert"]["energy"]
)
lines += [
    "",
    "主要假设"
    + ("通过" if passed else "未通过")
    + "事先登记的条件。第 16 小时的起点在空中，落地多于起飞是可能的。单独给一类传入的结果只能用于定位。不能把同一条轨迹的副本当成独立动物。",
]
s = "\n".join(lines) + "\n"
path = out / "front-touch.md"
if "--check" in sys.argv:
    assert path.read_text() == s
else:
    path.write_text(s)
print("Matched touch evidence 16 intervals", passed)
