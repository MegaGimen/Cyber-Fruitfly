"""Independent checks for hunger, light and flight at high initiation drive."""
from pathlib import Path
import json, sys, hashlib, math

base = Path(__file__).resolve().parents[1]
p = base / "results/night"


def read(path):
    return json.loads(path.read_bytes())


def save(path, s):
    if "--check" in sys.argv:
        assert path.read_text() == s
    else:
        path.write_text(s)


raw = read(p / "floor1/days/1-12-normal.json")
trace = {round(x["second"] * 1000): x for x in raw["book"]["trace"]}
data = read(p / "saturation.json")
h = hashlib.sha256(raw["hash"].encode())
for key in ["PLAN.md", "gain.mjs", "trials.mjs"]:
    h.update((base / "dimming" / key).read_bytes())
assert h.hexdigest() == data["hash"]
names = dict(
    original="原增益 0.5",
    unit="单位增益",
    quarter="校正 1/4",
    half="校正 1/2",
    three="校正 3/4",
    full="全校正",
    light="照亮",
    blank="照亮并撤掉视野",
    noCompass="照亮并撤掉罗盘地标",
    noWalls="照亮并撤掉水平墙像",
)
assert list(data["treatments"]) == list(names)
assert data["hours"] == [39, 16] and data["seconds"] == 300
table = [
    "# 起飞响应的饱和与照明对照",
    "",
    "[方案与参数核对](../../dimming/PLAN.md) · [十种处理的记录](saturation.json) · [起飞与维持断路](frequent.md) · [连续个体](floor1/days/)",
    "",
    "相同的个体，第 39 小时和第 16 小时各 300 秒。原增益和四种照明对照的神经参数一致。其他五项只改变现有 Tm9 到启动募集的作用强度或饱和形式。所有活动均由外部照明、躯体与神经信号驱动。用原本的温度、消耗和食水状态。",
    "",
    "第 16 小时进入时已经在空中。这一段不算在新起飞次数中，落地仍计入。空中时长包含这段开头。视野撤除后仍有物理碰撞与其他感觉。恢复照明可以影响多个反应，不作为长期实验补救。",
    "",
    "| 小时 | 条件 | 新起飞 | 接地 | 兼具伸足与减速 | 空中 s | 触壁 s | 实吞食物 nL | 水 nL | 末能量 |",
    "|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|",
]
frames = {}
for (hour, k), row in zip(
    [(h, k) for h in data["hours"] for k in names], data["rows"], strict=True
):
    assert row["arm"] == k and row["hour"] == hour
    start = hour * 3600000
    assert row["initial"] == trace[start]
    assert row["carry"] == int(hour == 16)
    assert len(row["history"]) == 300 and all(
        len(t) == len(data["columns"]) and all(map(math.isfinite, t))
        for t in row["history"]
    )
    assert all(t[0] == start + (i + 1) * 1000 for i, t in enumerate(row["history"]))
    if k == "original":
        assert row["finish"] == trace[start + 300000]
    a, z = (row[f]["flies"][0] for f in ("initial", "finish"))
    inc = lambda j: z["motor"][j] - a["motor"][j]
    events = row["events"]
    landed = [e for e in events if e["touch"] != None]
    assert len(events) - row["carry"] == inc("sustained") and len(landed) == inc(
        "landings"
    )
    assert inc("resolved") == sum(q["extension"] and q["slowing"] for q in landed)
    assert row["finish"]["second"] == start * 0.001 + 300
    food = z["consumed"] - a["consumed"]
    water = z["drank"] - a["drank"]
    frames[hour, k] = dict(
        starts=inc("sustained"),
        lands=len(landed),
        joint=inc("resolved"),
        food=food,
        energy=z["e"],
    )
    table.append(
        f"| {hour} | {names[k]} | {inc('sustained')} | {len(landed)} | {inc('resolved')} | {row['air']/1000:.2f} | {row['rim']/1000:.2f} | {food:.2f} | {water:.2f} | {z['e']:.3f} |"
    )


def count(k, m):
    return sum(frames[t, k][m] for t in data["hours"])


checks = {}
for k in list(names)[1:6]:
    checks[k] = dict(
        active=all(frames[t, k]["starts"] > 0 for t in data["hours"]),
        fewer=count(k, "starts") < count("original", "starts"),
        landing=count(k, "lands") >= 5
        and 5 * count(k, "joint") >= 4 * count(k, "lands"),
        food=all(
            frames[t, k]["food"] >= frames[t, "original"]["food"] for t in data["hours"]
        )
        and frames[39, k]["food"] > 0,
        energy=frames[39, k]["energy"] > frames[39, "original"]["energy"],
    )
winner = next((k for k, v in checks.items() if all(v.values())), None)
table += [
    "",
    "## 事前检验",
    "",
    "| 条件 | 两时段均有新起飞 | 合计减少 | 安全着陆比例 | 恢复摄食 | 第 39 小时末能量改善 |",
    "|---|---|---|---|---|---|",
]
for k, v in checks.items():
    table.append(
        "| "
        + names[k]
        + " | "
        + " | ".join("达到" if u else "未达到" for u in v.values())
        + " |"
    )
table += [
    "",
    "选中 " + names[winner] + " 做后续复测。"
    if winner
    else "没有候选满足全部条件。抑制过密起飞未能单独恢复摄食。两个窗口的起点与水源条件不同，不作为独立种子计入生存试验。",
]
save(p / "saturation.md", "\n".join(table) + "\n")
save(
    p / "saturation-scores.json",
    json.dumps(dict(checks=checks, winner=winner), indent=2) + "\n",
)
print("Verified 20 registered intervals; selected", winner)
