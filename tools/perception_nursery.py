"""One laid egg, alternative futures. Independent checks on stage ages and adult measurements."""
from pathlib import Path
from statistics import median
import hashlib, sys, json, math, collections

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/perception"


def row(*a):
    return "| " + " | ".join(map(str, a)) + " |"


def run():
    meta = json.loads((root / "perception/egg.json").read_text())
    (initial,) = meta["brood"]
    assert initial["fertilized"]
    source = json.loads((folder / "offspring.json").read_text())
    assert len(source) == 25
    seeds = [meta["seed"]] + [
        int.from_bytes(
            hashlib.sha256(("cyber-egg-rearing-v1/" + str(j)).encode()).digest()[:4],
            "big",
        )
        for j in range(1, 25)
    ]
    assert len(set(seeds)) == 25 and [r["seed"] for r in source] == seeds
    dt = initial["elapsed"]
    assert dt == 0.01
    table = []
    times = []
    for j, r in enumerate(source):
        a = r["initial"]
        assert all(a[k] == v for k, v in initial.items() if k != "fertilized")
        assert a["history"] == [] and a["stage"] == 0 and a["age"] == dt
        assert r["from"] == meta["initialMs"]
        history = r["history"]
        assert history[0]["age"] == a["span"]
        assert [z["stage"] for z in history] == {
            5: [1, 2, 3, 4, 5],
            7: [7],
            8: [1, 2, 3, 4, 8],
        }[r["stage"]]
        ages = [z["age"] for z in history]
        assert all(x < y for x, y in zip([0] + ages, ages))
        delta = r["until"] - r["from"]
        assert delta == math.ceil(1000 * (ages[-1] - dt))
        if r["stage"] != 7:
            assert 96 * 3600 <= ages[-1] - ages[-2] <= 108 * 3600
        prefix = [
            "基线" if j == 0 else j,
            r["seed"],
            {7: "未孵化", 8: "未羽化", 5: "羽化"}[r["stage"]],
            f"{delta/36e5:.3f}",
        ]
        if r["stage"] != 5:
            assert "child" not in r
            table.append(row(*prefix, *["—"] * 7))
            continue
        b = r["child"]
        assert abs(b["clock"] - r["until"] / 1000 % 86400) < 1e-6
        assert math.isclose(b["elapsed"], 30) and b["sex"] in ["F", "M"]
        assert b["error"] < 1e-5
        prev = [a["x"], a["y"], 0]
        lower = 0
        assert len(b["samples"]) == 6
        for k, q in enumerate(b["samples"]):
            assert q[0] == 5000 * (k + 1)
            lower += math.dist(prev, q[1:4])
            prev = q[1:4]
            assert all(math.isfinite(u) for u in q)
            for index, event in [(6, "firstMeal"), (7, "firstWater")]:
                assert (q[index] > 0) == (b[event] != None and b[event] <= q[0])
        assert lower <= b["distance"] + 1e-5
        assert q[6:] == [b["food"], b["water"], b["flights"], b["alive"]]
        if j:
            times.append(delta / 36e5)
        table.append(
            row(
                *prefix,
                b["sex"],
                f"{b['distance']:.2f}",
                f"{b['firstMeal']/1000:.2f}" if b["firstMeal"] else "—",
                f"{b['food']:.2f}",
                f"{b['water']:.2f}",
                b["flights"],
                "存活" if b["alive"] else "死亡",
            )
        )
    trials = source[1:]
    children = [v["child"] for v in trials if "child" in v]
    stages = collections.Counter(r["stage"] for r in trials)
    assert len(children) == stages[5] and sum(stages.values()) == 24
    n = len(children)
    assert n
    f = sum(r["sex"] == "F" for r in children)
    alive = sum(r["alive"] for r in children)
    food = sum(r["food"] > 0 for r in children)
    water = sum(r["water"] > 0 for r in children)
    flights = sum(r["flights"] > 0 for r in children)
    b = source[0]["child"]
    assert b["sex"] == "M" and not b["food"] and not b["water"]
    lines = [
        "# 同一枚卵的分养复测",
        "",
        "[试验方案](../../../perception/PLAN.md) · [果园产下的卵](../../../perception/egg.json) · [原始发育、路径与摄入](offspring.json) · [发育与寿命模型](../../../unified/time.mjs)",
        "",
        f"这枚受精卵在复眼果园的第 {meta['initialMs']/1000:,.2f} 秒产下，母体编号 {initial['mother']}。分养从同一时刻、同一位置开始，保留已经抽取的 {a['span']/3600:.3f} 小时卵期和 0.01 秒卵龄。只有此后的发育和身体初态使用不同的随机种子。没有增加亲代产卵数，也没有模拟世代更替。",
        "",
        f"采用原分养种子时，经过 {(source[0]['until']-source[0]['from'])/36e5:.3f} 小时羽化为雄蝇。前 30 秒累计移动 {b['distance']:.2f} mm，未摄入食物或纯水。这次重复未纳入以下 24 次统计。",
        "",
        f"24 个新种子里，{stages[7]} 次未孵化，{stages[8]} 次已孵化但没有羽化，{n} 次羽化（雌 {f}，雄 {n-f}）。成功羽化的时间范围 {min(times):.2f}–{max(times):.2f} 小时，中位数 {median(times):.2f} 小时。前 30 秒内存活 {alive}/{n}，摄糖 {food}/{n}，饮用独立水源 {water}/{n}，确认离地 {flights}/{n}。观察窗短，不能按没有进食判断后代无法自行生存。",
        "",
        "未成熟期使用[已发表的发育范围和群体比例](https://doi.org/10.1534/genetics.119.300160)及[孵化时间研究](https://doi.org/10.1186/1471-213X-14-19)约束的分布。未孵化和未羽化为模型按参考概率抽取的结局。未羽化事件集中在发育期末记账，没有定位个体死亡阶段或原因。每只羽化后才由与观察室相同的成虫感觉和身体模型逐步运动。单体无同伴刺激，不开同伴相遇的全图脉冲。这里不能验证社会行为。",
        "",
        "用时从分养开始至羽化或发育终点。首次摄入从羽化计时，横线表示未发生或不适用。位移列为逐步累加的路径长度。",
        "",
        "| 分支 | 种子 | 发育结果 | 用时 h | 性别 | 路径 mm | 首次摄糖 s | 糖液 nL | 水 nL | 离地 | 30 秒末 |",
        "|---|---:|---|---:|---|---:|---:|---:|---:|---:|---|",
        *table,
        "",
        "运行 `node perception/offspring.mjs --check --all` 可逐步复算每个分支。用 `python3 tools/perception_nursery.py --check` 核对时钟、输入、五秒记录、摄入、路径长度下界和此表。",
    ]
    assert len(set(line.count("|") for line in lines if line.startswith("|"))) == 1
    p = folder / "NURSERY.md"
    text = "\n".join(lines) + "\n"
    print(lines[8])
    if "--check" in sys.argv:
        assert p.read_text() == text
    else:
        p.write_text(text)


if __name__ == "__main__":
    run()
