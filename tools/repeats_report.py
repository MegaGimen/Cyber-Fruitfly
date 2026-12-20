"""Independent check against the released 48-hour experiment, stopped at death."""
from pathlib import Path
import json, hashlib, sys, math
from statistics import median

base = Path(__file__).resolve().parents[1]
folder = base / "results/night"
read = lambda f: json.loads(f.read_bytes())
data = read(folder / "frequent.json")
d = read(folder / "floor1/days/1-12-normal.json")
h = hashlib.sha256(d["hash"].encode() + (base / "sustained/repeats.mjs").read_bytes())
assert data["digest"] == h.hexdigest()
assert data["tag"] == d["hash"]
assert data["start"] == 39 * 3600000 and data["end"] == data["start"] + 300000
trace = {round(x["second"] * 1000): x for x in d["book"]["trace"]}
assert data["ref"] == trace[data["end"]]
names = dict(
    original="原始暗处",
    light="只增加照明",
    noOA="撤掉 OA 调制",
    noInitiation="撤掉启动募集",
    noRecruit="同时撤掉觅食招募",
    noEscape="撤掉逃逸输入",
    noOdor="撤掉气味",
    noGround="去掉近地压力",
    noWing="撤掉翼负荷维持",
    noWind="撤掉触角维持",
)
assert list(data["arms"]) == list(names)
text = [
    "# 为什么这只果蝇会在暗处反复起飞",
    "",
    "[预先说明](../../sustained/NIGHT.md) · [逐秒状态和起飞前神经读数](frequent.json) · [原始生存记录](floor1/days/1-12-normal.json)",
    "",
    "第 39 个小时结束时，按原日程移动独立水源。分开前的状态完全相同，分开后各运行 300 秒。原组在第 39 小时 5 分的全部保存字段与连续运行一致。触地计数包括没有伸足或没有减速的事件。OA 为章鱼胺通路。表中 OA 是确认起飞事件的起始时刻神经读数的中位数。",
    "",
    "| 处理 | 起飞 | 接地 | 伸足且减速 | 复飞 | 空中 s | 贴壁 s | 食物 nL | 水 nL | 末能量 | 起点 OA |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for arm, row in zip(names, data["rows"], strict=True):
    assert row["initial"] == trace[data["start"]] and row["arm"] == arm
    assert row["finish"]["second"] * 1000 == data["end"] and len(row["seconds"]) == 300
    if arm in ("original", "noEscape"):
        assert row["finish"] == data["ref"]
    a, z = (row[k]["flies"][0] for k in ("initial", "finish"))
    diff = lambda k: z["motor"][k] - a["motor"][k]
    assert diff("sustained") == len(row["events"])
    assert all(
        len(x) == len(data["columns"]) and all(map(math.isfinite, x))
        for x in row["seconds"]
    )
    assert all(
        abs(x["samples"][-1][0] - x["e"]["start"] * 1000) < 1e-5 for x in row["events"]
    )
    land = [x["e"] for x in row["events"] if x["e"]["touch"] != None]
    assert len(land) == diff("landings")
    assert diff("resolved") == sum(q["extension"] and q["slowing"] for q in land)
    assert all(0 <= row[k] <= 300000 for k in ("nearRoof", "air", "awake", "strike"))
    oa = [u["samples"][-1][12] for u in row["events"]]
    value = f"{median(oa):.3f}" if oa else "—"
    text.append(
        f"| {names[arm]} | {len(oa)} | {len(land)} | {diff('resolved')} | {diff('repeat')} | {row['air']/1000:.2f} | {row['strike']/1000:.2f} | {z['consumed']-a['consumed']:.2f} | {z['drank']-a['drank']:.2f} | {z['e']:.3f} | {value} |"
    )
text += [
    "",
    "撤掉逃逸信号没有改变该段的起飞或末状态。阻断启动或 OA 信号后没有起飞，但五分钟内同样没有摄入食物。不能把阻止飞行当作解决觅食的办法。单独照亮后有实际摄入，同时影响了视觉定位、壁面反馈、唤醒与起飞，无法从一次亮暗差异认定其中一项足以解释死亡。",
    "",
    "这些窗口来自同一只个体的复制状态。切断只用于检验，长期求解器不读取此表。",
]
path = folder / "frequent.md"
s = "\n".join(text) + "\n"
if "--check" in sys.argv:
    assert path.read_text() == s
else:
    path.write_text(s)
print("All ten treatments and the original 300 s endpoint verified")
