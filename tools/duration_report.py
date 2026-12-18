"""Separate the physical boundary control from the model's endogenous timing."""

import csv
import json
from pathlib import Path

project = Path(__file__).resolve().parents[1]
folder = project / "results/world"


def pools():
    result = {target: [] for target in ("PAM13", "PAM14", "MBON10")}
    with (project / "native_fly/graph/nodes.csv").open() as f:
        for row in csv.DictReader(f):
            if row["type"] in result:
                result[row["type"]].append(int(row["bodyId"]))
    assert [len(v) for v in result.values()] == [16, 18, 9]
    return result


if __name__ == "__main__":
    (folder / "flight-pools.json").write_text(json.dumps(pools(), indent=2) + "\n")


def duration_report():
    from statistics import mean, median

    data = json.loads((folder / "duration.json").read_text())
    names = data["columns"]
    rows = data["rows"]

    def values(row, name, lo=0, hi=None):
        return [x[names.index(name)] for x in row["frames"][lo:hi]]

    def stats(row):
        a = row["animals"][0]
        seq = [b["air"] for b in a["flights"]]
        return (
            len(seq),
            a["airTicks"] / 100,
            max(seq, default=0) / 100,
            max(values(row, "heightMm")),
            a["rimTicks"] / 100,
            a["invertedTicks"] / 100,
        )

    labels = {"room": "观察室", "floor": "开放地面"}
    text = [
        "# 单段飞行很短，是场地太小吗？",
        "",
        "[全部结果](README.md) · [全部 10 ms 读数](duration.json) · [试验代码](../../observe/world/duration-study.mjs) · [神经元编号](flight-pools.json)",
        "",
        "原始空场长宽高为 104、64、40 mm。对照在起始时撤掉四面墙和顶盖，保留同一张地面、重力、气候、能量、躯体、触觉与视觉计算。"
        "墙的机械接触和墙在视野中的投影一起消失。光流、姿态、纹理模型仍然有简化。这个比较可以考查边界的综合作用，不能把视觉与机械接触的效应拆开。",
        "",
        "沿用展示初态和六个先导初态，每组从头计算 12 秒，采用全图、负荷反馈与脉冲跳肌。"
        "没有移动目标、食物、同伴、风或外加暗影。观察室条件需与主试验内相同初态的 1,200 帧关节摘要、所有飞行时刻、脉冲数和生理统计一致。"
        "不根据是否成功飞行筛选个体。开放地面不模拟室外地形和湍流。",
        "",
        "| 初态 | 条件 | 飞行段 | 累计空中 s | 最长空中 s | 胸部峰高 mm | 接触边界 s | 倒置 s |",
        "|---|---|---:|---:|---:|---:|---:|---:|",
    ]
    for row in rows:
        n, total, peak, z, rim, inv = stats(row)
        text.append(
            f"| {row['seed']} | {labels[row['space']]} | {n} | {total:.2f} | {peak:.2f} | {z:.2f} | {rim:.2f} | {inv:.2f} |"
        )
    text.extend(
        [
            "",
            "“最长空中”按一段中累计满足条件的样本数计。到 12 秒时仍在飞行的段按观察到的部分计。"
            "胸部峰高以地面为零，飞行判据另用相对于起跳支撑位置的上升量。",
            "",
        ]
    )
    for condition, label in labels.items():
        subset = [r for r in rows if r["space"] == condition]
        seq = [b["air"] for r in subset for b in r["animals"][0]["flights"]]
        if seq:
            text.append(
                f"- {label}共 {len(seq)} 段，单段空中时间中位数 {median(seq) / 100:.3f} s，最长 {max(seq) / 100:.2f} s，合计 {sum(seq) / 100:.2f} s。"
            )
        else:
            text.append(f"- {label}没有满足飞行判据的记录。")
    text.extend(
        [
            "",
            "## 第一次离地后，身体和神经状态怎样变化",
            "",
            "每个初态第一段确认飞行从首次离地到最后一次无支撑振翅的记录。取头、尾各最多 100 ms 的均值，左为开头，右为结尾。"
            "这是按运动结果对齐的描述，不能用来证明某个读数下降造成了降落。翼面和身体的竖直气动力合计以 μN 计，参考体重约为 9.66 μN。"
            "探索、下行和触地抑制来自局部模型。下行列包含 DNg02 和 DNa08。计数列为全图在整场 12 秒的发放数。",
            "",
            "| 初态 | 条件 | 首段起止 s | 探索起飞 | 下行 | 触地抑制 | 竖直气动力 | OA | PAM13 / PAM14 | MBON10 |",
            "|---|---|---|---|---|---|---|---:|---:|---:|",
        ]
    )
    for r in rows:
        fl = r["animals"][0]["flights"]
        bounds = "—"
        string = "— | — | — | —"
        if fl:
            a, b = fl[0]["start"] - 1, fl[0]["last"]
            bounds = f"{(a + 1) / 100:.2f}–{b / 100:.2f}"
            signals = [values(r, key, a, b) for key in ("initiative", "drive", "arrest", "airForceZ")]
            string = " | ".join(f"{mean(s[:10]):.3f} / {mean(s[-10:]):.3f}" for s in signals)
        oa, pa, pb, out = (int(sum(values(r, key))) for key in ("OA", "PAM13", "PAM14", "MBON10"))
        text.append(
            f"| {r['seed']} | {labels[r['space']]} | {bounds} | {string} | {oa} | {pa} / {pb} | {out} |"
        )
    text.extend(
        [
            "",
            "## 飞行维持与蘑菇体",
            "",
            "[Manjila 等](https://pubmed.ncbi.nlm.nih.gov/30612904/)发现章鱼胺输入、多巴胺信号和 GABA 能蘑菇体输出的去抑制与延长飞行有关。"
            "按 MaleCNS Traced 的类型注释检查 37 个 OA 细胞、16 个 PAM13、18 个 PAM14 和 9 个 MBON10。"
            "只取已有的全图放电，未给 PAM 和 MBON10 人为加电流。OA 接收已有的局部群体驱动。"
            "另检查到已有的翼下行组（DNg02、DNa08、DNp31）和探索下行候选组的直接接触。",
            "",
            "| 投射 | 源细胞有输出 | 目标细胞有输入 | 有向边 | 突触接触 |",
            "|---|---:|---:|---:|---:|",
        ]
    )
    for edge, e in data["edges"].items():
        src, dst = edge.split(">")
        text.append(
            f"| {src} 至 {dst} | {e['from']} / {data['stats'][src]['n']} | {e['to']} / {data['stats'][dst]['n']} | {e['links']} | {e['contacts']} |"
        )
    text.extend(
        [
            "",
            "全图对同一突触前细胞的化学输出使用共同符号。上述 PAM 在通用模型中为正，MBON10 为负。"
            "实验中的 PAM 活动会压低该类 MBON 的输出。受体、扩散和慢调制尚不能仅由电镜接触数给出。"
            "这组数据用于辨认缺失的生理机制，不能将全图内存在这些细胞或连接等同于已经复现飞行维持。"
            "无直接接触的神经元仍可能通过中继和多步投射发生作用。",
        ]
    )
    text.extend(
        [
            "",
            "### 经过一枚中继还能到达吗？",
            "",
            "遍历每一枚 MBON10 的全部传出去找两段化学投射。每条路径必须有三个不同的细胞。"
            "按每段各自至少有 1、3、5、10 个接触重复计数。这里改变的是解剖表的统计门槛，全图模拟始终保留单接触边。"
            "同一枚中继可以出现在多条路径里。阈值不代表生理有效性的分界。",
            "",
            "| 终点组 | 每段最少接触 | 路径总数 | 去重中继数 | 触及的下行细胞数 |",
            "|---|---:|---:|---:|---:|",
        ]
    )
    for name, title in [("wingDN", "翼下行组"), ("exploration", "探索起飞候选组")]:
        paths = data["via"][name]
        assert all(len(set(path[:3])) == 3 for path in paths)
        assert len({tuple(x[:3]) for x in paths}) == len(paths)
        for bound in (1, 3, 5, 10):
            subset = [x for x in paths if min(x[3:]) >= bound]
            text.append(
                f"| {title} | {bound} | {len(subset)} | {len({p[1] for p in subset})} | {len({p[2] for p in subset})} |"
            )
    text.extend(
        [
            "",
            "原始文件中 `via` 各行依次为 MBON10、中继、下行细胞三个 bodyId，随后为前后两段的接触数。尚未从这些中继中鉴定出活体维持飞行的完整通路。",
        ]
    )
    return "\n".join(text) + "\n"
