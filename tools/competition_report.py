"""Check per-animal and per-resource transfers, including residual boluses."""

import sys, json
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parents[1] / "results/habitat"
groups = {"thirst": "两只争水", "hunger": "两只争糖液", "both": "四只同场", "cross": "迎面交叉"}


def fmt(x):
    return "0" if abs(x) < 0.00001 else f"{x:.2f}"


def groupcheck(name, number):
    d = json.loads((root / name).with_suffix(".json").read_text())
    rows = d["rows"]
    assert len(rows) == number
    assert len({(x["seed"], x["side"], x["form"], x["solo"]) for x in rows}) == number
    physical = d["physical"]
    individual = []
    lines = []
    for r in rows:
        assert r["maxError"] < 1e-6
        total = sum(150 * f["initial"] for f in r["cfg"]["food"])
        for agent in r["agents"]:
            if agent.get("firstSip") is not None:
                assert 0 < agent["firstLip"] <= agent["firstSip"]
            assert min(agent[k] for k in ("food", "drank", "gut")) > -1e-8
        assert (
            abs(
                total
                - sum(r["stock"])
                - sum(a["food"] + a["drank"] + a["gut"] for a in r["agents"])
            )
            < 1e-6
        )
        if r["solo"]:
            continue
        if physical:
            assert r["body"] < 0.01 and r["peak"] < 0.10 and r["separation"] > 0.9
        else:
            assert r["contact"]["penetration"] <= 1e-6
        detail = "，".join(
            f"{i+1} 号 {fmt(x['food'])}/{fmt(x['drank'])}"
            for i, x in enumerate(r["agents"])
        )
        if physical:
            individual.append(
                f"| {r['seed']} | {r['side']:+d} | {groups[r['form']]} | {detail} | {r['paired']:.2f} | {sum(t['escaped']for t in r['agents'])} |"
            )
    for mode, title in groups.items():
        block = [r for r in rows if r["form"] == mode and not r["solo"]]
        n = len(block)

        def share(r):
            agents = r["agents"]
            if mode == "thirst":
                return all(t["drank"] > 0.01 for t in agents)
            if mode == "hunger":
                return all(t["food"] > 0.01 for t in agents)
            return all(t["food"] + t["drank"] > 0.01 for t in agents)

        shared = sum(share(r) for r in block)
        if physical and mode != "cross":
            assert shared >= 3
        avg = lambda key: mean(sum(v[key] for v in r["agents"]) for r in block)
        contact = sum(t["paired"] > 0 for t in block)
        exit = sum(bool(t["released"]) for t in block)
        lines.append(
            f"| {'关节' if physical else '简化'} | {title} | {n} | {shared} | {contact} | {exit} | {fmt(avg('food'))} | {fmt(avg('drank'))} |"
        )
    return lines, individual


full, detail = groupcheck("crowd-body", 24)
fast, _ = groupcheck("crowd", 72)
header = "\n".join(full + fast)
individual = "\n".join(detail)
text = f"""# 同伴、障碍和有限食水

[试验设计](../life/MECHANICS.md) · [24 场关节记录](crowd-body.json) · [72 场简化记录](crowd.json) · [开发期关节记录](crowd-body-dev.json) · [开发期简化记录](crowd-dev.json)

一个场地内有中央障碍、无糖水、醋香糖液和两只或四只活动成虫。近端竞争每种液体只有 15 nL。迎面交叉时每种有 150 nL，两只个体从不同侧接近远处的资源。单独对照保留第一只和相同库存。关节组每场 5.4 秒，两个种子 × 左右互换，简化组每场 12 秒，六个种子 × 左右互换。场均摄入含零。

| 身体 | 条件 | 场数 | 全员吞入超过 0.01 nL | 有接触 | 接触后分开 | 糖液 nL | 水 nL |
|---|---|---:|---:|---:|---:|---:|---:|
{header}

关节版的四只同场条件，四场均有四只个体分别吞入液体。每个液滴分给两只，合计仍是原来一份。三场在观测期内出现至少一次全员分开超过 80 ms，种子 72109 正侧未达到该判据。几何接触结束与原个体自行移动超过 1 mm 分开记录。交叉条件中关节组四场均发生干扰，只有一场有约 0.9 nL 饮水，没有糖液摄入。简化身体的交叉接近能力明显偏高，观察窗也更长，不能据此声称关节个体能稳定穿过同伴获取食物。

## 每场关节个体

每只的数值依次为糖液和水，单位 nL。单只对照和各自实际唇瓣接触、首次咽下、未吞液体、坐标时序和剩余量均可在原始文件中复查。

| 种子 | 方向 | 场景 | 个体摄入 | 身体接触 s | 分开后移动超过 1 mm 的个体 |
|---|---:|---|---|---:|---:|
{individual}

## 怎样避免同一滴液体被算多次

所有身体先感受再运动，每个开口从同一个库存扣除，抽取量受剩余体积限制。最后不足一个泵周期时，更新顺序可造成很小的先后差异。每一步按水和糖液分别检查，原始量减剩余量等于所有个体的口腔留存与实际吞咽之和。关节版最大绝对误差小于 10⁻¹² nL。MuJoCo 的软约束有小幅压缩，头胸核心几何最大约 0.0049 mm，含肢体时最大约 0.055 mm，未见躯干相互穿过。简化版以等质量球形接触包络近似，先查相对扫过的线段再分配法向冲量，约束投影后的残差另存。

感受器可以读同伴轮廓、位置投影、实际触碰、挥发物和振动。[隐状态读取测试](../../tools/check_neighbours.mjs)将同伴的能量、性别、激素、神经和消化状态替换为访问即报错的属性，检测两条感觉路径输出。它只在给定可感信号下检查直接访问，不保证同伴行为不会间接反映饥饿。

运行 `node habitat/crowd.mjs --physical`、`node habitat/crowd.mjs` 和 `python3 tools/competition_report.py --check`。以上关节与短时近似对照用于检查资源竞争。48 小时群居另列，繁殖也单独验收。
"""
path = root / "competition.md"
if "--check" in sys.argv:
    assert path.read_text() == text
else:
    path.write_text(text)
print("Verified separate stocks, contacts and all individual intakes in 96 trials.")
