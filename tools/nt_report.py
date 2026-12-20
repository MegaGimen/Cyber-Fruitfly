"""Check the source legend alongside the relevant mapped cell identities."""
from pathlib import Path
from collections import Counter
import json, sys

root = Path(__file__).resolve().parents[1]
folder = root / "results/night"


def read(name):
    return json.loads((root / name).read_bytes())


d = read("results/night/nt-source.json")
files = read("doomfly/data-provenance/malecns_v1/source.lock.json")
assert d["sha"] == files["neurotransmitters.feather"]["sha256"]
assert d["n"] == sum(d["names"].values()) == 165122
assert d["tableDifference"] == d["signDifference"] == 0
assert d["unlabeled"] == d["names"]["unknown"] == 3602
rows = [
    "# 神经递质标签与身体编号复核",
    "",
    "[MaleCNS v1.0 原始表](https://male-cns.janelia.org/download/) · [来源与摘要值](../../doomfly/data-provenance/malecns_v1/source.lock.json) · [逐数据集结果](nt-source.json) · [检验代码](../../tools/verify_nt_source.py)",
    "",
    f"对当前连接图中 {d['n']:,} 个细胞，先核对神经元二进制表中的编号顺序，再把单独的递质表按 bodyId 匹配。能在递质表中找到的有 {d['covered']:,} 个。用 consensus_nt 与现有索引逐个比较，发现 {d['tableDifference']} 项不一致。没有标准标签的 {d['unlabeled']:,} 个不能当成已知兴奋性细胞，保留模型原有的连续估计。",
    "",
    "| 共识标签 | 细胞数 | 现有基础模型的符号 |",
    "|---|---:|---|",
]
for nt, n in d["names"].items():
    sign = (
        "未定"
        if nt == "unknown"
        else "负"
        if nt in ("histamine", "gaba", "glutamate")
        else "正"
    )
    rows.append(f"| {nt} | {n:,} | {sign} |")
if "automatic" in d:
    v = d["automatic"]
    rows += [
        "",
        f"同时给出模型自动预测字段和共识标签的 {v['both']:,} 个细胞中，二者递质名称有 {v['labelDisagree']:,} 个不同。按同一基础符号表映射，有 {v['signDisagree']:,} 个会改变符号。不能把两个字段或无标签的情况混用。",
    ]
rows += [
    "",
    f"以该规则核对有标准共识标签的细胞，模型基础符号与规则不一致的有 {d['signDifference']} 个。这里只检验字段、顺序与符号转换能否复现。这些符号是建模约定。不同受体、膜状态和调制作用都可令实际效应不同，尤其是谷氨酸与生物胺。具有单独实验证据的回路可以在下游采用另一种符号假设，详见[论文和实现对照](../../essay.md)。",
    "",
    "## 新增子图",
    "",
    "| 数据 | 细胞 | 未知标签 | 标签差异 |",
    "|---|---:|---:|---:|",
]
for z in d["circuits"]:
    q = read(z["source"])
    assert z["total"] == len(q["cells"])
    assert z["different"] == 0
    rows.append(
        f"| [{z['source']}](../../{z['source']}) | {z['total']:,} | {z['unknown']} | {z['different']} |"
    )
rows += [
    "",
    "子图的每个细胞均按原图索引重查 bodyId 和基础符号，各子图允许重叠。再单列与后退、抬头、伸足和高度控制有关的示例群体。",
    "",
    "| 类型 | 数量 | 标注 | 系数 |",
    "|---|---:|---|---:|",
]
for (name, nt, sign), num in sorted(
    Counter((x["name"], x["nt"], x["sign"]) for x in d["examples"]).items()
):
    rows.append(f"| {name} | {num} | {nt} | {sign:+.3f} |")
rows += [
    "",
    "复现完整核查用 `python3 tools/verify_nt_source.py --check`，需先准备[本地原始数据](../../README.md)。仅重查文档和公开子图用 `python3 tools/nt_report.py --check`。",
]
text = "\n".join(rows) + "\n"
target = folder / "nt-source.md"
if "--check" in sys.argv:
    assert target.read_text() == text
else:
    target.write_text(text)
print("Source, label and selected populations reconciled", d["n"])
