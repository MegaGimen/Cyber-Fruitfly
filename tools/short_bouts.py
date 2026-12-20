"""Score all copies of the four departures observed from 11.5h through 11h35."""
from collections import Counter
from statistics import median
import hashlib, json, sys, math
from pathlib import Path

base = Path(__file__).resolve().parents[1]
out = base / "results/night"
data = json.loads((out / "short-bouts.json").read_bytes())
assert (
    hashlib.sha256((base / "sustained/matched.mjs").read_bytes()).hexdigest()
    == data["procedure"]
)
labels = dict(
    intact="保留",
    noGround="去近地力",
    noVertical="去 DNa10",
    noLanding="去着陆下行",
    noFront="去正前方启动抑制",
    noSeek="去局部寻食启动抑制",
    noFeedback="去翼负荷维持",
    noBristle="去刚毛",
    noArista="去触角风",
    noOdor="去气味",
    noWalls="去横向墙面视觉",
)
assert list(data["arms"]) == list(labels)
assert (
    data["columns"]
    == "ms x y z vx vy vz supported peakStroke frequency force extraBody obstruction tonic DNgDrive boost arrest unloaded DNa10 transfer legData reach lower upper near front OA odor brake pressure contact hunger wake temp pulse calcium windX windY".split()
)
assert (data["initial"], data["until"], data["spec"]) == (
    41400000,
    41700000,
    "1-12-normal",
)
assert data["starts"] == [41425330, 41489860, 41556630, 41693630]
assert (
    data["final"]["second"] == 41700
    and data["final"]["flies"][0]["motor"]["sustained"] == 17
)
arms = {k: [] for k in labels}


def save(p, text):
    if "--check" in sys.argv:
        assert p.read_text() == text, p
    else:
        p.write_text(text)


for (start, arm), v in zip(
    [(s, k) for s in data["starts"] for k in labels], data["data"], strict=True
):
    assert (start, arm) == (v["start"], v["arm"])
    h = v["trace"]
    assert h[0][0] == v["from"] == start + 10
    assert all(len(x) == len(data["columns"]) and all(map(math.isfinite, x)) for x in h)
    assert all(y[0] - x[0] == 10 for x, y in zip(h, h[1:]))
    assert all(not x[7] for x in h[:-1])
    assert v["error"] < 1e-5 and abs(v["final"]["second"] * 1000 - start - 8010) < 1e-5
    assert v["final"]["flies"][0]["e"] > 0 and v["final"]["flies"][0]["w"] > 0
    if arm == "intact":
        first = h[0]
    else:
        assert h[0] == first
    e = v["episode"]
    closed = v["firstContact"] is not None
    if closed:
        assert h[-1][0] == v["firstContact"] and h[-1][7]
    else:
        assert h[-1][0] == start + 8010 and not h[-1][7]
    if e:
        assert abs(e["start"] * 1000 - start) < 1e-6
        assert (e["touch"] is not None) == closed
        if closed:
            assert abs(e["touch"] * 1000 - v["firstContact"]) < 1e-6
    if arm == "noGround":
        assert all(not z[11] for z in h[1:])
    if arm == "noVertical":
        assert h[-1][18] < 1e-6
    if arm == "noWalls":
        assert all(not z[24] and not z[25] for z in h[1:])
    assert max(z[3] for z in h) < 38.1
    arms[arm].append(
        dict(
            start=start,
            contact=v["firstContact"],
            ms=h[-1][0] - start,
            finished=closed,
            accepted=bool(e),
            peak=max(z[3] for z in h),
            maxForce=max(z[10] for z in h[1:]),
            first80force=sum(z[10] for z in h[1:9]) / len(h[1:9]),
            clear=max((e or {}).get("clear", 0), 0),
            peakCa=max(z[-3] for z in h),
            nearRoof=v["roof"],
            rim=v["rim"],
        )
    )
assert all(len(v) == 4 for v in arms.values())
lines = [
    "# 同一时刻的四次短离地",
    "",
    "[条件](../../sustained/PROTOCOL.md) · [读数](short-bouts.json) · [首次接地明细](short-bouts-summary.json) · [回路和原始数据](measured.md)",
    "",
    "从第一只补测个体 1-12 的第 11.5 小时开始。此前五分钟的结束点作为复制起点，又把此后五分钟完整重算到第 41,700 秒。该窗口内的四次首次离地全部纳入，每次在记录起点后 10 ms 分出 11 份同初态。每份运行八秒。观察器保留到这次离地首次触地的逐步轨迹和试验末状态。未确认起飞也可能先离地再触地。",
    "",
    "## 先看时间，再看高度",
    "",
    "首次接地时间从原记录的首次离地算，单位 ms。出现“>8010”代表复制后八秒内未落地。达到起飞判据与连续净空 5 秒分开统计。最高 z 和力先按尝试取峰值或均值，再在四个起点之间取中位数。",
    "",
    "| 处理 | 第一次 | 第二次 | 第三次 | 第四次 | 确认起飞 | 仍在空中 | 有 5 秒净空 | 最高 z mm | 分开后前 80 ms 平均竖直力 µN |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for key, vals in arms.items():
    times = " | ".join(str(v["ms"]) if v["finished"] else ">8010" for v in vals)
    lines.append(
        f"| {labels[key]} | {times} | {sum(v['accepted']for v in vals)} | {sum(not v['finished']for v in vals)} | {sum(v['clear']>=5 for v in vals)} | {median(v['peak']for v in vals):.3f} | {median(v['first80force']for v in vals):.3f} |"
    )
assert all(v["ms"] < 700 for v in arms["intact"])
assert all(not v["finished"] and v["peak"] > 37 for v in arms["noVertical"])
lines += [
    "",
    "关闭 DNa10 后四个起点都升至接近 38 mm 高的上边界，不能把未落地记为安全着陆。去掉近地力会减弱早期支持。关闭着陆下行后四次都延长，但仍不能持续净空飞行。只改食物气味或前方视觉对起飞的抑制，均未改变这四次的首次接地时刻。干预发生在离地之后，不能据此排除这些感觉对起飞本身的影响。",
    "",
    "这些是观察到短跳后的定位试验。四次来自同一只，并非四只动物。时长与总启动数不进入原生存试验评分。",
]
save(out / "short-bouts-summary.json", json.dumps(arms, indent=2) + "\n")
save(out / "short-bouts.md", "\n".join(lines) + "\n")
print("Checked 44 matched interventions", data["performance"])
