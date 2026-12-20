"""Score fixed barriers in the long-duration model with independent time alignment."""
from pathlib import Path
from bisect import bisect_left
import sys, json, math

root = Path(__file__).resolve().parents[1]
out = root / "results/life"
load = lambda path: json.loads(path.read_bytes())


def save(name, text):
    if "--check" in sys.argv:
        assert (out / name).read_text() == text
    else:
        (out / name).write_text(text)


versions = {"original": "V1", "floor": "近地力"}
arms = {"intact": "完整", "occluded": "遮内墙", "deafferent": "去体表触觉"}
forms = {"high": "高墙", "wide": "宽墙"}
pairs = [(seed, side) for seed in (148391, 64067, 172933) for side in (1, -1)]


def check(key):
    d = load(out / ("room-" + key + ".json"))
    assert (
        d["version"] == key
        and d["revision"] == load(root / "results/cohort/frozen.json")["revision"]
    )
    assert d["source"] == (
        d["revision"]
        if key == "original"
        else load(root / "wake/registration.json")["hashes"]
    )
    assert d["settings"] == dict(x=-12, y=0, energy=0.32, water=0.94)
    assert (
        d["columns"]
        == "ms x y z speed foot lip foodNL front wallLeft wallRight hit heading leftOdor rightOdor strike".split()
    )
    q = {(x["seed"], x["side"], x["form"], x["arm"]): x for x in d["rows"]}
    assert len(d["rows"]) == len(d["cases"]) == len(q) == 48
    for seed, side in pairs:
        a = q[(seed, side, "empty", "absent")]
        b = q[(seed, side, "empty", "maskedAbsent")]
        for col in ("final", "points", "clips"):
            assert a[col] == b[col]
        for name in forms:
            for arm in arms:
                assert (seed, side, name, arm) in q
    for cfg, x in zip(d["cases"], d["rows"], strict=True):
        assert cfg == {k: x[k] for k in cfg}
        h = x["points"]
        assert all(y[0] > z[0] and y[7] >= z[7] for z, y in zip(h, h[1:]))
        assert all(
            len(z) == len(d["columns"]) and all(map(math.isfinite, z)) for z in h
        )
        assert (
            h[-1][0] == 30000
            and x["final"]["second"] == 30
            and x["final"]["flies"][0]["alive"]
        )
        assert all(z[11] in (0, 1) and z[15] in (0, 1) for z in h)
        assert x["cpu"] > 0 and x["peakKiB"] > 0 and x["elapsed"] > 0
        assert len(x["clips"]) == 2
        for t, z in zip((6400, 30000), x["clips"], strict=True):
            assert t == z["until"] and not z["through"] and not z["over"]
            assert (z["swallowed"] > 0) == (z["sip"] != None)
            if z["sip"] != None:
                assert z["lip"] and z["lip"] <= z["sip"] <= t
            if x["form"] == "empty":
                assert z["touchMS"] == 0
            assert bool(z["visits"]) == bool(z["firstBump"]) == bool(z["touchMS"])
            assert (z["shift"] > 2) == bool(z["firstShift"])
            if z["firstShift"]:
                assert z["firstShift"] < (z["firstBump"] or t + 1)
            if z["cleared"]:
                assert z["crossed"] and z["crossed"] <= z["cleared"]
            for e in h:
                if e[0] > t:
                    break
                if e[11]:
                    assert z["firstBump"] and z["firstBump"] <= e[0]
                if e[7] > 0:
                    assert z["sip"] and z["sip"] <= e[0]
                if e[1] < -5.8 and e[0] < (z["firstBump"] or t + 1):
                    assert x["side"] * e[2] <= z["shift"] + 0.000006
                if e[0] == t:
                    assert abs(z["swallowed"] - e[7]) < 0.000006
        for k in ("touchMS", "rimMS", "wingWall", "wingRoof", "swallowed", "visits"):
            assert x["clips"][0][k] <= x["clips"][1][k]
    return q


def clean(z):
    return bool(
        not z["touchMS"]
        and z["cleared"]
        and z["sip"]
        and z["crossed"] <= z["cleared"] <= z["sip"]
        and z["swallowed"] > 0
    )


def divergence(a, b, index):
    x, y = a["clips"][index], b["clips"][index]
    limit = min(x["firstBump"] or 30001, y["firstBump"] or 30001, x["until"] + 1)

    def points(q):
        h = [[0, -12, 0]] + [r[:3] for r in q["points"] if r[0] < limit]
        times = [r[0] for r in h]

        def position(t):
            j = bisect_left(times, t)
            if times[j] == t:
                return h[j][1:]
            f = (t - times[j - 1]) / (times[j] - times[j - 1])
            return [(1 - f) * h[j - 1][i] + f * h[j][i] for i in (1, 2)]

        return position, times[-1]

    pa, end1 = points(a)
    pb, end2 = points(b)
    d = [(t, math.dist(pa(t), pb(t))) for t in range(50, min(end1, end2) + 1, 50)]
    return next((t for t, r in d if r > 0.25), None), max((r for t, r in d), default=0)


def aggregate(rows):
    return dict(
        count=len(rows),
        hit=sum(x["touchMS"] > 0 for x in rows),
        contact=sum(x["touchMS"] for x in rows),
        rim=sum(x["rimMS"] for x in rows),
        wing=sum(x["wingWall"] for x in rows),
        shift=sum(x["shift"] > 2 for x in rows),
        fly=sum(x["flight"] > 0 for x in rows),
        clear=sum(bool(x["cleared"]) for x in rows),
        sip=sum(bool(x["sip"]) for x in rows),
        clean=sum(clean(x) for x in rows),
    )


def report(armsRun):
    outp = [
        "# 在长时身体上重测固定墙和摄食",
        "",
        "[判据](../../motion/TRANSFER.md) · [原关节试验](obstacles.md) · [配对差异](room-screen-summary.json)",
        "",
        "每个版本使用三个起点各两侧。6.4 秒的读数与 30 秒来自同一条轨迹。内墙接触为躯体求解器产生的接触步总时长。翼边界干涉可能同时包含外墙或内墙，不能将它与躯体接触时间直接相加。无碰绕行要求在完全没有内墙身体接触时清出远边 1.5 mm 并实际吞咽。高墙都不能越顶。",
    ]
    result = {}
    for version in armsRun:
        q = check(version)
        rows = list(q.values())
        result[version] = {}
        outp += [
            "",
            f"## [{versions[version]} 原始记录](room-{version}.json)",
            "",
            f"已有 48 场，逐步计算时间合计 {sum(x['elapsed'] for x in rows):.1f} 秒，累计 CPU {sum(x['cpu']for x in rows):.1f} 秒，进程峰值 {max(x['peakKiB']for x in rows)/1024:.1f} MiB。六对无内墙对照在遮挡操作前后的神经与身体采样一致。",
            "",
            "| 时间 s | 墙 | 处理 | 碰撞 | 接触 s | 外壁 s | 翅干涉 s | 提前侧移 | 起飞 | 清出 | 吞咽 | 无碰绕行实吞 |",
            "|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        ]
        details = []
        for i, dt in enumerate((6.4, 30)):
            group = {}
            for name, title in forms.items():
                v = {}
                for arm, tag in arms.items():
                    z = aggregate([q[(a, b, name, arm)]["clips"][i] for a, b in pairs])
                    v[arm] = z
                    outp.append(
                        f"| {dt} | {title} | {tag} | {z['hit']} | {z['contact']/1000:.2f} | {z['rim']/1000:.2f} | {z['wing']:.2f} | {z['shift']} | {z['fly']} | {z['clear']} | {z['sip']} | {z['clean']} |"
                    )
                contrasts = []
                for seed, side in pairs:
                    a = q[seed, side, name, "intact"]
                    b = q[seed, side, name, "occluded"]
                    t, dist = divergence(a, b, i)
                    u, w = a["clips"][i], b["clips"][i]
                    contrasts.append(
                        dict(
                            seed=seed,
                            side=side,
                            first=t,
                            difference=dist,
                            advantage=bool(t and clean(u) and w["touchMS"]),
                            reverse=bool(t and clean(w) and u["touchMS"]),
                        )
                    )
                n = sum(c["advantage"] for c in contrasts)
                m = sum(c["reverse"] for c in contrasts)
                full = v["intact"]
                gate = (
                    full["clean"] >= 3
                    and full["shift"] >= 3
                    and full["contact"] < v["occluded"]["contact"]
                    and n >= 1
                )
                group[name] = dict(conditions=v, contrasts=contrasts, passAll=gate)
                details += [
                    "",
                    f"{dt} 秒{title}，有利配对 {n}/6，反向配对 {m}/6。额外迁移条件{'达到' if gate else '未达到'}。",
                ]
            z = aggregate([q[(a, b, "empty", "absent")]["clips"][i] for a, b in pairs])
            group["absent"] = z
            result[version][str(dt)] = group
            outp.append(
                f"| {dt} | 无内墙 | 对照 | 0 | 0 | {z['rim']/1000:.2f} | {z['wing']:.2f} | — | {z['fly']} | {z['clear']} | {z['sip']} | — |"
            )
        outp.extend(details)
    outp += [
        "",
        "轨迹在两组较早碰撞之前每 50 ms 线性对齐一次，不借用接触后的记录。有利配对要求接触前平面差先超过 0.25 mm，完整组无碰通过并摄入，而遮挡组实际碰墙。反向配对交换两组。只统计起点相同的个体。",
        "",
        "观察室关节腿的接触与长时身体的碰撞半径近似不能互换。长时版本没有身体滚转自由度。用 `python3 tools/screen_transfer.py --check` 复核。",
    ]
    save("room-screen-summary.json", json.dumps(result, indent=2) + "\n")
    save("room-screens.md", "\n".join(outp) + "\n")
    print("Verified 48 trials per version", armsRun)


if __name__ == "__main__":
    report(("original",) if "--original" in sys.argv else tuple(versions))
