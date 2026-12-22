"""Reconcile archived MaleCNS trials and direct-stimulation controls."""
from pathlib import Path
import json, sys

folder = Path(__file__).resolve().parents[1] / "results/unified/native"


def load(file):
    return json.loads((folder / (file + ".json")).read_text())


a = load("anatomy")
r = load("rivals")
p = load("probe")
old = json.loads((folder.parent / "social/rivals.json").read_text())
assert len(old) == 9 and len(r["rows"]) == 34
for j in range(3):
    for x, y in zip(
        old,
        [z for z in r["rows"] if z["arm"] == ["rivals", "familiar", "trio"][j]],
        strict=True,
    ):
        b = x[[0, 1, 9][j]]
        assert all(b[k] == y[k] for k in ["seed", "d", "theta", "arm"])
assert all(z["error"] < 1e-5 for z in r["rows"])
s = """# 雄性攻击分支复验

下表描述 abbb3e2 及此前的无 7-T 输入版本。[新版接触试验](../identity/README.md)以 LgAG1 为受器候选，单独记录并验证。

[观察室](https://megagimen.github.io/Cyber-Fruitfly/?scene=rivals) · [论文与模型边界](../../../essay.md#community) · [细胞和接触核查](anatomy.json) · [场景放电与轨迹](rivals.json) · [传入对照](probe.json)

**未复现自主扑击。** 当前版本已撤掉人工的 CAP、MAP 激活公式和前冲力。此前的[同步扑击](../social/synchronous.json)、[调节版扑击](../social/rivals.json)均来自旧模型。历史记录与当时的断路对照仍可在提交 2c4f0d5 复算。

## 同场输入

沿用原九组噪声、间距和朝向。每场三秒。每只雄蝇的全图状态独立，接收触角 cVA、光感受器和身体接触。7-T 未能定位到具体 Gr32a 输入细胞，不进入网络。既往暴露组没有长期适应机制，保留为阴性对照。求偶、步行等其他部分仍有局部模型。此表对同组的雄性放电次数求和，该分支只把表格末列对应的左右翅展开运动神经元输出用于姿态显示。

|条件|场数|DA1 lPN|DL3 lPN|前足触觉|LC10a|Tk|AIP|DNpe050|DNp60|翅 MN|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
"""


def table(row, keys):
    return "|".join(
        str(sum(sum(m.get(k, 0) for k in col.split("+")) for m in row))
        for col in keys.split()
    )


for arm in dict.fromkeys(z["arm"] for z in r["rows"]):
    rows = [z for z in r["rows"] if z["arm"] == arm]
    s += (
        f"|{arm}|{len(rows)}|"
        + table(
            [m for z in rows for m in z["stats"]],
            "DA1_lPN DL3_lPN tactile LC10a Tk AIP DNpe050 DNp60 left+right",
        )
        + "|\n"
    )
s += """
前 3 行包含全部 9 组，单项干预用 4119。Or67d 和 Or65a 分别断开相应的受器输入，Tk 和 AIP 沉默相应细胞，bristle 和 blind 分别断开接触和视觉输入，noCoat 同时移除两种雄性化学信号。未定位到的 Gr32a、CAP 和 MAP 无法实施细胞级断路。对照没有既往暴露与无暴露的行为差异，不代表实蝇没有该效应。

## 直接刺激与参数敏感性

下面是离线的 300 ms 恒流刺激。强度 25 为模型电流。最后一行改变整个网络的动力学，保留原图，不进入网页。肌肉放电不等于攻击。

|刺激|Tk|AIP|AVLP491|AVLP710m|DNpe050|DNp60|左翅 MN|右翅 MN|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
"""
for name, row in zip(
    ["静默", "两组嗅觉受器", "Tk", "AIP", "AIP 且断两条下行", "AIP 无负荷缩放和短时抑制"],
    r["controls"],
    strict=True,
):
    s += (
        "|"
        + name
        + "|"
        + table([row["counts"]], "Tk AIP AVLP491 AVLP710m DNpe050 DNp60 left right")
        + "|\n"
    )
s += """
## 气味通路在哪一段停下

从 DA1 投射细胞到 Tk 或 AIP 之间，枚举有两条直接边相连的中继候选，未按行为结果筛选。以 ORN_DA1 恒流刺激 200 ms 后撤去，继续记录 100 ms。下表统计两组中继内的脉冲总数，候选可重叠。对 Tk 和 AIP 另记每毫秒采样的最高电位。求解器放电阈值为 −45 mV，电位只用于诊断。

|输入|断路|DA1|至 Tk 中继|至 AIP 中继|Tk 峰值 mV|AIP 峰值 mV|
|---|---|---:|---:|---:|---:|---:|
"""
for x in p:
    v = x["stats"]
    s += (
        f"|{x['drive']}|{','.join(x['silence']) or '无'}|"
        + table([dict((k, b["spikes"]) for k, b in v.items())], "DA1 toTk toAIP")
        + f"|{v['Tk']['peak']}|{v['AIP']['peak']}|\n"
    )
s += """
这些记录限定了当前输入与模型参数下的传播范围。中继放电可能经其他路径到达，不能证明两跳中继在活体承担攻击功能。全图的连接计数保留，递质符号、感觉电流、神经元膜参数和释放动力学仍是估计。后续需要把 Chiu 等的遗传标记与雄性电镜细胞做独立形态对应，并检验感觉驱动、肽调制和腿部运动输出。
"""
s += """
## 输入负荷与短时抑制分开检验

[诊断脚本](../../../unified/transmission.mjs)只作用于离线网络。取双雄初态 4119 第一只雄蝇前 300 ms 的感觉电流与感光初相，每次清空网络后重放。默认参数的各监测群放电数必须与现场相同。另做 AIP 单独刺激，沿用先前强度 25，核对两端条件的原始记录。负荷项使用 2000 或关闭，短时抑制使用 0.15 或关闭。两条下行细胞同时沉默时仍计算其余全部连接。[逐 10 ms 记录](transmission.json)也包含全网放电计数。

|输入|负荷缩放|短时抑制|断两条下行|Tk|AIP|DNpe050|DNp60|全部运动细胞|翅展开 MN|
|---|---|---|---|---:|---:|---:|---:|---:|---:|
"""
for q in load("transmission")["rows"]:
    name = {
        "room": "双雄",
        "AIP": "直接刺激 AIP",
        "noOdor": "双雄去 cVA 输入",
        "noTouch": "双雄去前足触觉",
    }[q["input"]]
    flags = "|".join("是" if q[k] else "否" for k in ("load", "depression", "cut"))
    s += (
        f"|{name}|{flags}|"
        + table([q["counts"]], "Tk AIP DNpe050 DNp60")
        + f"|{q['motor']}|{q['wing']}|\n"
    )
s += """
仅关闭负荷缩放时，直接刺激 AIP 产生的翅展开运动神经元脉冲从 4 次随断路降至 0 次。同参数下双雄输入的 40 次脉冲在断路后全部保留，AIP 和两组下行细胞在断路前也没有放电。此时另去除两组 cVA 电流降至 8 次，另去除前足触觉为 43 次。可见改变整体网络兴奋性会引出其他路径的输出。短窗单例不能证明威胁展示，更不能解释接触性扑击。观察室继续沿用原参数。
"""
s += """
## 反查翅展开运动神经元的直接输入

[离线脚本](../../../unified/wing_trace.mjs)与[逐脉冲结果](wing_trace.json)使用前 300 ms 双雄场景感觉电流。每次重放均从初始状态启动，使用同一批输入。除默认列以外，均关闭输入负荷缩放并保留短时抑制。表内为 18 个候选翅展开运动神经元的放电总次数。原始 firing 数组记录 0.1 ms 步号和 body ID。

在 4119 上按窗口内到达的带符号接触数排序，计入突触短时抑制，但不扣除突触后细胞不应期，排序量不能直接当成膜电位贡献。排名前四是 DNp31 两个细胞（10264、10249）和 dPR1 两个细胞（800323、800329）。只将这些细胞指向目标池的 41 条边的接触数置零，其余投射不变。另对排名第五至第八的细胞做同样处理。固定这两组后换两个种子、距离和朝向。恢复时重新运行并逐脉冲比对。

|种子|默认|放宽缩放|断 DNp31 投射|断 dPR1 投射|合断|断第 5–8 名|接回|
|---|---:|---:|---:|---:|---:|---:|---:|
"""
for case in load("wing_trace")["cases"]:
    arms = case["results"]
    assert arms["base"] == arms["restore"]
    s += (
        f"|{case['seed']}|"
        + "|".join(
            str(len(arms[k]["firing"]))
            for k in ("default", "base", "DNp31", "dPR1", "both", "nextFour", "restore")
        )
        + "|\n"
    )
s += """
三组联合切断后仍有放电。526979 中全网总脉冲还从 83482 增至 85894，所以这里比较的是回路干预后的净变化，不能把降低的脉冲逐个归因到某个细胞。默认参数三组均无翅展开运动神经元放电。不能用这些额外放电认定攻击、威胁或求偶行为。
"""
out = folder / "README.md"
if "--check" in sys.argv:
    assert s == out.read_text()
else:
    out.write_text(s)
