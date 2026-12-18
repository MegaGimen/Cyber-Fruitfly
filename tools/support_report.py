"""Report paired controls for the added tarsal feedback. Never filter failures by outcome."""

import csv
import json
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "results/world"


def read(path):
    return json.loads((root / (path + ".json")).read_text())


def coord(a):
    return (a.get("trial", a.get("name", "")), a["seed"], a["scene"], a.get("portion"))


def checks():
    tables = {}
    moved = []
    for src, label in (
        ("twitch", "脉冲主试验"),
        ("trials", "渐变主试验"),
        ("replication", "长试验与取食"),
        ("food-access", "保留或撤走食源"),
    ):
        old = read("baseline/" + src)
        live = read(src)
        assert len(old) == len(live)
        stats = Counter()
        for prior, now in zip(old, live, strict=True):
            assert coord(prior) == coord(now)
            for field in (
                "tdt",
                "cut",
                "env",
                "stimulus",
                "steps",
                "bodyOnly",
                "initialEnergy",
                "move",
                "environment",
            ):
                assert prior.get(field) == now.get(field), (src, coord(now), field)
            assert now["grip"] == "feedback" and not prior.get("grip")
            active = any(a["traction"]["firstForce"] is not None for a in now["animals"])
            changed = prior["poseDigest"] != now["poseDigest"]
            if not active:
                assert not changed, (src, coord(now), "motion changed without activation")
            stats.update(total=1, active=int(active), changed=int(changed))
            for j, (u, v) in enumerate(zip(prior["animals"], now["animals"], strict=True)):
                t = v["traction"]
                assert (t["firstForce"] is not None) == (t["recruitedTicks"] > 0)
                if t["firstForce"] is not None:
                    assert t["firstPressure"] and t["firstForce"] > t["firstPressure"]
                if not active:
                    assert u == {k: x for k, x in v.items() if k != "traction"}, (
                        src,
                        coord(now),
                        "non-motor difference",
                    )
                if active or changed or u["invertedTicks"] or v["invertedTicks"]:
                    moved.append((label, now, j, u, v))
        tables[label] = stats
    return tables, moved


def t(k):
    return f"{k / 100:.2f}" if k is not None else "—"


def window_counts(a):
    return [sum(start < b["start"] <= start + 2500 for b in a["flights"]) for start in [0, 2500, 5000]]


def independent():
    rows = read("validation")
    older = read("replication")
    assert not {r["seed"] for r in rows} & {r["seed"] for r in older}
    assert len(rows) == 12
    text = [
        "## 六个未参与修正的新初态",
        "",
        "每个初态从站立开始，分别在微风和静风下运行 75 秒。均使用脉冲跳肌与负荷反馈。"
        "筛查时不排除倒置、未复飞或末尾仍未恢复的情况。三个时间段沿用修正前的判据。"
        "每个场景的六个初态中，至少四个应在每个 25 秒区间都起飞至少一次。",
        "",
        "![另六个初态的全部飞行时刻](validation.svg)",
        "",
        "| 种子 | 风况 | 三段的起飞次数 | 总次数 | 最后一次起飞 s | 倒置 s | 最长连续倒置 s | 额外抓附 s | 末姿态背轴分量 |",
        "|---|---|---|---:|---:|---:|---:|---:|---:|",
    ]
    for scene, tag in [(18, "微风"), (4, "静风")]:
        group = [r for r in rows if r["scene"] == scene]
        passed = 0
        for row in group:
            a = row["animals"][0]
            windows = window_counts(a)
            passed += int(all(windows))
            times = "、".join(map(str, windows))
            last = t(a["flights"][-1]["start"]) if a["flights"] else "—"
            link = (
                f"https://megagimen.github.io/Cyber-Fruitfly/?vision=static&scene={scene}&seed={row['seed']}"
            )
            text.append(
                f"| [{row['seed']}]({link}) | {tag} | {times} | {a['takeoffs']} | {last} | {t(a['invertedTicks'])} | {t(a['longestInversion'])} | {t(a['traction']['recruitedTicks'])} | {a['endUprightCos']:.3f} |"
            )
        text.append(f"| **{tag}三段均起飞** | **{passed}/{len(group)}** | | | | | | | |")
    text.extend(
        [
            "",
            "没有触发新支路的试验主要检验常规活动。它们对翻身成功率提供的信息很少。详细数据见[本批全部试验](validation.json)。",
            "",
        ]
    )
    return text


def support_report():
    table, pairs = checks()
    text = [
        "# 翻倒、抓附和复飞",
        "",
        "[看同一段运动的三种结果](https://megagimen.github.io/Cyber-Fruitfly/righting.html?event=impact) · [解剖证据和推断](../../essay.md#world04) · [撞击复测](impacts.md) · [全部主试验](README.md)",
        "",
        "## 为什么增加负荷反馈",
        "",
        "首批长试验中，种子 2901033527 在静风空场里撞到边界。最后一次振翅离地始于 49.81 s，随后翻倒，至 75 s 都没有重新站稳。"
        "这条失败轨迹参与了开发。先用倒置开始前的关节与神经状态检查可能原因，再从第 1 帧独立运行完整模型、基础抓附和停止读取后足 15B 三个条件。"
        "下表显示完整的 75 秒。网页回放截取了其中的第 48 至 60 秒，横轴保留原始时刻。",
        "",
        "| 条件 | 首次倒置 s | 首次额外招募 s | 累计倒置 s | 最长连续倒置 s | 站稳起点 s | 站稳后再飞 s | 起飞总次数 | 最后背轴分量 |",
        "|---|---:|---:|---:|---:|---:|---|---:|---:|",
    ]
    for name, tag in [("basic", "基础抓附"), ("feedback", "负荷反馈"), ("hind", "关闭后足 15B 读出")]:
        trial = read("right-" + name)
        a = trial["animals"][0]
        with (root / f"right-{name}-tdt.csv").open() as f:
            samples = list(csv.DictReader(f))
        first = next(int(s["tick"]) for s in samples if float(s["upCos"]) < 0)
        tr = a.get("traction", {})
        stable = tr.get("upright")
        if name == "basic":
            assert a["invertedTicks"] == a["longestInversion"] == trial["steps"] - first + 1
        else:
            assert first == tr["firstInversion"]
        after = "、".join(t(b["start"]) for b in a["flights"] if stable and b["start"] > stable) or "—"
        url = "https://megagimen.github.io/Cyber-Fruitfly/righting.html?grip=" + name + "&at=51.0"
        text.append(
            f"| [{tag}]({url}) | {t(first)} | {t(tr.get('firstForce'))} | {t(a['invertedTicks'])} | {t(a['longestInversion'])} | {t(stable)} | {after} | {a['takeoffs']} | {a['endUprightCos']:.3f} |"
        )
    text.extend(
        [
            "",
            "站稳取最后一次倒置后、背轴朝上且有支撑的连续 80 ms 的起点。横线表示没有观测到。"
            "后足 15B 的干预只关闭该组对新增抓附的读出，原有走路、展翅和前足分支保留。"
            "它与活体中切掉后足、去翼或沉默整组细胞的效果不同。",
            "",
            "[基础数据](right-basic.json) · [负荷反馈数据](right-feedback.json) · [后足读出对照](right-hind.json) · [开发期全部短试跑](traction-pilot.csv)",
            "",
            "## 所有配对试验",
            "",
            "逐个条件从头重算。两组使用同一张连接图、种子、食量、刺激及气候。"
            "检查每只个体的额外抓附输入，比较两组整段轨迹的 109 维关节坐标摘要。"
            "若这一支路在整场都没有被招募，测试要求包括神经放电、姿态与摄入在内的原有读数逐项一致。"
            "双体场景只要任一只启动了这项反馈，就列为发生干预的场景。",
            "",
            "| 分组 | 配对数 | 触发负荷反馈 | 姿态摘要改变 |",
            "|---|---:|---:|---:|",
        ]
    )
    for k, s in table.items():
        text.append(f"| {k} | {s['total']} | {s['active']} | {s['changed']} |")
    text.extend(
        [
            "",
            "以下包括所有出现过倒置或启动过额外抓附的条件，保留加重或没有改善的结果。"
            "两值并列时，先列基础抓附，再列负荷反馈。累计倒置时间按 10 ms 分辨率计算。",
            "",
            "| 分组 | 条件 | 首次招募 s | 累计倒置 s | 最长连续倒置 s | 最终背轴分量 | 起飞次数 |",
            "|---|---|---:|---|---|---|---|",
        ]
    )
    for label, row, j, u, v in pairs:
        desc = (
            row.get("trial")
            or row.get("name")
            or f"{row['scene']} · {row['seed']} · {row.get('portion', '空场')}"
        )
        if len(row["animals"]) > 1:
            desc += f" · 个体 {j + 1}"
        text.append(
            f"| {label} | {desc} | {t(v['traction']['firstForce'])} | {t(u['invertedTicks'])} / {t(v['invertedTicks'])} | {t(u['longestInversion'])} / {t(v['longestInversion'])} | {u['endUprightCos']:.3f} / {v['endUprightCos']:.3f} | {u['takeoffs']} / {v['takeoffs']} |"
        )
    text.extend(
        [
            "",
            "原始对照包含[脉冲](baseline/twitch.json)、[渐变](baseline/trials.json)、[长试验与取食](baseline/replication.json)和[撤食](baseline/food-access.json)。对应网页条件可加 `grip=basic`。",
            "",
        ]
    )
    text.extend(independent())
    return "\n".join(text).rstrip() + "\n"
