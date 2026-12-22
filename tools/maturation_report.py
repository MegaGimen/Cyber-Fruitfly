"""Render the developmental interventions separately from the cohabitation assays."""
import json, sys
from pathlib import Path
from statistics import mean

base = Path(__file__).resolve().parents[1] / "results/unified"


def load(name):
    return json.loads((base / (name + ".json")).read_text())


short = load("maturation")
pair = load("maturation_pairs")
pilot = load("maturation_pilot")
assert short["seeds"][:5] == pilot["seeds"] and len(set(short["seeds"])) == 9
s = """# 性成熟对照

[回路及论文依据](../../essay.md#community) · [3 秒记录](maturation.json) · [12 秒记录](maturation_pairs.json) · [早期对照](maturation_pilot.json)

[初版](maturation_pilot.json)的成熟雄蝇瞬间提高 JH 后多巴胺降低，4 个新种子仍全部鸣唱。检查 Zhang 等的干预结果后，增加对 pCd 回路的急性调节，保留慢转录效应。Dh44 阻断也改为从羽化起累积。旧版 4119 和前四个新种子列为开发组。下表只汇总之后的 801843、201239、787711、953201，场地相同。每个种子做 15 种条件。比较雄性时对方为成熟雌性，比较雌性时所有雌性均无成熟卵，避免卵数混杂。

## 三秒短窗

神经和开度为四组各自峰值的均值。鸣唱按雄性振动驱动超过 0.2 计，接合按机械接触记录。刺激多巴胺和 LK 是干预对照，观察室没有这些刺激脚本。

|个体与干预|雄 P1|雌 pC1|开度|鸣唱|接合|
|---|---:|---:|---:|---:|---:|
"""
names = [
    "雄 4 h",
    "雄 4 h 提高多巴胺",
    "雄 24 h",
    "雄 96 h",
    "雄 96 h 提高 JH",
    "雌 18 h",
    "雌 18 h 阻断 LKR",
    "雌 36 h",
    "雌 36 h 阻断 LKR",
    "雌 36 h 阻断 EcR",
    "雌 36 h 阻断 EcR 并补 LK",
    "雌 96 h",
    "雌 96 h 阻断 LKR",
    "雌 96 h 提高 LK",
    "雌 96 h 从羽化阻断 Dh44",
]
for i, name in enumerate(names):
    rows = [r[i] for r in short["rows"][5:]]
    assert len(rows) == 4
    s += (
        f"|{name}|"
        + "".join(f"{mean(r['peak'][j] for r in rows):.3f}|" for j in (0, 3, 5))
        + f"{sum(r['peak'][1]>.2 for r in rows)}/4|{sum(r['contact'] is not None for r in rows)}/4|\n"
    )
s += """
展示初态 4119 单列。成熟组在 0.86 秒接合。36 小时雌蝇在本底条件下未接合，阻断 LKR 后在 0.86 秒接合。该初态参与过开发，不能计入留出结果。

## 十二秒补测

前一轮四个新种子的 3 秒成熟对照也都未接合。保留四组，再用三个距离与两个朝向的组合补六组。每组四种条件。按每 10 ms 的接合判据逐项累计，同一行各列只统计通过前面全部条件的帧数。还有高度、支持、剪切等限制。十组每个条件共 12000 帧，不能视为独立样本。

|雌性|开启|同时抓握|末端够近|方向也合适|接合组数|
|---|---:|---:|---:|---:|---:|
"""
for i, name in enumerate(["18 h", "36 h", "36 h 阻断 LKR", "96 h"]):
    rows = [r[i] for r in pair["rows"]]
    assert len(rows) == 10
    s += (
        f"|{name}|"
        + "".join(
            f"{sum(r['counts'][k] for r in rows)}|"
            for k in ("open", "gripped", "gap", "aligned")
        )
        + f"{sum(r['first'] is not None for r in rows)}/10|\n"
    )
s += """
这批 12 秒对照未出现接合，不能用开度推断交配成功率。完整成熟对照也未接合。实验只检验模型的短时因果方向，未匹配活蝇数十分钟的行为概率。旧果园的 75 分钟记录属于前一版本。未降低机械阈值或筛除失败。
"""
out = base / "maturation.md"
if "--check" in sys.argv:
    assert out.read_text() == s
else:
    out.write_text(s)
