"""Audit freely moving oviposition trials separately from coupled life histories."""
from pathlib import Path
from collections import Counter, defaultdict
from math import hypot, isfinite
import json, sys

R = Path(__file__).resolve().parents[1]
P = R / "results/reproduction"
load = lambda k: json.loads((P / (k + ".json")).read_text())
arms = {
    "intact": "完整",
    "same": "两侧均无糖",
    "virgin": "未交配",
    "mechanical": "两侧软硬不同",
    "CMU": "关闭 CMU",
    "oviDN": "关闭 oviDN",
    "premotorBridge": "关闭中继到 CMU",
    "comparison": "去掉相对比较",
    "ATB": "关闭后端刚毛",
    "restore": "恢复",
    "noGround": "无软面",
    "ascending": "关闭上行",
    "ANXXX254": "关闭两个 ANXXX254",
}


def time(x):
    return "—" if x is None else f"{x:.2f}"


def report(key):
    name = {
        "sites": "最初 46 场",
        "sites-repeat": "加入末端反馈后的同初态复测",
        "sites-held": "独立初态与换位",
    }[key]
    d = load(key)
    base = load("sites")
    count = {"sites": 46, "sites-repeat": 50, "sites-held": 40}[key]
    n = 60 if key == "sites-held" else 30
    newer = key != "sites"
    assert d["revision"] == base["revision"]
    if key == "sites-repeat":
        assert d["trials"][:46] == base["trials"]
    if key == "sites-held":
        assert d["version"] == load("sites-repeat")["version"]
    assert len(d["rows"]) == len(d["trials"]) == count
    columns = d["columns"]
    allq = {}
    summary = defaultdict(Counter)
    fat = []
    detail = []
    total = 0
    peak = 0
    for j, (q, v) in enumerate(zip(d["trials"], d["rows"], strict=True)):
        arm = q["arm"]
        seed = q["seed"]
        side = q["side"]
        cfg = q["cfg"]
        s = cfg["substrates"]
        assert (seed, side, arm) not in allq and side in [-1, 1]
        allq[seed, side, arm] = v
        assert seed == cfg["seed"] and q["mated"] == (arm != "virgin")
        assert cfg["female"]["ripe"] == 1 and not cfg["food"]
        assert len(s) == (0 if arm == "noGround" else 2)
        if s:
            assert (
                s[0]["x"] * side > 0
                and s[1]["x"] * side < 0
                and s[0]["sucrose"] == 0
                and s[1]["sucrose"] == (0 if arm in ("mechanical", "same") else 500)
            )
        assert v["used"] == int(q["mated"]) and v["ovulated"] == 1
        if newer:
            assert d["duration"] == n
            rows = v["subs"]
            rec = v["history"]
            timing = v["timing"]
            start = [(u["first"], u["firstTouch"]) for u in rows]
            visits = [u["visits"] / 100 for u in rows]
            contacts = [u["contact"] / 100 for u in rows]
            eps = v["episodes"]
            assert (
                sum(x["release"] is not None and x["egg"] is None for x in eps)
                == v["retreats"]
            )
            assert sum(x.get("shift", 0) >= 1 for x in eps) == v["moved"]
            assert sum(x["egg"] is not None for x in eps) == int(bool(v["egg"]))
            for prev, after in zip(eps, eps[1:]):
                assert prev["start"] < prev["release"] < after["start"]
                assert (
                    abs(
                        after["shift"]
                        - hypot(*[a - b for a, b in zip(prev["point"], after["point"])])
                    )
                    < 0.00003
                )
        else:
            assert cfg == v["cfg"] and n == v["seconds"] and v["mated"] == q["mated"]
            rows = v["rows"]
            rec = v["record"]
            timing = v
            start = [(u["entry"], None) for u in rows]
            visits = [u["visited"] for u in rows]
            contacts = [u["contact"] for u in rows]
        total += timing["seconds"] if newer else timing["secondsReal"]
        peak = max(peak, timing["peakKiB"])
        assert sum(visits) <= n + 1e-5 and sum(contacts) <= n + 1e-5
        assert min(visits + contacts + [0]) >= 0
        assert all(len(r) == len(columns) and all(map(isfinite, r)) for r in rec)
        assert rec[-1][0] == n and all(
            0 < y[0] - x[0] <= 0.100001 for x, y in zip(rec, rec[1:])
        )
        assert set(range(10, n * 100 + 1, 10)) <= {round(r[0] * 100) for r in rec}
        food = [z for z in rec if z[-1] != -1]
        egg = v["egg"]
        f = v["first"]
        laid = f.get("laid")
        assert bool(egg) == bool(food) == (laid is not None) == (not v["retained"])
        assert (sum(contacts) > 0) == ("touch" in f)
        if egg:
            site = egg["site"]
            u = s[site]
            assert (
                egg["passed"]
                and egg["spermUsed"] == v["used"]
                and egg["fertilized"] == q["mated"]
            )
            assert f["touch"] <= laid <= n and contacts[site] > 0
            assert hypot(egg["x"] - u["x"], egg["y"] - u["y"]) <= u["r"]
            assert abs(laid - (egg["depositedAt"] - v["initial"] + 0.01)) < 1e-6
            assert food[0][0] == laid and all(z[-1] == site for z in food)
            first = dict(zip(columns, food[0]))
            assert (
                first["tipZ"] <= 0
                and first["indent"] > 0
                and hypot(first["tipX"] - egg["x"], first["tipY"] - egg["y"]) < 1e-5
            )
            if arm in ["CMU", "noGround", "oviDN"]:
                fat.append((j, arm))
        if arm == "restore":
            without = lambda row: {
                k: x
                for k, x in row.items()
                if k not in ["timing", "secondsReal", "peakKiB"]
            }
            assert without(v) == without(allq[seed, side, "intact"])
        k = summary[arm]
        both = bool(s) and all(u[0] is not None and u[0] <= (laid or n) for u in start)
        k["n"] += 1
        k["visited"] += both
        k["contact"] += "touch" in f
        k["laid"] += bool(egg)
        if newer:
            k["released"] += v["retreats"] > 0
            k["moved"] += v["moved"] > 0
        if egg:
            k[str(site)] += 1
            k["fertile"] += egg["fertilized"]
            if both:
                k["both" + str(site)] += 1
        pair = lambda vs: " / ".join(time(x) for x in vs) or "—"
        label = (
            ("面 " + str(site) + (" · 已受精" if egg["fertilized"] else " · 未受精"))
            if egg
            else "留在体内"
        )
        extra = f" {v['retreats']} / {v['moved']} |" if newer else ""
        detail.append(
            f"| {j+1} | {seed} | {'右' if side==1 else '左'} | {arms[arm]} | {pair(visits)} | {pair(contacts)} | {time(f.get('touch'))} |{extra} {time(laid)} | {label} |"
        )
    seeds = (
        [20387, 49957, 67427, 92317]
        if key == "sites-held"
        else [53417, 66427, 73781, 93469]
    )
    assert {s for s, k, a in allq} == set(seeds)
    assert all(
        (seed, side, arm) in allq
        for seed in seeds
        for side in (-1, 1)
        for arm in ("intact", "same", "virgin")
    )
    intro = (
        "[独立验证方案](../../reproduction/burrow/PROTOCOL.md)"
        if newer
        else "[实验约定](../../reproduction/PROTOCOL.md)"
    )
    intact = summary["intact"]
    g = summary["virgin"]
    cm = summary["CMU"]
    out = [
        f"# {name} · 自由雌蝇选址",
        "",
        f"{intro} · [逐场数据]({key}.json) · [身体和回路](../../essay.md#935-体内卵储精和实际落卵)",
        "",
        f"每场 {n} 秒。完整输入组 {intact['laid']}/{intact['n']} 场实际落卵，{intact['n']-intact['laid']} 场仍保留在体内。未交配组 {g['laid']}/{g['n']} 场落下未受精卵。CMU 关闭组的实际落卵数为 {cm['laid']}/{cm['n']}。",
        "",
        "雌蝇已有成熟卵。释放前在恒定营养下推进器官至子宫满载，有储精组预先给入 4,000 个模型精子和一份精液信号。每个受精卵消耗一个模型精子。此试验只检验排卵之后的选择、接触和落卵，单独不能证明从求偶到产卵的全链条。",
        "",
        "完整组面 0 为无糖软面，面 1 为 500 mM 蔗糖软面。软硬对照的面 1 为硬面。两面均无糖组中，位置编号只供统计。侧别为面 0 在起点的左或右。抽样前后位置逐步积分，前足感受材料，访问按身体中心在地面上方不足 0.1 mm 且投影进入圆盘统计，后端探触按产卵器的实际位置另计。",
        "",
        "两面访问只计算落卵前的访问，未落卵则计算全窗。最后一列仅给出两面都访问过的试验内的落卵分布。首次接触、移动距离或子宫收缩均不能单独判定成功。",
        "",
    ]
    if newer:
        out += [
            "解除为落卵前后端自平面下收回至上方 0.28 mm，换位为下一次压入位置改变至少 1 mm。汇总按出现过该现象的场次统计，逐场表按实际次数。平台外坚硬地板也可以产生压力，但没有软面接触量。",
            "",
        ]
    out += [
        "| 条件 | 场数 | 两面访问 | 触及底物 | "
        + ("解除 | 换位 | " if newer else "")
        + "留卵 | 面 0 / 面 1 | 两面访问后落在 0 / 1 |",
        "|---|---:|---:|---:|" + ("---:|---:|" if newer else "") + "---:|---:|---:|",
    ]
    for a, k in summary.items():
        add = f" {k['released']} | {k['moved']} |" if newer else ""
        out.append(
            f"| {arms[a]} | {k['n']} | {k['visited']} | {k['contact']} |{add} {k['n']-k['laid']} | {k['0']} / {k['1']} | {k['both0']} / {k['both1']} |"
        )
    out += [
        "",
        f"累计有效计算耗时 {total:.1f} 秒。单进程驻留高水位 {peak/1024:.1f} MiB。以下时长和时刻单位均为秒。访问和接触时长包括落卵后的观察。两个位置、相同种子的断路和恢复都是配对比较，不能把所有场次当成独立样本。",
        "",
        "## 每场记录",
        "",
        "| 序号 | 种子 | 面 0 | 条件 | 访问 0 / 1 | 探触 0 / 1 | 首触 | "
        + ("解除 / 换位 | " if newer else "")
        + "落卵 | 去向 |",
        "|---:|---:|---|---|---:|---:|---:|" + ("---:|" if newer else "") + "---:|---|",
        *detail,
    ]
    if fat:
        out += ["", "出现违反约束的排出记录 " + str(fat)]
    file = P / (key + ".md")
    value = "\n".join(out) + "\n"
    if "--check" in sys.argv:
        assert file.read_text() == value
    else:
        file.write_text(value)
    print(key, "counts", dict(intact), dict(g), "unexpected", fat)
    assert not fat


if __name__ == "__main__":
    report("sites")
    for name in ["sites-repeat", "sites-held"]:
        if "--" + name.split("-")[-1] in sys.argv or (P / (name + ".md")).exists():
            report(name)
