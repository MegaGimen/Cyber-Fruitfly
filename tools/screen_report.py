"""Audit the preregistered geometry matrix, counting individuals rather than crossings."""
import json, sys, statistics
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / "results/life"


def report(data):
    rows = data["rows"]
    assert data["seeds"] == [68723, 63279, 73501]
    keys = {
        (seed, side, form, arm)
        for seed in data["seeds"]
        for side in (1, -1)
        for form in data["forms"]
        for arm in data["labels"]
        if arm != "absent" or form == "low"
    }
    assert len(rows) == len(keys) == 96
    for x in rows:
        keys.remove(tuple(x[k] for k in ["seed", "side", "form", "arm"]))
        assert x["steps"] == data["steps"] == 640 and x["through"] == 0
        assert [a[0] for a in x["series"]] == list(range(5, 641, 5))
        assert (x["sip"] is None) == (x["intake"] == 0)
        if x["sip"]:
            assert x["lips"] and x["lips"] <= x["sip"]
        if x["firstTurn"]:
            assert x["deflection"] > 2 and (
                not x["contactTime"] or x["firstTurn"] < x["contactTime"]
            )
        if x["arm"] == "deafferent":
            assert x["bristle"] == 0
        if x["arm"] == "absent":
            assert x["hitSeconds"] == 0
    assert not keys
    stats = {}
    header = [
        "# 固定障碍、横移障碍与实际摄入",
        "",
        "按[预先判据](MECHANICS.md)复查[全部 96 场](obstacles.json)。[试验程序](../../observe/world/avoid-study.mjs)和[箱体参数](../../observe/world/screens.mjs)采用 [d7fd490](https://github.com/MegaGimen/Cyber-Fruitfly/tree/d7fd490) 的关节身体与局部神经模型。每个格子包含 3 个新种子，各测左右镜像。初始能量 32%，体水 94%。每场 6.4 秒，姿态按 50 ms 抽存。无墙组为共用对照，不能把 6 场扩成 30 场。第一次进程停止后从留存结果续跑，其余初态不变。",
        "",
        "固定高墙和宽墙都有主动绕行证据。移动屏障主要表现为先碰再脱离。在这个运动相位，遮住墙反而有利。",
        "",
        "| 屏障 | 传入 | 碰过 | 总接触 s | 接触前侧移 | 侧绕 | 越顶 | 脱离/碰过 | 通过远端 | 抵达 | 触唇 | 吞咽 | 吞咽中位 s |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for form, label in [
        ("absent", "无墙"),
        ("low", "0.85 mm"),
        ("mid", "4.8 mm"),
        ("high", "39.9 mm"),
        ("wide", "加宽高墙"),
        ("moving", "横移高墙"),
    ]:
        for arm, title in [
            ("intact", "完整"),
            ("occluded", "遮墙"),
            ("deafferent", "关闭刚毛"),
        ]:
            if form == "absent" and arm != "intact":
                continue
            part = [
                x
                for x in rows
                if (
                    x["arm"] == "absent"
                    if form == "absent"
                    else x["form"] == form and x["arm"] == arm
                )
            ]
            assert len(part) == 6

            def count(k):
                return sum(bool(x[k]) for x in part)

            time = sum(x["hitSeconds"] for x in part)
            times = [x["sip"] / 100 for x in part if x["sip"]]
            med = f"{statistics.median(times):.2f}" if times else "—"
            stats[form, arm] = dict(
                duration=time,
                turn=count("firstTurn"),
                fed=sum(
                    x["intake"] > 0
                    and x["around"] > 0
                    and (not x["hits"] or x["clear"] is not None)
                    for x in part
                ),
            )
            header.append(
                f"| {label} | {title} | {count('hits')} | {time:.2f} | {count('firstTurn')} | {count('around')} | {count('over')} | {count('escaped')}/{count('hits')} | {count('clear')} | {count('arrival')} | {count('lips')} | {count('sip')} | {med} |"
            )
    for form in ["high", "wide", "moving"]:
        assert stats[form, "intact"]["fed"] > 0
        if form != "moving":
            assert (
                stats[form, "intact"]["duration"] < stats[form, "occluded"]["duration"]
            )
            assert stats[form, "intact"]["turn"] >= 3
    moving = [x for x in rows if x["arm"] == "intact" and x["form"] == "moving"]
    misses = "、".join(
        str(x["seed"]) + (" 右" if x["side"] < 0 else " 左")
        for x in moving
        if not x["sip"]
    )
    header += [
        "",
        "接触前侧移按第一次碰撞前、身体仍在屏障前方 0.8 mm 以外时，向食源一侧移动超过 2 mm 计。该量会受气味吸引影响。遮墙组仍可感到气味、触角和环境外框。关闭刚毛仅关闭相应的感受器。**均未给控制器提供可通行方向。**",
        "",
        "侧绕和越顶按胸部穿过屏障区间后越过远边的场次数算，多次进出仍只算一场。脱离要求接触后至少 0.1 秒、身体回正、没有接触且已远离，包含退回原侧。通过远端一列仅统计碰过后还越过远边 1.5 mm、回正并脱离的场次。无碰撞时两列无适用个体。抵达为身体中心进入液滴半径。吞咽中位时刻只包含实际吞下者。没有发现胸部穿入屏障内部的 10 ms 采样点。",
        "",
        "## 对照能证明什么",
        "",
        "- 完整视觉下，高墙和宽墙均为 6/6 绕过且吞咽，未见靠飞得高越过。遮墙后仍有先向食源移动、甚至过墙的个体，但两组均 0/6 吞咽。关节测试中的短程侧绕依赖视觉，提前侧移单项不能证明是视觉引发。",
        "",
        "- 低墙的完整组 2/6 吞咽，关闭刚毛后 4/6。触觉在这组有时会延迟接近。不能由此推断撤销刚毛能普遍改善生存。",
        "",
        f"- 移动高墙以 0.52 Hz、振幅 4.6 mm 横移，呈像和关节碰撞几何每步核对。完整组 6/6 都发生碰撞，{misses} 未在观察结束前吞咽。遮挡反而减少接触。检查轨迹可见个体先让开当前墙面，墙反向移动后撞到个体。这里通过的是接触后恢复，尚缺可靠的提前减速证据。",
        "",
        "重算使用 `node --max-old-space-size=116 observe/world/avoid-study.mjs`，复核使用 `python3 tools/screen_report.py --check`。",
    ]
    return "\n".join(header) + "\n"


if __name__ == "__main__":
    s = report(json.loads((out / "obstacles.json").read_text()))
    path = out / "obstacles.md"
    if "--check" in sys.argv:
        assert s == path.read_text()
    else:
        path.write_text(s)
