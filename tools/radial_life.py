"""Check the optic orchard against its matched minute, physical ledgers
and the independent egg transfer. Limits inferred from sampling stay explicit."""
from pathlib import Path
import json, math, os, sys, subprocess

root = Path(__file__).resolve().parents[1]
repo = root / "results/unified"
folder = repo / "radial"


def read(p):
    return json.loads(p.read_text())


def row(*args):
    return "| " + " | ".join(map(str, args)) + " |\n"


def main():
    pilot = "--snapshot" in sys.argv
    source = Path(os.environ["CYBER_LIFE_PROGRESS"]) if pilot else folder / "life.json"
    record = read(source)
    baseline = next(
        q
        for q in read(folder / "active.json")
        if q["id"] == "orchard" and q["seed"] == 4119
    )
    h = record["history"]
    first = h[0]
    last = h[-1]
    assert record["seed"] == 4119 and first["ms"] == 0
    if not pilot:
        assert record["complete"] and last["ms"] == 4500000 and len(h) == 469

    def check_time(k):
        return k * 250 if k <= 18 else (k - 18) * 10000

    for i, q in enumerate(h):
        assert len(q["flies"]) == 2 and q["ms"] == check_time(i)
        assert q["error"] < 1e-5 and record["surfaceError"] < 1e-6
        assert q["got"] == sum(q[k] for k in ["stored", "free", "lost", "used"]) <= 4000
        assert 0 <= q["stored"] <= 1000 and 0 <= q["fluid"] <= 1 + 1e-7
        a, b = q["flies"]
        assert abs(a["sent"] - b["deposited"]) < 2e-8
        assert abs(a["sent"] + a["seven"] - 454) < 3e-8
        assert abs(b["seven"] + b["lost"] - b["deposited"] - 21.7) < 3e-8
        if i:
            assert all(
                q[t] >= h[i - 1][t]
                for t in [
                    "song",
                    "spouse",
                    "got",
                    "lost",
                    "used",
                    "laid",
                    "tc",
                    "hits",
                    "fluid",
                ]
            )
            assert all(q["spikes"][t] >= h[i - 1]["spikes"][t] for t in q["spikes"])
        if q["ms"] in (4500, 60000):
            z = next(d for d in baseline["history"] if d["ms"] == q["ms"])
            assert (
                z["tally"]["song"],
                z["tally"]["engaged"],
                z["spikes"],
                z["p1"],
            ) == (q["song"], q["spouse"], q["spikes"]["pC1cluster"], q["p1"])
            for m, n in zip(q["flies"], z["flies"], strict=True):
                assert all(
                    m[t] == n[t]
                    for t in ("x", "y", "z", "water", "energy", "alive", "landings")
                )
                assert (m["foodNL"], m["waterNL"], m["airborne"]) == (
                    n["fruit"],
                    n["drink"],
                    n["flights"],
                )
    assert last["laid"] == len(record["eggs"])
    transfer = read(root / "perception/egg.json")
    egg = record["eggs"][0]
    assert egg["egg"]["stage"] == 0 and egg["egg"]["age"] == egg["egg"]["elapsed"]
    assert round(egg["at"] * 1000) == transfer["initialMs"]
    assert all(
        egg["egg"][k] == transfer["brood"][0][k]
        for k in ("x", "y", "elapsed", "span", "mother")
    )
    assert transfer["brood"][0]["fertilized"]

    def window(f):
        return next(
            ((a["ms"] * 0.001, b["ms"] * 0.001) for a, b in zip(h, h[1:]) if f(b)), None
        )

    def span(q):
        return "未见" if not q else f"({q[0]:.2f}, {q[1]:.2f}]"

    def start(key):
        return window(lambda x: x[key] > 0)

    assert start("used") and last["used"] >= 1
    params = json.loads(
        subprocess.check_output(
            [
                "node",
                "--input-type=module",
                "-e",
                "import {parameters} from './reproduction/organs.mjs';console.log(JSON.stringify(parameters))",
            ],
            cwd=root,
        )
    )
    threshold = 0.12 * 86400 / params["mated"] * params["uterusFraction"]
    elapsed = 0.0
    ticks = 0
    while elapsed < threshold:
        elapsed += 0.01
        ticks += 1
    offset = (ticks - 1) / 100
    inferred = tuple(x - offset for x in start("used"))
    events = []
    for event in record["events"]:
        events.append(
            row("接合" if event["locked"] else "分离", f'{event["at"]:.2f}', "实际身体步")
        )
    for label, k in [("第一次接收精子", "got"), ("第一次入储", "stored")]:
        events.append(row(label, span(start(k)), "相邻采样"))
    events.append(row("第一次排卵", span(inferred), "按通过时间反推"))
    events.append(row("第一次受精", span(start("used")), "相邻采样"))
    for x in record["eggs"]:
        events.append(
            row(
                "产出受精卵" if x["egg"]["stage"] == 0 else "产出未受精卵",
                f'{x["at"]:.2f}',
                "实际身体步",
            )
        )
    for i, sex in enumerate(["雄", "雌"]):
        for k, label in [
            ("airborne", "首次离地"),
            ("landings", "首次落地"),
            ("foodNL", "首次吞下食物"),
            ("waterNL", "首次吞水"),
        ]:
            events.append(
                row(
                    sex + "蝇" + label,
                    span(window(lambda q: q["flies"][i][k] > 0)),
                    "相邻采样",
                )
            )
    print("age offset", offset, "\n" + "".join(events), flush=True)
    if pilot:
        return
    final = last["flies"]
    sign = last["spikes"]
    s = f"""
# 复眼果园中一对成虫的 75 分钟

[全部采样和子代记录](life.json) · [复眼版观察室](https://megagimen.github.io/Cyber-Fruitfly/optic.html?scene=orchard) · [程序](../../../unified/contact_life.mjs) · [同版一分钟试验](LIVING.md)

复眼版种子 4119，成虫每 10 ms 重新感受环境并更新身体。共 450,000 步，中途没有更换场景、指定动作或补给。75 分钟是外部观察时限。4.5 秒和 60 秒的两只成虫体征、位置和互动读数分别与独立实验一致。相同初态的复算只核对一致性，不增加独立样本量。

## 先接合，后受精，最后才产出

| 事件 | 仿真秒 | 时间依据 |
|---|---:|---|
{''.join(events)}
接合和产出按事件本身计时。左开右闭区间由相邻两个采样点确定。排卵时刻没有单独存入原记录。按[生殖器官模型](../../../reproduction/organs.mjs)，从排卵当步到卵经过储精器开口相隔 {offset:.2f} 秒。用首次消耗精子的窗口倒推首次排卵区间。这个延迟是本模型采用的通过时间假设，不是活体逐秒实测。

累计接合 {last["spouse"]/100:.2f} 秒。雄蝇转出 {last["got"]} 个精子，截止时游离 {last["free"]} 个、储存 {last["stored"]} 个、丢失 {last["lost"]} 个、受精消耗 {last["used"]} 个。每次采样都重新核对总数。雄蝇体表共转出 7-T {final[0]['sent']:.4f} ng，雌蝇保留和损失分账。体表最大守恒差为 {record['surfaceError']:.3g}，身体其它收支的最大误差为 {max(q["error"]for q in h):.3g}。

## 观察结束时的亲代

| 个体 | 存活 | 储能起点与终点 | 体水起点与终点 | 进食 nL | 独立水 nL | 离地 | 着陆 |
|---|---|---:|---:|---:|---:|---:|---:|
"""
    for tag, a, b in zip(["雄", "雌"], first["flies"], final, strict=True):
        s += row(
            tag,
            "是" if b["alive"] else b["cause"],
            f'{a["energy"]:.4f} → {b["energy"]:.4f}',
            f'{a["water"]:.4f} → {b["water"]:.4f}',
            f'{b["foodNL"]:.4f}',
            f'{b["waterNL"]:.4f}',
            b["airborne"],
            b["landings"],
        )
    s += f"""
雄蝇 VA1v_adPN 合计发放 {sign['VA1v_adPN']:,} 次，148 颗 pC1_ 合计 {sign['pC1cluster']:,} 次。用肌肉活动统计到 {last['song']/100:.2f} 秒鸣唱。局部 P1 仍由简化的动态整合计算。不能把这次接合当作全图 pC1 发放证据。该版本的果蝇还未加入翅前缘传入、缺水时 IR8a 反转与 PhG3、PhG4 咽部水味。三项新输入另做[同初态复验](../perception/)。

## 分养

同一枚卵的原位置和已抽取的卵期保留。按独立随机序列继续推进剩余发育时间，亲代不参与分养。与过去的分养使用相同起始种子 340171，所见发育时长和存活不提供第二组独立证据。没有求解幼虫行为。

"""
    for i, v in enumerate(record["eggs"]):
        q = v["egg"]
        assert q["stage"] in (0, 6)
        s += f"第 {i+1} 枚的坐标为 ({q['x']:.3f}, {q['y']:.3f}) mm。"
        transitions = v["transitions"]
        assert all(t["age"] > 0 for t in transitions)
        if v["stage"] == 5:
            a = v["child"]
            assert [k["stage"] for k in transitions] == [1, 2, 3, 4, 5]
            assert abs(transitions[0]["age"] - q["span"]) < 1e-6
            assert (
                abs(v["birthTime"] - v["at"] + q["age"] - transitions[-1]["age"])
                < 0.00101
            )
            assert a["error"] < 1e-5 and abs(a["elapsed"] - 30) < 1e-6
            s += f"卵龄 {transitions[0]['age']/3600:.3f} 小时孵化，{transitions[-1]['age']/3600:.3f} 小时羽化为{'雄'if a['sex']=='M'else'雌'}蝇。羽化后 30 秒的水平净位移为 {a['distance']:.3f} mm，食物 {a['food']:.4f} nL，独立水 {a['water']:.4f} nL，离地 {a['air']} 次。"
        else:
            s += f"没有羽化。记录的末阶段为 {v['stage']}。"
        s += "\n\n"
    s += "运行 `node unified/contact_life.mjs --active --check` 可核对前 4.5 秒和完整分养。后续的亲代轨迹由 `python3 tools/radial_life.py --check` 核对物质收支和独立采样点。重算全部 75 分钟须去掉第一条命令的 `--check`，会覆盖原记录。"
    p = folder / "LIFE.md"
    body = s.strip() + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == body
    else:
        p.write_text(body)


if __name__ == "__main__":
    main()
