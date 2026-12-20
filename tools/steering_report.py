"""Apply the same contact, clearance and actual ingestion checks to all arms."""
from collections import Counter
from pathlib import Path
from hashlib import sha256
import json, sys, math
from screen_transfer import clean, divergence, aggregate, versions, forms

base = Path(__file__).resolve().parents[1]
out = base / "results/life"
labels = {
    "intact": "完整",
    "occluded": "遮住内墙",
    "deafferent": "关闭刚毛",
    "silent": "撤下新增电流",
    "noLT": "关 LT51",
    "noLC": "关 LC33",
    "noMotion": "关 LLPC1",
    "prior": "原公式",
    "absent": "无墙",
    "maskedAbsent": "无墙遮挡",
}
prefix = "cyber-fly-steering-v1/"
seed = lambda s: int.from_bytes(sha256(s.encode()).digest()[:4], "big")
new = [seed(prefix + str(j)) for j in range(1, 4)]
old = [148391, 64067, 172933]
read = lambda f: json.loads(f.read_bytes())


def save(file, s):
    if "--check" in sys.argv:
        assert file.read_text() == s, file
    else:
        file.write_text(s)


def digest():
    s = sha256()
    for f in [
        "field.mjs",
        "transfer.mjs",
        "trial.mjs",
        "inputs.json",
        "PROTOCOL.md",
        "../motion/life.mjs",
        "../wake/registration.json",
    ]:
        s.update(f.encode())
        s.update((base / "steering" / f).read_bytes())
    return s.hexdigest()


def verify(row, cols, ch):
    h = row["points"]
    assert len(row["clips"]) == 2 and h[-1][0] == 30000
    assert row["final"]["flies"][0]["alive"] and row["final"]["second"] == 30
    assert all(
        math.isfinite(row[k]) and row[k] > 0 for k in ("cpu", "elapsed", "peakKiB")
    )
    assert all(z[0] > x[0] and z[7] >= x[7] for x, z in zip(h, h[1:]))
    assert all(len(x) == len(cols) and all(map(math.isfinite, x)) for x in h)
    reads = row["reads"]
    if row["arm"] == "prior":
        assert not reads
    else:
        for z, t in zip(h, reads, strict=True):
            assert z[0] == t[0] and len(t) == len(ch) and all(map(math.isfinite, t))
            assert (
                z[8] == t[16]
                and z[9] == max(t[14], t[17], t[19])
                and z[10] == max(t[15], t[18], t[20])
            )
            assert abs(t[5]) <= 1.55 * max(0, min(t[7], 1)) + 2e-6
            assert abs(math.tanh(t[10]) - t[6]) <= 1.1e-6
            if row["arm"] == "silent":
                assert not any(t[1:6])
    for n, (end, x) in enumerate(zip([6400, 30000], row["clips"], strict=True)):
        assert x["until"] == end and x["through"] == x["over"] == 0
        assert bool(x["visits"]) == bool(x["firstBump"]) == bool(x["touchMS"])
        assert bool(x["shift"] > 2) == bool(x["firstShift"])
        assert (x["swallowed"] > 0) == (x["sip"] != None)
        if x["firstBump"]:
            assert x["touchMS"] > 0 and x["firstBump"] <= end
        if x["firstShift"]:
            assert x["firstShift"] < (x["firstBump"] or end + 1)
        if x["sip"]:
            assert 0 < x["lip"] <= x["sip"] <= end
        if x["cleared"]:
            assert 0 < x["crossed"] <= x["cleared"] <= end
        if row["form"] == "empty":
            assert not x["firstBump"]
        for t in h:
            if t[0] > end:
                break
            if t[11]:
                assert x["firstBump"] and t[0] >= x["firstBump"]
            if t[7] > 0:
                assert x["sip"] and t[0] >= x["sip"]
            if t[1] < -5.8 and t[0] < (x["firstBump"] or end + 1):
                assert row["side"] * t[2] <= x["shift"] + 1e-5
            if t[0] == end:
                assert abs(t[7] - x["swallowed"]) < 1e-5
    for k in ("touchMS", "swallowed", "wingRoof", "wingWall", "rimMS", "visits"):
        assert row["clips"][0][k] <= row["clips"][1][k]


def dataset(tag):
    f = "steering-" + tag + ".json"
    data = read(out / f)
    held = tag == "held"
    pairs = [(k, s) for k in (new if held else old) for s in (1, -1)]
    treatments = list(labels)[:8] if held else ["intact", "occluded", "silent", "prior"]
    assert (
        data["held"] == held and data["label"] == prefix and data["source"] == digest()
    )
    assert data["settings"] == dict(x=-12, y=0, energy=0.32, water=0.94)
    assert data["model"] == read(base / "wake/registration.json")["tag"]
    assert data["reference"] == read(out / "visual-steer.json")["reference"]
    assert (
        data["columns"]
        == "ms x y z speed foot lip foodNL front wallLeft wallRight hit heading leftOdor rightOdor strike".split()
    )
    assert (
        data["channels"]
        == "ms low high transient combined visualTurn steer load brake olf lateral steerGain wind selfTurn motion0 motion1 motion2 motion3 motion4 motion5 motion6".split()
    )
    expected = [
        dict(seed=k, side=s, form=form, arm=arm)
        for k, s in pairs
        for form in ["high", "wide", "empty"]
        for arm in (["absent", "maskedAbsent"] if form == "empty" else treatments)
    ]
    assert data["cases"] == expected
    assert len(data["rows"]) == (108 if held else 60)
    # Avoid keeping a second full population resident during the larger run.
    prev = {}
    if not held:
        for r in read(out / "room-floor.json")["rows"]:
            if r["arm"] == "intact":
                prev[r["seed"], r["side"], r["form"]] = r
    records = {}
    for cfg, row in zip(expected, data["rows"], strict=True):
        assert cfg == {k: row[k] for k in cfg}
        verify(row, data["columns"], data["channels"])
        k, s, y, z = cfg.values()
        if not held and z == "prior":
            for item in ("points", "final", "clips"):
                assert prev[k, s, y][item] == row[item]
        if z == "maskedAbsent":
            for item in ("reads", "points", "final", "clips"):
                assert records[k, s, y, "absent"][item] == row[item]
        records[k, s, y, z] = row
    return f, records, pairs, treatments


def comparisons(a, b, i):
    x, y = a["clips"][i], b["clips"][i]
    t, dist = divergence(a, b, i)
    return dict(
        seed=a["seed"],
        side=a["side"],
        first=t,
        difference=dist,
        advantage=bool(t and clean(x) and y["touchMS"]),
        reverse=bool(t and clean(y) and x["touchMS"]),
    )


def summarize(file, records, pairs, treatments, title, display=labels):
    values = list(records.values())
    rows = [
        f"## [{title}]({file})",
        "",
        f"三个初态分别为 {'、'.join(str(n) for n,s in pairs if s==1)}，各有两个侧别。共 {len(values)} 场，累计 CPU {sum(r['cpu']for r in values):.2f} 秒，记录中最高内存 {max(r['peakKiB']for r in values)/1024:.1f} MiB。每对无内墙场景中开关遮挡得到完全相同的逐点读数。",
        "",
        "| 时间 s | 内墙 | 处理 | 身体碰墙 | 接触 s | 外壁 s | 翅干涉 s | 提前侧移 | 起飞 | 清出 | 实吞 | 无碰绕行后实吞 |",
        "|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    results = {}
    verdict = []
    for i, end in enumerate((6.4, 30)):
        session = {}
        for form, word in [*forms.items(), ("empty", "无墙")]:
            cond = {}
            ctrl = {}
            for arm in treatments if form != "empty" else ("absent", "maskedAbsent"):
                branch = [records[k, s, form, arm] for k, s in pairs]
                z = cond[arm] = aggregate([q["clips"][i] for q in branch])
                rows.append(
                    f"| {end} | {word} | {display[arm]} | {z['hit']} | {z['contact']/1000:.2f} | {z['rim']/1000:.2f} | {z['wing']:.2f} | {z['shift']} | {z['fly']} | {z['clear']} | {z['sip']} | {z['clean']} |"
                )
                if form != "empty" and arm != "intact":
                    diffs = [
                        comparisons(records[k, s, form, "intact"], q, i)
                        for (k, s), q in zip(pairs, branch, strict=True)
                    ]
                    ctrl[arm] = dict(
                        advantage=sum(d["advantage"] for d in diffs),
                        reverse=sum(d["reverse"] for d in diffs),
                        pairs=diffs,
                    )
            if form == "empty":
                assert cond["absent"] == cond["maskedAbsent"]
                session[form] = cond
                continue
            a = cond["intact"]
            av = ctrl["occluded"]
            off = ctrl["silent"]
            checks = dict(
                clean=a["clean"] >= 3,
                early=a["shift"] >= 3,
                contact=a["contact"] < cond["occluded"]["contact"],
                paired=av["advantage"] > 0,
                signal=off["advantage"] > 0,
            )
            session[form] = dict(
                arms=cond, controls=ctrl, tests=checks, reached=all(checks.values())
            )
            short = [
                label
                for k, label in dict(
                    clean="无碰绕行实吞",
                    early="提前侧移",
                    contact="接触时间",
                    paired="遮挡配对",
                    signal="撤下电流配对",
                ).items()
                if not checks[k]
            ]
            verdict += [
                "",
                f"{end} 秒{word}。与遮挡配对有利 {av['advantage']}/6、反向 {av['reverse']}/6。与仅撤掉电流配对有利 {off['advantage']}/6、反向 {off['reverse']}/6。"
                + ("未达到的项目包括" + "、".join(short) + "。" if short else "这组达到登记条件。"),
            ]
        results[str(end)] = session
    return rows + verdict, results


def main():
    labels2 = [("initial", "开发初态")]
    if "--held" in sys.argv:
        labels2.append(("held", "未参与开发的初态"))
    summary = {}
    lines = [
        "# 接入视觉投射后的绕行与摄食",
        "",
        "[登记条件](../../steering/PROTOCOL.md) · [单独给定视野](visual-steer.md) · [相同身体的原计算](room-screens.md) · [配对情况](steering-scores.json)",
        "",
        "每行分母为六个场景。三个起点分别镜像，两个时长使用同一次连续运动。运动由持续光学、气味和接触刺激驱动。新增的投射只在原有转向汇合处代替原公式。原公式仍保留在独立对照中。",
        "",
        "身体接触以积分步统计。任一时刻碰过内墙都不能计入无碰绕行。还要求从侧边清出远端 1.5 mm 后有实际摄入。提前侧移需要在墙前缘 0.8 mm 以外、首次接触前向食源一侧偏移超过 2 mm。翅干涉是另一项，可能包含外壁。有利配对指完整组满足无碰绕行并吞咽，对照有真实接触，且在任一组接触前已相距超过 0.25 mm。反向条件也计算。",
    ]
    for tag, title in labels2:
        text, values = summarize(*dataset(tag), title)
        lines += ["", *text]
        summary[tag] = values
        for seconds, s in values.items():
            print(
                tag,
                seconds,
                [
                    (k, v["arms"]["intact"]["clean"], v["reached"])
                    for k, v in s.items()
                    if k != "empty"
                ],
            )
    lines += [
        "",
        "开发组原公式的 12 场运动已与独立的固定墙实验逐点比较。未发现位置、感觉、碰撞、摄入和末态的差异。运动身体没有滚转自由度。不能把这里的结果与关节身体上的移动墙相加。",
    ]
    save(out / "steering-scores.json", json.dumps(summary, indent=2) + "\n")
    save(out / "steering.md", "\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
