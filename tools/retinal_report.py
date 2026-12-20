"""Compare temporal vision candidates on the fixed short development window."""
import sys, json, math
from collections import Counter
from pathlib import Path
from hashlib import sha256
from aperture_report import code
from steering_report import old, aggregate, verify, read, save, divergence, clean

base = Path(__file__).resolve().parents[1]
out = base / "results/life"
src = base / "retinal"
desc = dict(
    prior="原公式",
    silent="撤下新增视觉",
    intact="密集静态",
    fast="快速补偿",
    fixed="快速不补偿",
    slow="慢速补偿",
    rawSlow="慢速不补偿",
)
opts = {
    label: dict(rapid=label in ("fast", "fixed"), align=label in ("fast", "slow"))
    for label in ("fast", "fixed", "slow", "rawSlow")
}


def digest():
    h = sha256(code().encode())
    for k in (
        "PLAN.md",
        "adaptation.mjs",
        "trials.mjs",
        "../results/world/contrast-reference.json",
    ):
        h.update(k.encode())
        h.update((src / k).read_bytes())
    return h.hexdigest()


def control():
    x = read(out / "retinal-bench.json")
    assert x["times"] == [0.056, 0.043] and x["opposite"] == [-0.261, -0.177]
    assert (
        x["half"]
        == read(base / "results/world/contrast-reference.json")["medianHalfLifeS"]
    )
    assert x["conditions"] == opts
    for v in x["recorded"]:
        tag = v["mode"]
        t = [0.01 * i for i in range(1, 152)]
        y = [
            sum(0.5 * (s / tau) * math.exp(1 - s / tau) for tau in x["times"])
            if opts[tag]["rapid"]
            else 2 ** (-(0.01 * j) / x["half"])
            for j, s in enumerate(t)
        ]
        assert v["delay"] == 10 * (1 + y.index(max(y)))
        assert abs(max(y) - v["maximum"]) < 1e-8
        assert abs(y[-1] - v["valueAt1_5"]) < 1e-8
    traces = {(t["mode"], t["cue"]): t for t in x["rows"]}
    scenes = [
        "still",
        "rotateLeft",
        "rotateRight",
        "expand",
        "expandL",
        "expandR",
        "decay",
    ]
    assert len(x["rows"]) == len(traces) == 28
    text = [
        "# 暗轮廓消失时，转向是否会及时减弱",
        "",
        "[预先登记](../../retinal/PLAN.md) · [四种处理的光学与神经响应](retinal-bench.json) · [原密集视野](aperture.md)",
        "",
        "## 光学输入",
        "",
        "数值为抵达 LT51 和 LC33 空间汇总层的最大暗对比度变化。静止和转动组保留同尺寸的暗条。纯转动每步恰好平移一列，是离散模型的数值检查。身体旋转时的速度估计和实际视野并不保证能精确抵消。LLPC1 的平移通道仍在工作。",
        "",
        "| 传入 | 静止 | 纯左转 | 纯右转 | 中央扩大 | 偏左扩大 | 偏右扩大 | 缩小 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for mode, settings in opts.items():
        peaks = []
        for cue in scenes:
            h = traces[mode, cue]
            q = h["trace"]
            assert len(q) == 71 and all(
                len(z) == 10 and all(map(math.isfinite, z)) and z[0] == 10 * i
                for i, z in enumerate(q)
            )
            peak = max(z[1] for z in q)
            assert peak == h["peak"] and q[0][1] == 0
            if cue == "still" or (cue.startswith("rotate") and settings["align"]):
                assert peak <= 1e-6
            if cue.startswith("expand") or (
                cue.startswith("rotate") and not settings["align"]
            ):
                assert peak > 0.001
            peaks.append(peak)
        text.append(
            "| " + desc[mode] + " | " + " | ".join(f"{k:.4f}" for k in peaks) + " |"
        )
    text += [
        "",
        "快速响应对亮度下降的两个核先叠加再整流。输入恒定时，新增量衰减。慢响应使用量得的 1.5 秒钙信号半衰期，它只约束一层近似，不能据此确定膜时间常数。各处理保留第一帧预适应。",
    ]
    return text


def simulate():
    rows = {}
    initial = read(out / "room-floor.json")
    prior = {
        (q["seed"], q["side"], q["form"]): q
        for q in initial["rows"]
        if q["arm"] == "intact"
    }
    pairs = [(s, w) for s in old for w in [1, -1]]
    current = digest()
    for s, w in pairs:
        path = str(s) + ("-L" if w == 1 else "-R") + ".json"
        origin = read(out / "aperture-initial" / path)
        baseRows = {(r["form"], r["arm"]): r for r in origin["rows"]}
        t = read(out / "retinal" / path)
        assert t["conditions"] == opts and t["source"] == current
        for key in ("channels", "state", "columns", "model", "settings", "reference"):
            assert t[key] == origin[key]
        plan = [
            dict(seed=s, side=w, form=y, arm=k) for y in ("high", "wide") for k in desc
        ]
        assert t["cases"] == plan
        for q, d in zip(plan, t["rows"], strict=True):
            assert q == {k: d[k] for k in q}
            verify(d, t["columns"], t["channels"])
            y = q["form"]
            k = q["arm"]
            if k in opts:
                assert len(d["readings"]) == len(d["points"])
                assert d["readings"][0][1] == 0
                assert all(
                    e[0] == p[0] and e[1] >= 0
                    for e, p in zip(d["readings"], d["points"])
                )
            else:
                ref = prior[s, w, y] if k == "prior" else baseRows[y, k]
                for name in ("clips", "final", "points"):
                    assert d[name] == ref[name]
            rows[s, w, y, k] = {
                **{
                    a: b
                    for a, b in d.items()
                    if a in ("cpu", "elapsed", "peakKiB", "clips")
                },
                "points": [z[:3] for z in d["points"] if z[0] <= 6400],
            }
            assert rows[s, w, y, k]["clips"][0]["until"] == 6400
    assert len(rows) == 84
    info = [
        "",
        "## 6.4 秒的同初态比较",
        "",
        "[全量记录](retinal/)包含 84 场各 30 秒。评分只使用事先规定的 6.4 秒。静态、撤去电流和旧公式三个处理在两种墙的全部起点与之前的计算逐点相同。外界为原有气味。没有根据效果改变气味、风、眼部几何、口器或足端反馈。",
        "",
        "| 墙 | 输入 | 碰墙 | 总接触 s | 提前向食物侧横移 | 越过 | 清出 | 触唇 | 实吞 | 无碰绕行实吞 | 有利 / 反向 |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    stats = {}
    for y, title in [("high", "高墙"), ("wide", "宽墙")]:
        stats[y] = {}
        for arm, tag in desc.items():
            runs = [rows[s, w, y, arm]["clips"][0] for s, w in pairs]
            q = aggregate(runs)
            q["visits"] = sum(x["visits"] for x in runs)
            cases = []
            for s, w in pairs:
                a, b = rows[s, w, y, arm], rows[s, w, y, "silent"]
                first, diff = divergence(a, b, 0)
                i, j = a["clips"][0], b["clips"][0]
                cases.append(
                    dict(
                        seed=s,
                        side=w,
                        before=first,
                        distance=diff,
                        positive=bool(first and clean(i) and j["firstBump"]),
                        reverse=bool(first and clean(j) and i["firstBump"]),
                    )
                )
            q.update(
                cases=cases,
                crossed=sum(bool(t["crossed"]) for t in runs),
                lip=sum(bool(t["lip"]) for t in runs),
            )
            stats[y][arm] = q
            info.append(
                f"| {title} | {tag} | {q['hit']}/6 | {q['contact']/1000:.2f} | {q['shift']} | {q['crossed']} | {q['clear']} | {q['lip']} | {q['sip']} | {q['clean']} | {sum(d['positive']for d in cases)} / {sum(d['reverse']for d in cases)} |"
            )

    def rank(k):
        a, b = stats["high"][k], stats["wide"][k]
        return (
            -min(a["clean"], b["clean"]),
            -min(a["shift"], b["shift"]),
            a["contact"] + b["contact"],
            a["visits"] + b["visits"],
        )

    best = min(opts, key=rank)
    candidate = best if rank(best)[0] < 0 else None
    info += [
        "",
        "比较以仅撤掉新增电流为基准，计入完整一方无碰绕过并实吞、另一方碰撞且接触前位置差大于 0.25 mm 的配对。反向也要报告。",
        "",
        (
            "按事前规则选择" + desc[best] + "进入另外的测试。"
            if candidate
            else "没有一个时间处理能在两种墙前都至少有一次无碰绕行实吞。没有按单个起点挑选候选。"
        ),
    ]
    save(
        out / "retinal-scores.json",
        json.dumps(dict(stats=stats, selected=candidate), indent=2) + "\n",
    )
    print("Verified", len(rows), "body trials, selected", candidate)
    return info


if __name__ == "__main__":
    lines = control()
    if "--body" in sys.argv:
        lines += simulate()
    save(out / "retinal.md", "\n".join(lines) + "\n")
    print("Checked 28 visual perturbations")
