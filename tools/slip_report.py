"""Verify circuit topology, controls and free-flight intervention results."""
import hashlib, math, json, sys
from pathlib import Path
from statistics import mean
from retinal_report import digest

base = Path(__file__).resolve().parents[1]
out = base / "results/life"
src = base / "optomotor"
read = lambda p: json.loads(p.read_bytes())
h = hashlib.sha256(digest().encode())
for k in [
    "chamber.mjs",
    "PLAN.md",
    "route.mjs",
    "contacts.json",
    "../airborne/bearing.mjs",
    "../airborne/loads.mjs",
]:
    h.update((src / k).read_bytes())
d = read(out / "slip.json")
assert h.hexdigest() == d["tag"]
graph = read(src / "contacts.json")
assert len(graph["cells"]["motion"]) == 6753
for k, v in graph["links"].items():
    a, b = k.split(">")
    for i, j, n in v:
        assert (
            0 <= i < len(graph["cells"][a])
            and 0 <= j < len(graph["cells"][b])
            and n > 0
        )
assert sum(v[2] for v in graph["links"]["optic>dn"]) == 955
assert [v[3] for v in graph["cells"]["dn"]] == [2, 1]
assert len(read(out / "slip-invalid.json")["records"]) == 5
bench = read(out / "optomotor-bench.json")
assert len(bench["trials"]) == 72
for mode in ["directOnly", "noCord"]:
    assert all(
        bench["table"][mode][str(q)][0] < 0 < bench["table"][mode][str(q)][1]
        for q in [1, 5, 10]
    )
assert bench["table"]["intact"]["1"][0] > 0
names = dict(
    all="所有候选中继",
    directOnly="只直连",
    noCord="只留上游中继",
    off="关闭 DNp15",
    noContrast="解除罗盘压制并关闭 DNp15",
    combined="解除罗盘压制并只留上游中继",
)
pairs = [(s, q) for s in [622081, 687109] for q in [1, -1]]
assert d["plan"] == [dict(seed=s, side=q, arm=a) for s, q in pairs for a in names]
refs = {
    (r["seed"], r["side"], r["arm"]): r for r in read(out / "course.json")["records"]
}
data = {}
for j, r in enumerate(d["records"]):
    s, q, a = r["seed"], r["side"], r["arm"]
    assert dict(seed=s, side=q, arm=a) == d["plan"][j]
    y = r["rows"]
    assert y[-1][0] == 10000 and all(
        len(v) == 20 and all(map(math.isfinite, v)) for v in y
    )
    assert 0 <= r["ms"] <= 10000 and r["error"] < 1e-5
    if a in ["off", "noContrast"]:
        z = refs[s, q, "original" if a == "off" else "noContrast"]
        assert [v[:18] for v in y] == z["rows"]
        assert all(v[18:] == [0, 0] for v in y)
        for k in ["events", "ms", "turn", "up", "wing", "wall", "far"]:
            assert r[k] == z[k]
    else:
        assert max(max(v[18:]) for v in y) > 0
    data[s, q, a] = r
print("Confirmed", len(data), "of 24")
if "--partial" in sys.argv:
    sys.exit()
assert len(data) == 24
lines = [
    "# 双眼视动输入与航向",
    "",
    "[预先记录的解释和台架条件](../../optomotor/PLAN.md) · [接触表](../../optomotor/contacts.json) · [台架](optomotor-bench.json) · [24 个自由运动窗口](slip.json) · [原来四个起点](course.md)",
    "",
    "图像向左漂移为正。固定身体的重复刺激下，视动补偿应在图像向左时加大右翼相对左翼的力，反之亦然。以下为相对静止的双翼力差变化，单位 μN。双眼同时前向后和同时后向前用于检测平移响应。",
    "",
    "| 处理 | −1 rad/s | +1 | −5 | +5 | −10 | +10 | 同时前向后 | 同时后向前 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for a, z in bench["table"].items():
    lines.append(
        "| "
        + a
        + " | "
        + " | ".join(f"{v:.4f}" for k in ["1", "5", "10", "translation"] for v in z[k])
        + " |"
    )
lines += [
    "",
    "第一版接入把未声明照度的常亮场地错误视作黑暗，[五个窗口](slip-invalid.json)没有产生视动活动。中止该组并修正缺省照度后，从零时全部重跑。下列关闭 DNp15 的两个对照分别与先前的气味转向试验核对，位置、姿态、视觉、神经、接触、起落和摄入采样相同。",
    "",
    "| 处理 | 起飞 | 平均空中 s | 累计绝对偏航圈当量 | 平均上风位移 mm | 空中到远面 | 同时改善 |",
    "|---|---:|---:|---:|---:|---:|---:|",
]
detail = [
    "",
    "| 种子 | 侧 | 处理 | 偏航圈当量 | 逆风 mm | 触壁 s | 平均左右 DNp15 活动差绝对值 |",
    "|---|---:|---|---:|---:|---:|---:|",
]
for a, n in names.items():
    g = []
    better = 0
    for s, q in pairs:
        r = data[s, q, a]
        g.append(r)
        ref = data[s, q, "noContrast" if a == "combined" else "off"]
        better += r["ms"] > 0 and r["turn"] < ref["turn"] and r["up"] > ref["up"]
        detail.append(
            f"| {s} | {q} | {n} | {r['turn']/math.tau:.2f} | {r['up']:.2f} | {r['wall']/1000:.2f} | {mean(abs(v[18]-v[19]) for v in r['rows']):.4f} |"
        )
    avg = lambda k: mean(x[k] for x in g)
    lines.append(
        f"| {n} | {sum(x['ms']>0 for x in g)} | {avg('ms')/1000:.2f} | {avg('turn')/math.tau:.2f} | {avg('up'):.2f} | {sum(x['far'] is not None for x in g)} | {better if a not in ('off','noContrast') else '—'} |"
    )
lines += [
    "",
    "同时改善要求起飞后旋转量减少且逆风位移增大，均与是否解除罗盘压制相同的断路组比较。每组十秒，两个种子和左右侧仅四个开发条件。到达远面不表示无碰通过或觅食成功。",
    *detail,
]
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "slip.md").read_text() == text
else:
    (out / "slip.md").write_text(text)
