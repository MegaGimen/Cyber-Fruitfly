"""Generate the assay record from every trial, including censored responses."""
from pathlib import Path
import argparse
import json
from statistics import median

base = Path(__file__).resolve().parents[1] / "results/world"


def load(file):
    return json.loads((base / (file + ".json")).read_text())


def latency(group, field):
    v = [x[field] for x in group if x[field] is not None]
    return f"{len(v)}/{len(group)}，{median(v)*10:g} ms" if v else f"0/{len(group)}，—"


def report():
    tests = load("water")["rows"]
    central = [x for x in tests if x["x"] == 0 and x["cut"] == "intact"]
    baseline = tests[0]
    full = load("water-whole-smoke")
    data = load("resource-study")["rows"]
    assert len(data) == 60
    lines = []
    for held in (False, True):
        for cond, cut in [
            ("water", "intact"),
            ("water", "hygro"),
            ("thirsty", "intact"),
            ("hungry", "intact"),
            ("hungry", "isnBiT"),
        ]:
            group = [
                r
                for r in data
                if r["condition"] == cond and r["cut"] == cut and r["heldOut"] == held
            ]
            assert len(group) == 6
            label = {"water": "单水源", "hungry": "缺能量，水足", "thirsty": "能量足，缺水"}[cond]
            lesion = {"hygro": "关闭湿度感受", "intact": "完整", "isnBiT": "断开 ISN 至 BiT"}[cut]
            success = lambda side: sum(
                x["side"] == side and x["firstWater"] is not None for x in group
            )
            lines.append(
                f"| {'新种子' if held else '开发'} | {label} | {lesion} | {latency(group,'firstWater')} | {latency(group,'firstFood')} | {success(-1)}/3，{success(1)}/3 |"
            )
    table = "\n".join(lines)
    f = load("free-water-80509")
    tr = f["series"]
    assert len(tr) == 300
    t = tr[-1]
    seconds = lambda k: "未发生" if k is None else f"{k/100:g} 秒"
    phases = []
    for seed in [57713, 43961, 80509]:
        x = load("free-water-" + str(seed))
        assert len(x["series"]) == 300
        end = x["series"][-1]
        phases.append(
            f"| [{seed}](free-water-{seed}.json) | {seconds(x['firstDrink'])} | {seconds(x['lastDrink'])} | {end['nL']:.2f} | {end['absorbed']:.2f} | {end['water']:.2%} |"
        )
    phaseTable = "\n".join(phases)
    ref = load("water-recovery")["rows"]
    fixed = ref[0]["series"][-1]
    restored = load("water-resupply")["series"][-1]
    halts = load("water-halt")["rows"]
    conflict = load("conflict")["records"]
    social = next(
        x
        for x in conflict
        if x["pure"] and x["water"] == 0.64 and x["label"] == "intact"
    )
    additional = load("water-transfer")[1:]
    follow = load("water-transfer-follow")[2:]
    hits = lambda group: sum(r["pure"] > 0 for r in group)
    duration = "\n".join(
        f"| {x['start']:.0%} | {x['name']} | {x['extensionTime']/100:.2f} | {x['flowTime']/100:.2f} | {x['last']/100:.2f} | {x['samples'][-1]['pure']:.2f} |"
        for x in load("isn-duration")["rows"]
    )
    return f"""# 寻水、进食和行为竞争

[观察室](https://megagimen.github.io/Cyber-Fruitfly/?scene=seekWater&seed=495) · [论文和假设](../../essay.md#912-缺水时的靠近停步和吞咽) · [生存清单](../../SURVIVAL.md) · [能量和蛋白质](reserves.md)

雄蝇，25°C，55% RH，无风，TDT 起跳和足部反馈。自由活动使用 MuJoCo 和局部回路，下文另列全图核对。统一从 (−12, 0) mm 出发。体水、储备是模型量，饮水量（nL）按参考餐量估算。选择用实际吞入计，嘴碰到液体和进入消化道是两个事件。

## 1　能否接近水源并喝到水

[近处和正前方的 24 场试验](water.json)使用上一版相同初态。近处水源中心在 (−11, 0) mm，前足可接触。种子 51421、70819、21941 在 0.8 秒内，缺水组 3/3 喝水，水足组 0/3。水源移至 (0, 0) mm，2 秒内完整组 {sum(r['drankNL']>0 for r in central)}/3 喝水，分别吞入 {'、'.join(format(x['drankNL'],'.3f') for x in central)} nL。[旧版](https://github.com/MegaGimen/Cyber-Fruitfly/blob/9cafd3c/results/world/water.md)在此条件为 0/3。

[左右交换试验](resource-study.json)将单独的纯水放在 (0, ±6) mm。双选时水和水果在 (−2, ±6) mm。两片半径各 5.8 mm，方向互换。单水源初始能量 0.58。双选用能量 0.32、体水 94% 和能量 0.85、体水 64% 对照。切断 ISN 投射时保持初态不变。开发种子 12647、38261、71693，未用于调整的另三种为 11003、37491、88637。每行三个种子各两个方向。记录 2.2 秒内成功数和成功者首次吞入的中位时间。超时保留在分母，不给未发生的事件虚构时间。配对条件不能视为独立生物样本。

| 批次 | 环境与初态 | 通路 | 饮水 | 吞入食物 | 水在负 y、正 y 的饮水数 |
|---|---|---|---|---|---|
{table}

这两组初态同时改变水和能量。[固定接触的交叉试验](water-bench.json)另分别控制水量和能量。双选场地两处都有湿度，果实另有挥发气味。不能直接等同于论文中的水与干糖选择。

**保留更难的旧场景。** [初始种子 36437](water-transfer.json)把水和果实放在 (0, ±9) mm，观察 3 秒，能量 0.32 和 0.85，各试两个方向，饮水 {hits(additional)}/4。[另两种子 53681、65273](water-transfer-follow.json)的高能量组，完整时 {hits([r for r in follow if r['cut']=='intact'])}/4，关闭湿度感受后 {hits([r for r in follow if r['cut']=='hygro'])}/4。轨迹每 0.1 秒记录步号、位置、左右触角湿度和转向调制。距离只用于评分。

## 2　喝水、吸收和停止

[当前自由活动长测](free-water-80509.json)从 64% 体水、0.58 能量起步，水源在正前方 12 mm。前足首次触水在 {seconds(f['firstFoot'])}，唇瓣接触在 {seconds(f['firstLip'])}。没有搬动水源、改变个体状态或指挥动作。末 60 秒新增吞入 {t['nL']-tr[239]['nL']:.3f} nL，末帧还有 {t['remaining']:.3f} 单位水。表中前两行分别是早期储备模型和 10 ms 吞咽模型，参数及种子不同，不能作因果对照。

| 种子 | 首次吞入 | 最后吞入 | 吞入 nL | 已吸收 nL | 300 秒体水 |
|---|---|---|---:|---:|---:|
{phaseTable}

离开水面后不再吞咽可能由失去接触造成。另用[持续接触与禁水对照](water-recovery.json)固定前足和唇瓣刺激，保留泵送、实际吞入、嗉囊反馈与静息消耗。300 秒持续接触组体水 {fixed[1]:.2%}，最后一分钟新增 {fixed[2]-ref[0]['series'][239][2]:.3f} nL。无水组体水 {ref[1]['series'][-1][1]:.2%}。[先禁水 60 秒再供水](water-resupply.json)的末帧体水 {restored[1]:.2%}，共吞入 {restored[2]:.2f} nL。固定刺激不证明主动寻找或离开。

## 3　哪段神经通路有作用

[近水源断路](water.json)中，种子 495 的完整组在 0.8 秒内吞入 {baseline['drankNL']:.3f} nL。分别关闭前足输入、唇瓣水味、局部水味中继、MN9、MN11 或 BiT 候选后均为零。MN11 关闭时仍有 {tests[4]['lips']} 个 10 ms 帧接触液面。[全图模式](water-whole-smoke.json)在相同种子下完整组吞入 {full[0]['pure']:.3f} nL，关闭唇瓣水味和水足两组均为零。全图仍和局部模型共同驱动身体。

[局部停步支路](water-halt.json)在 2 秒完整组的停步信号峰值为 {halts[0]['maxHalt']:.3f}，切断水味至候选中继后为 {halts[1]['maxHalt']:.3f}。两组分别喝了 {halts[0]['drankNL']:.3f} 和 {halts[1]['drankNL']:.3f} nL，保留了其他停步机制。

[10 ms 旧积分的短时反例](water-pilot2/README.md)显示取样相位可改变吞入量排序。当前将压力反馈和液体转移细分为 0.5 ms，口器接触与外层神经输入仍每 10 ms 采样。抑制 ISN 后，0.8 秒吞入 {tests[7]['drankNL']:.3f} nL。差值很小。下表是[固定接触 300 秒](isn-duration.json)的时间统计。伸吻按口器驱动大于 0.5 的累计时间计，流入按实际正流量计。最后吞咽时刻包含中间停顿。

| 体水初值 | 干预 | 累计伸吻 s | 累计流入 s | 最后吞咽 s | 总量 nL |
|---|---|---:|---:|---:|---:|
{duration}

ISN 是四个候选细胞，isnBiT 只移除去往 PRW004 的四条投射。这条局部支路在现有模型中是 ISN 的主要读出，两个操作结果相同不能算两份独立证据。

[固定接触与雌蝇刺激](conflict.json)同时提供同伴视觉和气味，并分别测试水或糖、关闭 P1、切断 ISN 投射、增加膨胀阴影。能量 0.87 且缺水的完整组有 {social['overlap']} 帧同时出现展翅驱动和吞咽。关闭 P1 后展翅驱动消失。这是运动输出可并存的证据，未验证自由求偶成功。

## 复查

在仓库根目录执行 `npm run test:water` 重跑口器和收支单测并核对全部记录。执行 `npm run research:water` 串行复跑本版实验，含 300 秒关节长测，CPU 耗时较长。[浏览器实测](water-ui.json)记录种子 495 的初始体水从 94% 改为 64%，再从 0.99 秒倒退一帧、前进一帧后的读数。固定刺激和自由运动分开报告。实验中的压力阈值、调制增益和接触到动作之间的部分连接是近似。历史记录保留在[首版](water-pilot/)、[旧回归数据](water-v1/)和[上一轮试验](water-pilot2/)。
"""


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    path = base / "water.md"
    if args.check:
        assert path.read_text() == report()
    else:
        path.write_text(report())
