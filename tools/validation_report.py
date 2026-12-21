"""Reconstruct the within-flight definition from measurements, not labels."""
from pathlib import Path
from math import isfinite, cos, sin
from statistics import median
import json, sys, hashlib
from flight_life_report import cycles

repo = Path(__file__).resolve().parents[1]
where = repo / "results/night"
base = repo / "night"
old = [331177, 621732, 913181, 476773, 680642, 701749]
new = [30493, 42767, 55139, 78367, 82031, 99707]
names = {
    "room": "原明室 75 秒",
    "day": "持续明亮",
    "dark": "持续黑暗",
    "noGate": "撤下起飞调制",
    "noLight": "关闭 L3",
    "noLanding": "关闭着陆下行",
    "noFlow": "撤下视动基线",
    "noArista": "关闭触角气流",
    "noCoupling": "关闭维持调制",
    "transition": "第 4 秒关灯",
}
blocks = {
    "noGate": "illuminationGate",
    "noLight": "L3",
    "noLanding": "landing",
    "noFlow": "blankSilenced",
    "noArista": "JOwind",
    "noCoupling": "windExcitation",
}
traceLabels = "second x y z vz stroke force tonic flex starts support speed arrest airborne temperature contact vertical".split()
edgeLabels = "second airborne support vx vy vz speed yaw pitch freq stroke flex reach dim strain cue forwardUpwind".split()


def read(p):
    return json.loads(p.read_bytes())


def write(path, s):
    if "--check" in sys.argv:
        assert path.read_text() == s, path
    else:
        path.write_text(s)


def verify_hashes(keys):
    assert keys["revision"] == read(repo / "results/cohort/frozen.json")["revision"]
    for f, h in keys.items():
        if f != "revision":
            assert hashlib.sha256((base / f).read_bytes()).hexdigest() == h, f


def abrupt(q, x):
    p = x["edge"]
    track = x["light"]
    if "edge" not in q:
        assert not track and p is None
        return None
    assert q["edge"] == 4 and p and p["t"] == 4
    assert all(len(z) == len(edgeLabels) and all(map(isfinite, z)) for z in track)
    assert all(a[0] < b[0] for a, b in zip(track, track[1:]))
    initial = next(z for z in track if z[0] == 4)
    later = [z for z in track if z[0] > 4]
    assert bool(initial[1]) == p["flight"]
    assert (
        abs(initial[11] - p["reach"]) <= 0.000001
        and abs(initial[6] - p["speed"]) <= 0.000001
    )
    assert initial[13] == 0 and later[-1][13] > 0.98
    leg = next((round(z[0] - 4, 4) for z in later if z[11] > 0.025), None)
    if leg is not None:
        assert p["firstAfter"] == leg
    # Hold the pre-step heading fixed when measuring its forward projection.
    y = initial[7]
    before = initial[3] * cos(y) + initial[4] * sin(y)
    air = []
    for z in later:
        if not z[1] or z[2]:
            break
        if z[0] <= 4.15:
            air.append(z)
    halt = next(
        (round((z[0] - 4) * 1000) for z in air if z[3] * cos(y) + z[4] * sin(y) <= 0),
        None,
    )
    return dict(
        active=p["flight"],
        initiallyExtended=p["reach"] > 0.025,
        delay=None if leg == None else round(leg * 1000),
        forward=round(before, 3),
        haltMS=halt if before > 0 else None,
        pitchIncrease=max(
            ((z[8] - initial[8]) * 57.295779513 for z in air), default=None
        ),
        frequencyIncrease=max(
            ((z[9] / initial[9] - 1) * 100 for z in air if initial[9] > 0), default=None
        ),
    )


def qualify(e):
    return bool(
        e["firstReach"] is not None
        and e["firstReach"] < e["touch"]
        and e["touchReach"] > 0.025
        and e["peakDown"] > 1
        and e["impact"] < 0.9 * e["peakDown"]
    )


def score(q, x, *, bounds=(52, 32, 38)):
    xlim, ylim, zlim = bounds
    h = x["trace"]
    ev = x["events"]
    assert all(len(r) == len(traceLabels) and all(map(isfinite, r)) for r in h)
    assert 0 < h[0][0] <= 0.04 and q["seconds"] - 0.101 < h[-1][0] <= q["seconds"]
    assert all(a[0] < b[0] and a[9] <= b[9] for a, b in zip(h, h[1:]))
    assert all(
        -xlim < r[1] < xlim
        and -ylim < r[2] < ylim
        and 0 <= r[3] <= zlim
        and not (r[10] and r[13])
        for r in h
    )
    assert x["peakKiB"] > 0 and x["cpu"] > 0 and x["error"] < 1e-5
    assert x["contactModel"]["positive"] <= x["contactModel"]["dissipated"] + 1e-5
    assert len(ev) == x["started"] and all(e["impulse"] > 0 for e in ev)
    assert all(e["touch"] and e["touch"] < z["start"] for e, z in zip(ev, ev[1:]))
    landed = [e for e in ev if e["touch"] is not None]
    for e in landed:
        assert e["impact"] >= 0 and e["touch"] > e["start"]
        assert e["slowing"] == (e["peakDown"] > 1 and e["impact"] < 0.9 * e["peakDown"])
        assert e["extension"] == bool(
            e["firstReach"] != None
            and e["firstReach"] < e["touch"]
            and e["touchReach"] > 0.025
        )
    assert x["landed"] == len(landed)
    assert x["resolved"] == sum(qualify(e) for e in landed)
    assert x["leg"] == sum(e["extension"] for e in landed)
    assert x["slowing"] == sum(e["slowing"] for e in landed)
    assert abs(max((e["impact"] for e in landed), default=0) - x["maxImpact"]) < 1e-6
    assert x["repeat"] == sum(e["precedingSupport"] >= 0.08 - 1e-7 for e in ev[1:])
    repeat = sum(
        qualify(e) and z["precedingSupport"] >= 0.08 for e, z in zip(ev, ev[1:])
    )
    # Secondary, stricter reading from pre-impact samples. Missing velocity
    # information stays in the denominator.
    near = []
    for e in landed:
        approach = [
            z
            for z in h
            if e["start"] <= z[0] < e["touch"]
            and e["touch"] - z[0] <= 0.6
            and not z[10]
        ]
        fast = max((-z[4] for z in approach), default=0)
        near.append(bool(qualify(e) and fast > 0 and e["impact"] < 0.9 * fast))
    found = cycles(x, False, bounds=bounds)
    bins = [
        sum(i * 25 < e["start"] <= (i + 1) * 25 for e in ev)
        for i in range((q["seconds"] + 24) // 25)
    ]
    assert sum(bins) == len(ev)
    return {
        **{
            k: x[k]
            for k in "started repeat landed leg slowing resolved clear top contact roof maxImpact peakKiB elapsed cpu error peak".split()
        },
        "seed": q["seed"],
        "gust": q["gust"],
        "verified": sum(near),
        "cycles": len(found),
        "repeatResolved": repeat,
        "intervals": bins,
        "unfinished": len(ev) - len(landed),
        "noReturn": int(bool(ev) and ev[-1]["touch"] != None),
        "change": abrupt(q, x),
    }


def summary(rows):
    return {
        **{
            k: sum(x[k] for x in rows)
            for k in (
                "started",
                "repeat",
                "landed",
                "leg",
                "slowing",
                "resolved",
                "verified",
                "repeatResolved",
                "top",
                "roof",
                "contact",
                "elapsed",
                "cpu",
                "unfinished",
                "noReturn",
            )
        },
        "maxImpact": max(x["maxImpact"] for x in rows),
        "maxError": max(x["error"] for x in rows),
        "peakKiB": max(x["peakKiB"] for x in rows),
        "flight": sum(bool(x["started"]) for x in rows),
        "windows": sum(all(x["intervals"]) for x in rows),
        "passed": sum(x["cycles"] > 0 for x in rows),
        "clear": sum(x["clear"] >= 5 for x in rows),
    }


def group(data, key, tag, params, seeds):
    assert data["group"] == key and data["tag"] == tag
    assert data["monitorLabels"] == traceLabels and data["edgeLabels"] == edgeLabels
    assert len(data["rows"]) == len(data["cases"]) == 12
    assert [(c["seed"], c["gust"]) for c in data["cases"]] == [
        (seed, g) for seed in (old if key == "room" else seeds) for g in (0, 1)
    ]
    rows = []
    for q, x in zip(data["cases"], data["rows"], strict=True):
        assert (
            q["temperature"] == 25
            and q["water"] == 0.94
            and q["energy"] == 0.49
            and q["params"] == params
        )
        assert q["seconds"] == (75 if key == "room" else 150)
        assert q.get("cut", {}) == ({blocks[key]: True} if key in blocks else {})
        assert q["light"] == int(key in ("room", "day")) and q.get("edge") == (
            4 if key == "transition" else None
        )
        rows.append(score(q, x))
    return dict(rows=rows, summary=summary(rows))


def table(rows):
    return [
        "| 初态 | 风 | 每 25 秒启动 | 落地 | 伸足且减速 | 其后复飞 | 完整循环 | 净空最长 s | 触顶 s | 最高末速 mm/s |",
        "|---|---:|---|---:|---:|---:|---:|---:|---:|---:|",
    ] + [
        f"| {x['seed']} | {x['gust']} | {' / '.join(str(k)for k in x['intervals'])} | {x['landed']} | {x['resolved']} | {x['repeatResolved']} | {x['cycles']} | {x['clear']:.2f} | {x['top']:.2f} | {x['maxImpact']:.2f} |"
        for x in rows
    ]


def regression():
    a = read(where / "regression/room.json")
    g = group(a, "room", "regression", {}, old)
    verify_hashes(a["hashes"])
    s = g["summary"]
    lines = [
        "# 亮光下的运动学复核",
        "",
        "[原始记录](room.json) · [明暗复测设计](../../../night/VALIDATION.md) · [改动前](../../habitat/flight.md)",
        "",
        f"使用原有的六个种子和两种风况，{s['windows']}/12 场在三个窗口都起飞，{s['clear']}/12 场有一段至少五秒的连续净空，{s['passed']}/12 场在同一次飞行中符合净空、减速、伸足、接地和复飞的全部判据。重复使用原种子不算新增证据。",
        "",
        *table(g["rows"]),
        "",
        f"12 场中接地 {s['landed']} 次，{s['resolved']} 次同时伸足和减速。观察窗结束仍有 {s['unfinished']} 段在飞行，另有 {s['noReturn']} 场最后已落地但没有再离地。累计身体触及边界 {s['contact']:.2f} 秒，触顶 {s['top']:.2f} 秒。风 0 为静风，风 1 为微风加阵风。总 CPU {s['cpu']:.1f} 秒，单进程内存峰值 {s['peakKiB']/1024:.1f} MiB。",
        "",
        "复核用 `python3 tools/validation_report.py --regression --check`。",
    ]
    write(where / "regression/README.md", "\n".join(lines) + "\n")
    return a


def classify(s):
    day, dark = s["day"]["summary"], s["dark"]["summary"]
    return {
        "dayCycles": s["room"]["summary"]["passed"] >= 9,
        "darkLess": 0 < dark["started"] < day["started"],
        "darkJoint": dark["landed"] >= 5 and 5 * dark["resolved"] >= 4 * dark["landed"],
        "darkRepeat": dark["repeatResolved"] > 0,
    }


def paired(a, b):
    out = []
    for x, y in zip(a["rows"], b["rows"], strict=True):
        assert (x["seed"], x["gust"]) == (y["seed"], y["gust"])
        out.append(
            dict(
                seed=x["seed"],
                gust=x["gust"],
                starts=x["started"] - y["started"],
                leg=x["leg"] - y["leg"],
                landings=x["landed"] - y["landed"],
                resolved=x["resolved"] - y["resolved"],
                impact=x["maxImpact"] - y["maxImpact"],
            )
        )
    return out


def formatnum(k):
    return "—" if k is None else f"{k:.2f}"


def change_notes(summary):
    out = [
        "",
        "## 固定时刻关灯",
        "",
        "每场 4 秒时关灯。关灯前已在飞行和已伸足分别记录。潜伏期只统计当时正在飞行且伸足读数尚未达到 0.025 的场次。前进速度投影到关灯时的固定方向，在之后 150 ms 或失去空中状态之前检验有无变为零或负值。俯仰和翼频均取相同区间的最大相对变化。俯仰是约化身体的力轴角度，不能解释为完整刚体姿态。",
        "",
        "| 初态 | 风 | 在飞 | 足已伸 | 伸足潜伏 ms | 前进 mm/s | 前进停止 ms | 俯仰增量 ° | 翼频变化 % |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    active, extended, apply, stop, delay = 0, 0, 0, 0, []
    for r in summary["rows"]:
        x = r["change"]
        active += int(x["active"])
        extended += int(x["active"] and x["initiallyExtended"])
        if x["active"] and x["forward"] > 0:
            apply += 1
            stop += int(x["haltMS"] != None)
        d = x["delay"] if x["active"] and not x["initiallyExtended"] else None
        if d != None:
            delay.append(d)
        out.append(
            f"| {r['seed']} | {r['gust']} | {int(x['active'])} | {int(x['initiallyExtended'])} | {formatnum(d)} | {formatnum(x['forward'])} | {formatnum(x['haltMS'])} | {formatnum(x['pitchIncrease'])} | {formatnum(x['frequencyIncrease'])} |"
        )
    out += [
        "",
        f"关灯时有 {active}/12 正在飞行，其中 {extended} 个已经伸足。其余 {active-extended} 个在 500 ms 内测到 {len(delay)} 次伸足，潜伏期中位数 {formatnum(median(delay) if delay else None)} ms。关灯时正在向前飞的 {apply} 场中，{stop} 场在此后 150 ms 内测到前进方向的速度归零或反转。",
        "",
        "[活体研究](https://doi.org/10.1242/jeb.251675)中的关灯刺激也引起俯仰、前进速度和翼频的改变。这里按 10 ms 的离散时间观察的是平均步态与简化力轴，触地前的竖直速度下降和关灯瞬间的前进制动必须分别解释。",
    ]
    return out


def validate(a):
    scheme = read(base / "freeze.json")
    assert set(names) == set(scheme["designs"])
    verify_hashes(scheme["hashes"])
    tag = scheme["tag"]
    path = where / tag
    assert path.parent == where
    if tag == "round1":
        assert scheme["seeds"] == new
    result = {}
    for key in names:
        f = path / (key + ".json")
        if not f.exists():
            assert "--complete" not in sys.argv, f
            continue
        d = read(f)
        if len(d["rows"]) < 12:
            assert "--complete" not in sys.argv, f
            continue
        assert d["hashes"] == scheme["hashes"]
        g = group(d, key, tag, scheme["params"], scheme["seeds"])
        if key == "room":
            for x, y in zip(d["rows"], a["rows"], strict=True):
                assert x["trace"] == y["trace"] and x["events"] == y["events"]
        result[key] = g
    assert all(k in result for k in ("room", "day", "dark"))
    complete = set(result) == set(names)
    gates = classify(result)
    passed = complete and all(gates.values())
    comparison = {
        k: paired(result["dark"], v)
        for k, v in result.items()
        if k not in ("room", "dark", "transition")
    }
    write(
        path / "summary.json",
        json.dumps(
            {
                "version": tag,
                "all": complete,
                "gates": gates,
                "passed": passed,
                "groups": result,
                "vs": comparison,
            },
            indent=2,
        )
        + "\n",
    )
    out = [
        "# 明暗飞行的留出试验",
        "",
        "[登记方案](../../../night/VALIDATION.md) · [参数与校验值](../../../night/freeze.json) · [逐场复核](summary.json) · [原明室回归](../regression/README.md)",
        "",
        f"已完成并复核 {len(result)}/{len(names)} 组。"
        + (
            "短时飞行判据均达到，仍需跨昼夜复测。"
            if passed
            else "本轮短时验证未通过，不进入跨昼夜复测。"
            if complete
            else "短时飞行判据尚未全部确认。"
        ),
        "",
        "不同组从同一批初态重新释放。除回归组外，每组 12 场，每场 150 秒。两个风况重复使用同一个种子，独立初态数为 6。关灯组从亮转暗，其余保持固定照明。相同的控制器、身体、温度、饱食度和水分用于每一场。",
        "",
        "| 测试 | 有飞行 | 起飞 | 复飞 | 落地 | 伸足 | 减速 | 伸足并减速 | 末段也通过 | 两项后复飞 | 完整循环场次 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for key, d in result.items():
        x = d["summary"]
        out.append(
            f"| [{names[key]}]({key}.json) | {x['flight']}/12 | {x['started']} | {x['repeat']} | {x['landed']} | {x['leg']} | {x['slowing']} | {x['resolved']} | {x['verified']} | {x['repeatResolved']} | {x['passed']}/12 |"
        )
    out += [
        "",
        "伸足和减速必须先于实际承重。末段复核另从 100 ms 采样中取落地前 600 ms 的下降峰值，包括看不到充分速度变化的失败例。两项后复飞需要至少 80 ms 的承重。完整循环还要求同一段有至少 5 秒连续净空，且末段减速及地面停留在采样中均可核对。前两项、复飞用事件计数，最后一项用场次计数。",
        "",
        "| 测试 | 触边 s | 触顶 s | 距顶 0.25 mm 内 s | 未落地 | 末次未复飞 | 峰值末速 mm/s | CPU 秒 | 实际秒 | 峰值 MiB |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for key, d in result.items():
        x = d["summary"]
        out.append(
            f"| {names[key]} | {x['contact']:.2f} | {x['top']:.2f} | {x['roof']:.2f} | {x['unfinished']} | {x['noReturn']} | {x['maxImpact']:.2f} | {x['cpu']:.1f} | {x['elapsed']:.1f} | {x['peakKiB']/1024:.1f} |"
        )
    out += [
        "",
        "触顶及触边统计胸部，接近顶部不代表躯体已碰撞。翅面有单独的碰撞和能量核算。未落地指结束时最后一段尚未接触。末次未复飞指最后一次已经接地且没有再离地，包括观察窗剩余时间很短的情形。累计实际秒数为各场计算用时之和，内存为进程最高驻留。",
        "",
        "## 事前判据",
        "",
    ]
    for k, label in {
        "dayCycles": "明室至少 9/12 场完成循环",
        "darkLess": "暗处起飞少于明处且大于零",
        "darkJoint": "暗处至少 5 次触地且至少 80% 同时伸足和减速",
        "darkRepeat": "暗处至少一次完整着陆、支撑和复飞",
    }.items():
        out.append(f"- {label}，{'达到' if gates[k] else '未达到'}。")
    out += ["", "## 同初态下的离地与接地", "", "风 0 为静风，风 1 为微风和阵风。风从外界施加，相对气流仍包含昆虫本身的运动。"]
    for k in ("day", "dark"):
        out += ["", "### " + names[k], "", *table(result[k]["rows"])]
    if "transition" in result:
        out.extend(change_notes(result["transition"]))
    out += [
        "",
        "复核使用 `python3 tools/validation_report.py --check`。加 `--complete` 时要求上述所有处理均已完成。",
    ]
    write(path / "README.md", "\n".join(out) + "\n")
    print("All contrasts", complete, "gates", gates, "short trial", passed)


if __name__ == "__main__":
    a = regression()
    print("Rechecked the 12 original rooms including the 100 ms samples.")
    if "--regression" not in sys.argv:
        validate(a)
