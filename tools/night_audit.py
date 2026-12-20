"""Re-score day and night from successive cumulative readings, without inferring flight direction from sampled positions."""
from collections import Counter
from pathlib import Path
import json, sys, math

repo = Path(__file__).resolve().parents[1]
src = repo / "results/cohort"
out = repo / "results/night"
ids = [
    a["id"]
    for a in json.loads((src / "frozen.json").read_text())["cases"]
    if a["cfg"]["control"] == "normal"
]
col = "sustained air landings legs slowing resolved repeat ceiling roofSeconds wallSeconds".split()


def collect(key):
    d = json.loads((src / (key + ".json")).read_bytes())
    assert d["id"] == key and d["status"] == "finished"
    trace = d["trace"]
    acc = [Counter(), Counter()]
    bins = Counter()
    for old, new in zip(trace, trace[1:]):
        t = old["second"]
        l = int(new["light"])
        # Light is applied at the beginning of the step. A reading at
        # 12:00:00 still corresponds to the preceding light interval.
        assert l == int((t % 86400) < 43200)
        p = old["flies"][0]["motor"]
        q = new["flies"][0]["motor"]
        acc[l]["seconds"] += new["second"] - t
        for k in col:
            delta = q[k] - p[k]
            assert delta >= -1e-9
            acc[l][k] += delta
        bins[int(t // 3600)] += q["sustained"] - p["sustained"]
    for k in col:
        assert abs(sum(g[k] for g in acc) - d["state"]["flies"][0]["motor"][k]) < 1e-5
    peak = max(bins, key=bins.get)
    return dict(
        id=key, light=dict(acc[1]), dark=dict(acc[0]), maxHour=peak, maxCount=bins[peak]
    )


def write(file, text):
    if "--check" in sys.argv:
        assert file.read_text() == text
    else:
        file.write_text(text)


rows = [collect(k) for k in ids if (src / (k + ".json")).exists()]
group = [Counter(), Counter()]
lines = [
    "# 两昼夜试验中的飞行和触地",
    "",
    "这里只看已跑完的正常组。每相邻两个五分钟采样点相减，按区间实际照明汇总。死亡提前结束的个体只算有数据的区间。起飞与接地分别计入事件发生的区间。接地不保证减速或伸足。",
    "",
    "| 个体 | 光照 | 时长 h | 起飞 | 复飞 | 无支撑振翅 s | 接地 | 伸足 | 减速 | 两者都有 | 翅触顶 s | 翅触壁 s |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for q in rows:
    for i, k in [(1, "light"), (0, "dark")]:
        a = Counter(q[k])
        if not a["seconds"]:
            continue
        group[i].update(a)
        ident = q["id"]
        lines.append(
            f"| [{ident}](../cohort/{ident}.json) | {'明' if i else '暗'} | {a['seconds']/3600:.2f} | {a['sustained']} | {a['repeat']} | {a['air']:.2f} | {a['landings']} | {a['legs']} | {a['slowing']} | {a['resolved']} | {a['roofSeconds']:.2f} | {a['wallSeconds']:.2f} |"
        )
lines += ["", "## 两种结果分开判断", ""]
for i in [1, 0]:
    a = group[i]
    lines.append(
        f"- {'明' if i else '暗'}期合计 {a['seconds']/3600:.2f} 小时，{a['sustained']} 次飞行，按观察时长折算每小时 {a['sustained']*3600/a['seconds']:.2f} 次。{a['landings']} 次触地，其中 {a['resolved']} 次既有伸足也有减速。"
    )
lines += [
    "",
    "原[起飞判据](../../observe/world/flights.mjs)要求离开支撑后振翅至少 50 ms、升高至少 0.75 mm、平均气动力达到体重的三成。复飞另要求发生过足端承重。原[接地判读](../../habitat/thorax.mjs)要求下降末速比下降峰值至少低一成且伸足先于接地。这些量在模拟每一步更新。五分钟位置采样无法辨认每一次跳跃。每小时的飞行次数也不能和论文中飞入摄像区的次数直接互换。",
    "",
    "1-01 第 15 至 16 小时出现 503 次飞行确认，两边界的累计起飞数分别为 5 和 508，累计完成减速和伸足的次数都为 5。2-01 的暗期同样没有出现完整着陆。两只均达到了原定的生存判据。这个反例要求重新验证黑暗中的飞行控制，原有明期结果保留。",
    "",
    "[2026 年飞行研究](https://doi.org/10.1242/jeb.251675)在持续极暗条件下观测到的飞行事件比明处少，飞行中腿部伸开。视野突然变暗也会诱发减速和伸足。试验通过进入相机区域记录飞行，样本与这里的小室规格不同。详见[复查计划](../../night/PROTOCOL.md)。",
    "",
    "查看[503 次离地的逐次重算](incident.md)、[七种恢复条件](incident.json)以及[独立明暗对照](preliminary.md)。",
    "",
    "复查使用 `python3 tools/night_audit.py --check`。本页按完整的正常个体记录自动更新。[原 G2 计分](../cohort/README.md)使用预先登记的判据。",
]
write(out / "README.md", "\n".join(lines) + "\n")
write(out / "summaries.json", json.dumps(rows, indent=2, ensure_ascii=False) + "\n")
print("Light and dark intervals verified", len(rows), "individuals")
