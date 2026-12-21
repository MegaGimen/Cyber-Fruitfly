"""Grade within-flight conjunctions, rechecking the traces around every landing."""

import json
import sys
from pathlib import Path
from statistics import mean, median

base = Path(__file__).resolve().parents[1] / "results/habitat"


def read(name):
    return json.loads((base / (name + ".json")).read_text())


def cycles(row, large, *, bounds=None):
    """Also check independent 100 ms samples so a brief fall cannot count as cruise."""
    xlim, ylim, zlim = bounds or ((180, 180, 360) if large else (52, 32, 38))
    segments = []
    for e, new in zip(row["events"], row["events"][1:]):
        if not e["touch"] or not e["firstReach"]:
            continue
        if e["clear"] < 5 or e["touchReach"] <= 0.025 or new["precedingSupport"] < 0.08:
            continue
        if e["peakDown"] <= 1 or e["impact"] >= 0.9 * e["peakDown"]:
            continue
        if e["touch"] <= e["firstReach"] or e["touch"] >= new["start"]:
            continue
        span = 0
        begin = None
        fast = 0
        contact = False
        stance = None
        for (
            t,
            x,
            y,
            z,
            vz,
            stroke,
            force,
            _,
            _,
            _,
            supported,
            _,
            _,
            airborne,
            *_,
        ) in row["trace"]:
            if not e["start"] <= t < new["start"]:
                continue
            if t < e["touch"]:
                if (
                    airborne
                    and not supported
                    and stroke > 0.25
                    and min(z, zlim - z, xlim - abs(x), ylim - abs(y)) > 4
                ):
                    if begin is None:
                        begin = t
                    span = max(span, t - begin)
                else:
                    begin = None
                if 0 < e["touch"] - t <= 0.60:
                    fast = max(fast, -vz)
            elif supported:
                if stance is None:
                    stance = t
                contact |= t - stance >= 0.08
            else:
                stance = None
        if span >= 5 and contact and fast > 0 and e["impact"] < 0.9 * fast:
            segments.append(e)
    return segments


def grouped(name):
    d = read(name)
    large = name.startswith("hall")
    assert len(d["rows"]) == len(d["cuts"]) * 12
    out = {}
    for key in d["cuts"]:
        rows = [r for r in d["rows"] if r["cut"] == key]
        assert len(rows) == 12 and {(s, w) for s in d["seeds"] for w in [0, 1]} == {
            (r["seed"], r["wind"]) for r in rows
        }
        for r in rows:
            assert (
                r["maxError"] < 1e-5 and r["steps"] >= 1500 and r["trace"][-1][0] > 74.8
            )
            assert r["flights"] == len(r["events"]) == sum(r["windows"])
            assert r["landed"] == sum(e["touch"] is not None for e in r["events"])
            assert r["slowing"] == sum(e.get("slowing", 0) for e in r["events"])
            assert r["legs"] == sum(e.get("extension", 0) for e in r["events"])
        out[key] = rows
    return out


def count(rows, key, large=False):
    if key == "pass":
        return sum(bool(cycles(x, large)) for x in rows)
    if key == "windows":
        return sum(min(x["windows"]) > 0 for x in rows)
    if key == "gaps":
        return sum(any(e["clear"] >= 5 for e in x["events"]) for x in rows)
    if key == "edges":
        return sum(x["wall"] > 0 for x in rows)
    if key == "touch":
        return sum(x["ceiling"] > 0 for x in rows)
    return sum(x[key] for x in rows)


def report():
    early = grouped("room")["intact"]
    new = grouped("room-profile")
    room = new["intact"]
    assert count(room, "pass") >= 9 and count(room, "windows") == 12
    assert count(new["flight"], "flights") == 0
    hall = grouped("hall")
    events = [q for t in room for q in cycles(t, False)]
    lines = [
        "| 场地和干预 | 三段都起飞 | 达到净空 | 完整循环 | 触边 | 触顶 | 落地次数 | 伸足 | 减速 | 复飞次数 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]

    def reportRow(label, rows, large=False):
        keys = [
            "windows",
            "gaps",
            "pass",
            "edges",
            "touch",
            "landed",
            "legs",
            "slowing",
            "repeat",
        ]
        lines.append(
            "| "
            + label
            + " | "
            + " | ".join(
                str(count(rows, k, large)) + ("/12" if i < 5 else "")
                for i, k in enumerate(keys)
            )
            + " |"
        )

    reportRow("旧小室", early)
    reportRow("修正后小室", room)
    reportRow("修正后关闭飞行", new["flight"])
    for key, rows in hall.items():
        reportRow("原大箱 " + key, rows, True)
    table = "\n".join(lines)
    failures = []
    for row in room:
        for e in row["events"]:
            if e["touch"] is not None and (not e["slowing"] or not e["extension"]):
                failures.append(
                    f"{row['seed']}（{'有风'if row['wind'] else '无风'}），{e['touch']:.2f} 秒，{e['impact']:.1f} mm/s"
                )
    return f"""# 同一次飞行有没有连上着陆和复飞

[验收条件](../../habitat/TESTS.md) · [修正后 24 场](room-profile.json) · [第一轮 24 场](room.json) · [原大箱 72 场](hall.json) · [程序](../../habitat/flight-study.mjs)

在长时求解器中，修正后小室 **{count(room,'pass')}/12** 场至少出现一次连续净空、触地前减速、伸足、实际承重和再次起飞。共找到 {len(events)} 段通过全部条件的飞行。每个种子同时测试静风和微风，12 场代表 6 个独立种子。每场 75 秒。各项检查均使用同一只个体和同一组参数。没有将不同试验中的动作拼成一个成功案例。

{table}

表中达到净空指 5 秒以上保持身体离各表面至少 4 mm，触边含周围边界，触顶另计。前五项分母为各处理 12 场，其余四项是这 12 场的事件总数。新小室的 {count(room,'landed')} 次接地中，{count(room,'legs')} 次在接地前有伸足，{count(room,'slowing')} 次下降速度较峰值下降至少一成。没有达到两项要求的触地为{'、'.join(failures) or '零'}。另有 {sum(bool(t['events'])and t['events'][-1]['touch']is None for t in room)} 场的最后一次飞行截至窗口末端仍未记录触地，保留在原始记录内。完成过一次不能代表每次都能安全落地。

**怎样算一次。** 先由[相同的起飞判据](../../observe/world/flights.mjs)验证足部离面、至少 50 ms 无支撑振翅、至少 0.75 mm 上升和超过体重三成的平均气动力。随后要求同一段有 5 秒连续净空，接地前伸足、末端相对下降速度峰值下降一成以上，接地后承重 80 ms，接着再次起飞。复核还检查每 100 ms 记录的振幅和离面状态、末 600 ms 的接近速度以及两次采样之间的支撑。新小室通过的飞行触地速度中位数为 {median(q['impact']for q in events):.2f} mm/s。这是模型结果，未以活体安全损伤阈值作背书。

**第一次为何失败。** 按在线记录旧小室 4/12 通过预定条件。要求稀疏轨迹也可独立确认之后仅余 {count(early,'pass')}/12。早期版把翼展高分位数用在整个周期，稍碰侧面就过量削减驱动，还把视野侧向对比的符号弄反。统一左右方向约定后，加入外侧感受区和[不同展翅幅度的接触积分](../../habitat/wing-contact.mjs)。用[开发初态](room-profile-dev.json)查过后再换六个种子。两种几何模型的接触、升力和触地冲量都是近似，长时模型无法检验滚转或倒置。

大箱各断路沿用修正前的模型。PAM、landing、flowLift、DNa10 和 airFeedback 分别移除慢调制、伸足下行、流场对维持电流的调节、垂直下行和翼部反馈。阻断伸足下行后仍能接地，但伸足条件失败。高盒内全程不降落的个体也无法满足循环条件。[另一个真实关节试验](../world/extended-chamber.md)可核查 109 个坐标和机体姿态，未用那段记录替代这里的长时求解。

原始每 100 ms 轨迹依次为时间、三轴位置、垂直速度、振幅、竖直力、持续翼驱动、伸足、起飞累计、支撑、平面速度、制动、离地确认、体温、碰撞及 DNa10 候选输出。更密的触地时刻与速度列在各段 `events`。复核命令为 `python3 tools/flight_life_report.py --check`。
"""


if __name__ == "__main__":
    text = report()
    path = base / "flight.md"
    if "--check" in sys.argv:
        assert text == path.read_text()
    else:
        path.write_text(text)
    print("Validated 120 flight runs and the raw trajectories of accepted cycles.")
