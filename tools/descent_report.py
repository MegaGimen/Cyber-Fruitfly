"""Recheck the same five-second fall against the original stored touchdown."""
import json, hashlib, math, sys
from statistics import mean
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / "results/night"


def get(name):
    return json.loads((out / (name + ".json")).read_bytes())


def version(paths):
    h = hashlib.sha256()
    for p in paths:
        h.update((root / "dimming" / p).read_bytes())
    return h.hexdigest()


rv = version(
    [
        "descent.mjs",
        "DESCENT.md",
        "../sustained/matched.mjs",
        "../wake/registration.json",
        "../night/freeze.json",
    ]
)
av = version(["STRONG.md", "strong.mjs", "strong_trials.mjs"])
names = dict(
    original="原始", off="关额外气流维持", noStroke="撤拍幅因子", noRoot="撤翼根因子", both="两者均撤"
)
lines = [
    "# 振翅减弱与着地速度",
    "",
    "[病例选择](../../dimming/DESCENT.md) · [干预登记](../../dimming/STRONG.md) · [独立复查](../../dimming/TRANSFER.md)",
    "",
    "均为看过末速后挑出的极值。1 和 2 为两只第 16 小时扩大房间后五分钟的最大降速。整场为第一只从零时在较大房间生活的 48 小时最大降速。比较同一飞行的接地前五秒开始的 20 秒副本，记录直到该次落地。不存在外部动作命令。",
    "",
    "| 起点 | 处理 | 开始到接地 s | 降速 mm/s | 伸足 | 减速 | 末段也通过 | 20 秒内近顶 s |",
    "|---|---|---:|---:|---|---|---|---:|",
]
extra = [
    "",
    "## 干预前的信号与力",
    "",
    "以下为原始接地前各一秒的逐步均值，时间为相对接地的秒数。垂直速度以向上为正，负值表示下降。功率神经元脉冲为每 10 ms 的累计数按一秒加总。钙、募集、风投射和翼根读数为模拟量。",
    "",
    "| 记录 | 相对 s | 垂直速度 mm/s | 垂直力 μN | 飞行维持 | DNg02 等 | 脉冲数 | 肌钙 | 翼根 | 触角垂直投射 | 足支撑帧 |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
passes = []
for key in ["1", "2", "day"]:
    if "--partial" in sys.argv and not (out / f"strong-{key}.json").exists():
        continue
    ref = get("descent-" + key)
    z = get("strong-" + key)
    title = "整场" if key == "day" else key
    assert (
        ref["version"] == rv
        and z["version"] == av
        and ref["tag"] == rv + key == z["tag"]
    )
    if key == "day":
        src = get("room100/days/1-12-normal")
        pool = [x["episode"] for x in src["book"]["events"]]
    else:
        src = next(
            r
            for r in get("space")["rows"]
            if r["hour"] == 16 and r["id"] == ref["id"] and r["arm"] == "large"
        )
        pool = [v["event"] for v in src["events"]]
    e = ref["actual"]
    assert (
        max((p for p in pool if p["touch"] is not None), key=lambda p: p["impact"]) == e
    )
    assert (
        ref["stop"] == round(e["touch"] * 1000) and ref["stop"] - ref["start"] == 5000
    )
    x = ref["rows"]
    assert len(x) == 501 and all(
        len(t) == 47 and all(map(math.isfinite, t)) and t[0] == ref["start"] + 10 * j
        for j, t in enumerate(x)
    )
    for i in range(5):
        sub = x[i * 100 : (i + 1) * 100]
        avg = lambda k: mean(v[k] for v in sub)
        extra.append(
            f"| [{title}](descent-{key}.json) | {i-5} 至 {i-4} | {avg(6):.2f} | {avg(10):.2f} | {avg(13):.3f} | {avg(14):.3f} | {sum(v[34]for v in sub)} | {avg(35):.3f} | {avg(43):.3f} | {avg(45):.3f} | {sum(int(v[7]) for v in sub)} |"
        )
    assert [u["arm"] for u in z["records"]] == list(names)
    for r in z["records"]:
        arm = r["arm"]
        b = r["e"]
        v = r["rows"]
        assert r["error"] < 1e-5 and b["start"] == e["start"]
        assert all(len(t) == 10 and all(map(math.isfinite, t)) for t in v)
        if arm == "original":
            assert b == e
            for t, q in zip(v[:500], x[1:], strict=True):
                for j, k in enumerate([0, 3, 6, 10, 20, 13, 17]):
                    assert abs(t[j] - q[k]) < 1.1e-7
        reached = b["touch"] is not None
        dt = round(b["touch"] * 1000) - ref["start"] if reached else None
        if reached:
            assert 0 < dt <= 20000
            assert any(p[0] == dt + ref["start"] and p[-1] for p in v)
            assert b["slowing"] == (
                b["peakDown"] > 1 and b["impact"] < 0.9 * b["peakDown"]
            )
            assert b["extension"] == (
                b["firstReach"] is not None
                and b["firstReach"] < b["touch"]
                and b["touchReach"] > 0.025
            )
        touch = ref["start"] + dt if reached else math.inf
        fast = max(
            (
                -t[2]
                for t in v
                if touch - 600 <= t[0] < touch and t[0] % 100 == 0 and not t[-1]
            ),
            default=0,
        )
        recent = (
            reached
            and b["extension"]
            and b["slowing"]
            and fast > 0
            and b["impact"] < 0.9 * fast
        )
        if arm == "both":
            passes.append(bool(recent and b["impact"] < e["impact"]))
        result = (
            " | ".join(
                "是" if v else "否"
                for v in [b.get("extension"), b.get("slowing"), recent]
            )
            if reached
            else "— | — | —"
        )
        landing = f"{dt/1000:.2f} | {b['impact']:.2f}" if reached else "未落地 | —"
        lines.append(
            f"| [{title}](strong-{key}.json) | {names[arm]} | {landing} | {result} | {r['high']/1000:.2f} |"
        )
print("Paired", passes)
if "--partial" in sys.argv:
    sys.exit()
assert len(passes) == 3
lines += [
    "",
    f"两项均撤的主条件达到减速、伸足、同一轨迹的末段独立验证且降速低于原组的有 {sum(passes)}/3。末段取接地前 600 ms 中每 100 ms 的采样。只改变额外气流维持传入中的相乘因子，保留其他翼根感觉和动力学。",
    *extra,
]
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "descent.md").read_text() == text
else:
    (out / "descent.md").write_text(text)
