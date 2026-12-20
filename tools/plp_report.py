"""Score all PLP213 branches, including the negative and sham conditions."""
from altitude_report import base, p, read, save
from tether_report import one, summarize, table
from statistics import median
import hashlib, math, itertools, json

raw = read(p / "short-bouts.json")
data = read(p / "plp-trials.json")
bench = read(p / "plp-input.json")
parent = read(p / "altitude-tether.json")
names = dict(
    open="隔离",
    full="完整",
    vision="仅视觉",
    motor="仅运动",
    direct="不经中继",
    weak="弱传出",
    phasic="运动瞬态",
    cut="切断输出",
)
h = hashlib.sha256((parent["version"] + raw["source"]).encode())
for name in ["PLP.md", "gate.mjs", "gate-trials.mjs", "matched.mjs", "coupling.json"]:
    h.update(name.encode())
    h.update((base / "sustained" / name).read_bytes())
assert h.hexdigest() == data["version"]
assert bench["variants"] == data["variants"] and list(data["variants"]) == list(names)
assert data["columns"] == raw["columns"] and data["starts"] == raw["starts"]
assert data["readout"] == bench["columns"]
assert len(bench["rows"]) == 49
seen = set()
for case in bench["rows"]:
    k, s = case["arm"], case["signal"]
    seen.add((k, s))
    assert len(case["trace"]) == 31
    for j, z in enumerate(case["trace"]):
        assert z[0] == 50 * j and len(z) == 11 and all(map(math.isfinite, z))
        assert max(z[-2:]) <= 0
        if s == "blank" or k == "cut" or j < 2:
            assert not any(z[-2:])
assert seen == set(
    itertools.product(
        list(names)[1:], ["lift", "boost", "raiseIN", "takeoff", "loom", "all", "blank"]
    )
)
scores = {k: [] for k in names}
for (key, k), q in zip(
    itertools.product(raw["starts"], names), data["records"], strict=True
):
    assert q["arm"] == k and q["start"] == key and q["from"] == key + 10
    old = next(x for x in raw["data"] if x["start"] == key and x["arm"] == "intact")
    if k in ("open", "cut"):
        assert all(old[v] == q[v] for v in old if v != "arm")
    assert q["trace"][0] == old["trace"][0]
    assert q["error"] < 1e-5 and abs(q["final"]["second"] * 1000 - key - 8010) < 1e-5
    for t, r in zip(q["trace"][1:], q["readout"], strict=True):
        assert t[0] == r[0] and len(r) == 11 and all(map(math.isfinite, r))
        assert max(r[-2:]) <= 0
        if k == "cut":
            assert not any(r[-2:])
        if k == "motor":
            assert not any(r[1:3])
        if k == "vision":
            assert not any(r[3:7])
        if k == "direct":
            assert not any(r[3:5])
    end = q["firstContact"]
    e = q["episode"]
    duration = None if end is None else end - key
    assert bool(q["trace"][-1][7]) == (end is not None)
    assert not any(t[7] for t in q["trace"][:-1])
    if end:
        assert q["trace"][-1][0] == end
    peak = max(t[3] for t in q["trace"])
    joint = bool(e and end and e["extension"] and e["slowing"])
    gain = bool(
        joint
        and end - old["firstContact"] >= 1000
        and not q["roof"]
        and not q["rim"]
        and peak < 37.75
    )
    scores[k].append(
        dict(
            start=key,
            ms=duration,
            peak=peak,
            joint=joint,
            rim=q["rim"],
            roof=q["roof"],
            long=bool(e and e["clear"] >= 5),
            improved=gain,
        )
    )
doc = [
    "# PLP213 能否防止刚起飞就落下",
    "",
    "[方案](../../sustained/PLP.md) · [单独输入](plp-input.json) · [32 场短窗](plp-trials.json) · [66 场约束飞行](plp-tether.json) · [每次判定](plp-scores.json)",
    "",
    "同一个体的四次短离地。新增投射在分开前只能记录活动。隔离与切断输出时，各自四次的全部轨迹、起落、末状态均与原模型一致。表中时间从离地算到下一次接地，单位毫秒。高度是四次峰值的中位数。",
    "",
    "| 条件 | ① | ② | ③ | ④ | 峰高中位 mm | 伸足并减速 | 连续净空 5 秒 | 达到延长条件 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for k, v in scores.items():
    doc.append(
        "| "
        + names[k]
        + " | "
        + " | ".join(str(x["ms"] or "未落地") for x in v)
        + f" | {median(x['peak']for x in v):.3f} | "
        + " | ".join(
            str(sum(x[t] for x in v)) + "/4" for t in ("joint", "long", "improved")
        )
        + " |"
    )
support = sum(x["improved"] for x in scores["full"]) >= 2
doc += [
    "",
    "要求至少两次延长一秒以上，同时不靠近顶部、不碰壁、有伸足和减速且在结束前落地。"
    + ("达到。" if support else "未达到。")
    + "四次来自同一只动物，不构成四个独立样本。",
]
del data
trial = read(p / "plp-tether.json")
assert (
    trial["version"] == h.hexdigest()
    and trial["setupDigests"] == parent["setupDigests"]
)
assert trial["columns"] == parent["columns"]
for q, row, prior in zip(trial["cases"], trial["rows"], parent["rows"], strict=True):
    assert q["arm"] == "full" and all(row[k] == q[k] for k in q)
    assert all(row[k] == prior[k] for k in ("seed", "velocity", "off"))
    assert row["series"][0] == prior["series"][0]
    if row["off"]:
        assert row["series"] == prior["series"]
assert len(trial["rows"]) == 66
values = summarize(
    [one(x) for x in trial["rows"]],
    [40000, 40173, 40346],
    [112.5, 75, 37.5, 25, 12.5, 0, -12.5, -25, -37.5, -75, -112.5],
)
n = sum(x["complete"] for x in values["rows"])
doc += [
    "",
    "## 独立视动刺激",
    "",
    f"全观察窗持续振翅 {n}/66，原组 48/66。DNa10 已断开的 33 场均与原版逐步一致。翼幅在模型里为相对量。三个开发起点均使用相同速度序列的独立副本。",
    "",
    *table(values),
    "",
    "PLP213 的作用取决于输入组合与假设的活动增益。不能据此断言活体通过它主动控制爬升。",
]
save(
    p / "plp-scores.json",
    json.dumps(dict(support=support, bouts=scores, held=values), indent=2) + "\n",
)
save(p / "plp.md", "\n".join(doc) + "\n")
print(
    "49 stimuli, 32 paired short windows, 66 tether runs", support, n, values["pairs"]
)
