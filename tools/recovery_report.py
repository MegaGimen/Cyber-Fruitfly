"""Standing, grip release, progress along walls and escape are distinct metrics."""
from pathlib import Path
from math import hypot
import json, sys

root = Path(__file__).resolve().parents[1] / "results"


def read(file):
    return json.loads((root / (file + ".json")).read_text())


def sec(t):
    return "—" if t is None else f"{.01*t:.2f}"


def table():
    data = read("life/posture")
    assert len(data["rows"]) == 18
    assert data["seeds"] == [46127, 54689, 72195, 82639, 96311, 114137]
    groups = {
        k: [q for q in data["rows"] if q["scene"] == k]
        for k in ["roll", "slip", "corner"]
    }
    lines = [
        "# 站稳、离墙和脱困",
        "",
        "按[长时测试约定](../../habitat/TESTS.md)及[关节复测条件](MECHANICS.md)核对。关节坐标由 MuJoCo 演化，起始姿态之外没有修改身体位置、旋转或释放时间。多速率长时身体没有翻滚自由度，故翻身另查关节记录。",
        "",
        "## 翻倒与短暂失去足爪黏附",
        "",
        "[开发记录](posture-pilot.json)不计入。[18 场关节留出试验](posture.json)从能量 49%、体水 92% 开始，每个初态各测翻转、短暂失黏和走入窄槽。站稳要求背轴余弦超过 0.75，真实支撑且有足端读数超过 0.15，连续保持至少 80 ms。表内时间为这段的起点。复飞为此后首次确认气动离地，含连续确认的延迟。",
        "",
        "| 种子 | 初始侧翻 | 倒置总时长 s | 站稳 s | 再起飞 s | 失黏后站稳 s | 失黏后起飞 s |",
        "|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for r, s in zip(groups["roll"], groups["slip"]):
        assert r["seed"] == s["seed"] and r["inverted"] > 0 and s["stable"] >= 35
        assert all(
            q["stable"]
            and q["firstFlight"] >= q["stable"] + 7
            and q["end"] > 0.75
            and q["steps"] == 530
            for q in [r, s]
        )
        lines.append(
            f"| {r['seed']} | {r['roll']}° | {sec(r['inverted'])} | {sec(r['stable'])} | {sec(r['firstFlight'])} | {sec(s['stable'])} | {sec(s['firstFlight'])} |"
        )
    lines += [
        "",
        "失黏组的第 15 至 34 帧关闭足爪黏附力并改变重力方向，之后移去扰动。6/6 在恢复黏附后保持或重新获得支撑且起飞。这不要求或证明六足在扰动中同时离地。初始翻倒组是短时回正，不能代替撞墙后持续倒置的检验。",
        "",
        "## 关节身体从窄槽离开",
        "",
        "两面墙内缘相距 8 mm，尽头封闭，墙高 39.95 mm。仅在胸部通过开口外 0.86 mm 平面、离中线小于 4 mm 且背轴余弦大于 0.65 时记录通过。越过平面时仍倾倒的轨迹不计成功。先报告 9 秒原结果，再列相同初态延长到 30 秒的结果。两个时长使用同一判据。",
        "",
        "| 初态 | 9 s 窗口 | 30 s 窗口 | 碰触 s | 接触帧平移 mm | 退行 s | 倒置 s | 窗末背轴 |",
        "|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    long = read("life/posture-long")["rows"]
    assert len(long) == 6
    early = sum(x["exit"] is not None for x in groups["corner"])
    assert early == 3
    for x, r in zip(groups["corner"], long):
        assert (
            x["seed"] == r["seed"]
            and r["steps"] == 3000
            and r["profile"][:180] == x["profile"]
        )
        assert x["exit"] == (r["exit"] if r["exit"] and r["exit"] <= 900 else None)
        lines.append(
            f"| {r['seed']} | {sec(x['exit'])} | {sec(r['exit'])} | {sec(r['contact'])} | {r['along']:.1f} | {sec(r['retreat'])} | {sec(r['inverted'])} | {r['end']:.2f} |"
        )
    n = sum(r["exit"] is not None for r in long)
    lines += [
        "",
        f"[原版延长试验](posture-long.json)逐项复核了前 9 秒每 50 ms 的记录，全部重合。按同一出口标准，短窗 {early}/6，长窗 {n}/6。碰撞时累计平移包括来回移动。即使此前有起飞、同一处往复或倒着冲出开口，也需要亲自满足出口条件。",
    ]
    new = root / "life/posture-long-new.json"
    if new.exists() and len((novel := read("life/posture-long-new")["rows"])) == 6:
        assert [x["seed"] for x in novel] == [8839, 69811, 77353, 83947, 92581, 90139]
        lines += [
            "",
            "### 独立复测",
            "",
            "[加入局部蒸发和方向波动后](posture-long-new.json)另取六个初态。各只首次通过时刻如下，未通过的个体保留横线。",
            "",
            "| 种子 | 通过 s | 首次起飞 s | 倒置 s | 接触 s | 接触帧平移 mm |",
            "|---:|---:|---:|---:|---:|---:|",
        ]
        for r in novel:
            lines.append(
                f"| {r['seed']} | {sec(r['exit'])} | {sec(r['firstFlight'])} | {sec(r['inverted'])} | {sec(r['contact'])} | {r['along']:.1f} |"
            )
        lines += [
            "",
            f"新组 9 秒时 {sum(bool(r['exit'] and r['exit']<=900)for r in novel)}/6，30 秒时 {sum(r['exit']is not None for r in novel)}/6。",
        ]
        failure = novel[0]
        assert failure["exit"] is None
        points = failure["profile"]
        beyond = next(v for v in points if v[1] > 9.86)
        upright = next(v for v in points if v[1] > 9.86 and v[4] > 0.75 and v[5])
        assert beyond[4] < 0 and beyond[0] < upright[0]
        lines += [
            "",
            f"未通过的 8839 在 {sec(beyond[0])} 秒已位于远面之外，但身体倒置，横向位置 {beyond[2]:.2f} mm 也在开口范围外。{sec(upright[0])} 秒在外部首次采样到直立承重，末位置 ({points[-1][1]:.2f}, {points[-1][2]:.2f}) mm。它离开了凹槽，但没有在规定的出口区域内正立通过，保留失败。此处以 50 ms 采样解释，原判据每 10 ms 计算。",
        ]
    lines += [
        "",
        "## 长时身体的 144 场角落和凹槽试验",
        "",
        "每组分别有 16 个角落和 8 个凹槽初态。关闭翅动力后由腿部脱困。错误触觉组将后端相撞也传给头部刚毛，这会促进持续倒向墙角。使用[首轮](../habitat/corners.json)和[修正侧向视觉后](../habitat/corners-profile.json)的全部个体。",
        "",
        "| 版本 | 条件 | 角落 10 / 30 s | 凹槽 10 / 30 s | 最久连续触壁 s | 最久受压不动 s | 最小能耗 |",
        "|---|---|---:|---:|---:|---:|---:|",
    ]

    def passed(rows, n):
        return sum(a["exit"] != None and a["exit"] <= n for a in rows)

    for key, name in [("corners", "首轮"), ("corners-profile", "复测")]:
        allrows = read("habitat/" + key)["rows"]
        assert len(allrows) == 72
        for arm, txt in [
            ("intact", "完整"),
            ("flight", "关闭翼动力"),
            ("uniformTouch", "错误触觉"),
        ]:
            r = [a for a in allrows if a["arm"] == arm]
            c = [a for a in r if a["scene"] < 4]
            u = [a for a in r if a["scene"] >= 4]
            assert len(c) == 16 and len(u) == 8
            if arm == "intact":
                assert passed(c, 30) >= 12 and passed(u, 30) >= 6
            if arm == "flight":
                assert passed(r, 30) > 0
            assert all(x["error"] < 1e-5 and x["cost"] > 0 for x in r)
            lines.append(
                f"| {name} | {txt} | {passed(c,10)} / {passed(c,30)} | {passed(u,10)} / {passed(u,30)} | {max(x['maxHold']for x in r):.2f} | {max(x['jam']for x in r):.2f} | {min(x['cost'] for x in r):.6f} |"
            )
    x, y = [r["seq"] for r in read("habitat/wall-resume")]
    dist = lambda t: hypot(t[-1][1] - t[0][1], t[-1][2] - t[0][2])
    assert x[0][:4] == y[0][:4] and dist(x) < 0.01 and dist(y) > 8
    lines += [
        "",
        f"[同一只被困个体](../habitat/wall-resume.json)从 1,145 秒时的状态续算十秒。旧触觉净移动 {dist(x):.2f} mm，按头部朝向修正后净移动 {dist(y):.2f} mm。各场的消耗按 4.1 J 满量程归一化。",
        "",
        "## 实际碰撞与停留反例",
        "",
        "| 关节个体 2901033527 | 倒置最长 s | 末态背轴余弦 | 第 53 秒后新离地 |",
        "|---|---:|---:|---:|",
    ]
    for key, title in [("basic", "基础"), ("hind", "后足补偿"), ("feedback", "负荷反馈")]:
        r = read("world/right-" + key)
        assert r["seed"] == 2901033527
        a = r["animals"][0]
        later = sum(b["start"] >= 5300 for b in a["flights"])
        lines.append(
            f"| [{title}](../world/right-{key}.json) | {sec(a['longestInversion'])} | {a['endUprightCos']:.3f} | {later} |"
        )
        if key == "feedback":
            assert later and a["endUprightCos"] > 0.75
    grip = read("world/grasp")
    noWing = [x for x in grip if x["group"] == "full" and x["cut"] == "noRightingWing"]
    results = [
        sum(x["first"] is not None for x in noWing if x["grip"] == key)
        for key in (False, True, "feedback")
    ]
    assert len(noWing) == 36
    lines += [
        "",
        f"这是一个特意追查的自然碰撞案例。不能把它算进六个新初姿的分母。[关闭翻身翼驱动](../world/grasp.json)且保留整图时，1.45 秒内基础、强抓握、反馈抓握的恢复分别为 {results[0]}/12、{results[1]}/12、{results[2]}/12。模型仍有明确失效条件。另有[高频倾角](../world/tilt.md)和[两个长时间贴墙个体](../world/edge.md)。",
        "",
        "| 靠墙样本，最后 60 秒 | 触壁 s | 静止 s | 沿壁累计 mm | 新离地次数 |",
        "|---|---:|---:|---:|---:|",
    ]
    q = read("world/edge")
    for a in q["rows"]:
        if a["perturbation"] != "continue":
            continue
        l = a["perSecond"]
        assert len(l) == 120

        def get(k):
            return sum(x[q["columns"].index(k)] for x in l[60:])

        n = l[-1][14] - l[59][14]
        lines.append(
            f"| {a['seed']} | {get('rim'):.2f} | {get('still'):.2f} | {get('tangentMm'):.1f} | {n} |"
        )
    lines += [
        "",
        "靠墙期间仍有沿壁运动，不能算作数值锁死。没有重新起飞的窗口原样保留。用[昼夜开发记录](../habitat/development/)核对睡眠、体水与持续用力，最终以[跨昼夜全组](../cohort/README.md)同一版本的结果约束外推。",
        "",
        "运行 `node tools/posture_trials.mjs` 与 `node tools/posture_trials.mjs --long`，另用 `--long --new` 复测。独立复核使用 `python3 tools/recovery_report.py --check`。",
    ]
    # An immobile but awake fly is not necessarily mechanically trapped.
    dry = read("cohort/1-01-noWater")
    f = dry["state"]["flies"][0]
    section = [x["flies"][0] for x in dry["trace"] if x["second"] >= 21 * 3600]
    assert len(section) > 5 and f["death"] == "water" and f["monitor"]["maxHold"] < 1
    assert all(x["awake"] > 0.8 and x["capacity"] < 0.19 for x in section)
    assert all(
        abs(x["dist"] - section[0]["dist"]) < 1e-5
        and x["e"] > y["e"]
        and x["w"] > y["w"]
        for x, y in zip(section, section[1:])
    )
    lines += [
        "",
        "## 长时静止的核查实例",
        "",
        f"[无独立水源个体 1-01](../cohort/1-01-noWater.json)最久连续清醒低速 {f['monitor']['still']:.2f} 秒。第 21 小时至终点，位置固定在 (22.43, −0.10) mm，未贴墙，唤醒读数为 1。体水从 {section[0]['w']:.2%} 下降至 {section[-1]['w']:.2%}，运动能力从 {section[0]['capacity']:.2%} 降至零，能量从 {section[0]['e']:.2%} 降到 {section[-1]['e']:.2%}。这段静止符合失水时运动驱动低于步态启动阈值。全程连续抵壁最长 {f['monitor']['maxHold']:.2f} 秒。将失能和睡眠分开，不能据此认定所有静止都已解释。",
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    text = table()
    p = root / "life/recovery.md"
    if "--check" in sys.argv:
        assert text == p.read_text()
    else:
        p.write_text(text)
