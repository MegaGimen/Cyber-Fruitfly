"""A matched kinematic measurement, not a fitted survival parameter."""
import math, json, statistics as st
from exchange_report import root, checked, table, row

d = root / "results/unified/bristle"


def read(n):
    return json.loads((d / (n + ".json")).read_text())


def main():
    r = read("bristles")
    m = read("motor")
    q = read("pose")
    a = read("joint_check")
    g = read("geometry")
    s = [
        "# 唇瓣伸出和张开的两条运动轴",
        "",
        "[实验约定](../../../bristle/PLAN.md) · [位移曲线](bristles.json) · [运动图量取](motor.json) · [姿态拟合](pose.json) · [独立顶点核对](geometry.json)",
        "",
        "## 机械感觉",
        "",
        "[Zhou 等](https://doi.org/10.1126/sciadv.aaw5141)用感毛偏转记录唇瓣刚毛神经反应。图 1F 给出八个样本。在原 PDF 上定位轴、标记和误差棒，提取中点。单点读数只用于交叉检查。单位分别为微米和每秒脉冲。",
        "",
        *table("弯曲位移", "误差棒中心 Hz", "八点近似均值 Hz", "读图差 Hz"),
    ]
    for v in r["points"]:
        val = st.mean(v["individualApprox"])
        assert len(v["individualApprox"]) == 8
        s.append(
            row(
                v["um"],
                f"{v['meanCenter']:.3f}",
                f"{val:.3f}",
                f"{abs(val-v['meanCenter']):.3f}",
            )
        )
    known = json.loads((root / "motor/oral.json").read_text())
    totals = {}
    for key in ["spread", "fill"]:
        values = known["edges"]["bristle>" + key]
        n = [0, 0]
        by = {}
        for i, j, c in zip(values[::3], values[1::3], values[2::3], strict=True):
            cell = lambda k, n: known["cells"][str(known["groups"][k][n])]
            source = cell("bristle", j)
            dest = cell(key, i)
            tag = (dest[0], dest[1])
            h = source[2] - 1
            by.setdefault(tag, [0, 0])[h] += c
            n[h] += c
        totals[key] = n
        if key == "spread":
            s += [
                "",
                "[MaleCNS](https://doi.org/10.1016/j.cell.2026.08.015)中当前标作 BM_Taste 的 40 颗感觉细胞分为左 23、右 17。这里看的是原标本中直接到口器运动池的接触。零输出目标也列出。",
                "",
                *table("接收端", "编号", "左侧感器传入", "右侧感器传入"),
            ]
        for index in known["groups"][key]:
            dest = known["cells"][str(index)]
            pair = by.get((dest[0], dest[1]), [0, 0])
            s.append(row(dest[1], dest[0], *pair))
    assert totals["spread"] == [207, 9] and sum(totals["fill"]) == 41
    s += [
        "",
        "直达 MN7 和 MN8 的接触左右相差很大。这一侧别是按感受器神经根统计的。不能将左边复制给右边，也不能仅靠一只标本断言整个物种存在对应幅度的功能偏侧。",
        "",
        "## 动作选择来自独立实验",
        "",
        "[McKellar 等的图 9F–I](https://doi.org/10.7554/eLife.54978)给出每种基因型 16 只的运动统计。以下为按图高和分母换算的近似计数。激活从静止起始，沉默在摄食时检查。两种条件和观察时间不同。这些结果没有进入程序的运动触发逻辑。",
        "",
        *table("处理", "运动群", "伸出 / 16", "外展 / 16"),
    ]
    for name, title in [("activation", "激活"), ("silencing", "沉默")]:
        for k, v in m[name].items():
            s.append(row(title, k, *v))
    s += [
        "",
        "按这组资料将 MN6 接到两侧伸出角，MN7 接到原有的外展角。MN8 的神经连接保留。在新关节版本里，沉默 MN7 后两瓣不再由 MN6、MN8 顶替张开。激活 MN7 附带的伸出还可能来自几何耦合。没有独立测到这一耦合量，模型不另加 MN7 到伸出肌肉的控制。",
        "",
        "## 从视频和一个比例反推角度",
        "",
    ]
    full = m["bars"][2][1]
    lo = max(v[1] for v in m["morphometry"]["series"])
    t = q["sensitivity"][0]
    sel = q["selected"]
    outcomes = [
        next(x for x in item["fits"] if x["posteroventral"])
        for item in q["sensitivity"]
    ]
    turn = [math.degrees(x["change"]) for x in outcomes]
    assert abs(a["ratio"] - full) < 1e-6 and abs(a["delta"] - t["turn"]) < 1e-6
    assert len(outcomes) == 15
    s += [
        f"图 9J 的 MN6 激活组头后缘至唇端距离为该个体静息值的 {full:.4f} 倍。原模型静息态作为零点，在 −90° 到 90° 每隔 5° 检查可见最远点，最大只有 {lo:.4f} 倍。还用更细角度搜索，未在原零点下解出这一比例。原扫描和本次视频标记使用了不同的唇端定义，均保存供复核。",
        "",
        f"[视频 19]({q['movie']['url']})右侧是被激活的个体。以静止 5 帧和稳定伸出 6 帧中近唇端亮斑的中位位置为标记，用图像后背侧头缘作原点。九个最亮像素在静息与伸出之间的方向差为 {math.degrees(t['turn']):.2f}°，对应光学标记的距离比为 {t['ratio']:.4f}。附近头部亮区位移约 {q['headMarkerTravelPx']:.2f} 像素。视频的播放时钟未用作神经延迟或肌肉速度的依据。",
        "",
        "两瓣各取原模型离铰链最远的同一个顶点，使用两者中点的侧视投影拟合。目标条件是论文的头唇距离比和视频中的角度差。同时给出数学解和按图 9A 的静止位置排除的解。角度相对原模型，不是活体绝对关节角。",
        "",
        *table("静止 °", "激活 °", "差值 °", "符合唇端静止在铰链后下方"),
    ]
    for item in t["fits"]:
        s.append(
            row(
                *[f"{k:.3f}" for k in item["degrees"]],
                f"{math.degrees(item['change']):.3f}",
                "是" if item["posteroventral"] else "否",
            )
        )
    s += [
        "",
        f"选择相应姿势时，活动范围是 {math.degrees(sel['change']):.2f}°。把后缘标记向四个角各移 4 像素，亮点个数分别取 5、9、17，15 组读图方案得到 {min(turn):.2f}° 到 {max(turn):.2f}°。这项数字描述对标记选择的敏感性，不是不同个体的统计置信区间。",
        "",
        f"把解写回关节后，传感器端头唇距离比为 {a['ratio']:.5f}。静止和仅伸出时的最低高度分别为 {a['rest']['low']:.5f}、{a['ext']['low']:.5f} mm。两侧独立驱动、沉默和交叉污染已单独核对。两个图形精度等级及控制姿态共 {g['samples']} 个样本，渲染与感受器之间 {g['vertices']:,} 次顶点比较的最大差异为 {g['worst']:.3g} mm。用同一套几何得到一致结果，不足以验证真实关节动力学。",
        "",
        "## 复查",
        "",
        "按顺序执行 `python3 tools/bristle_displacement.py --check`、`python3 tools/bristle_joint.py --check`、`python3 tools/bristle_pose.py --check`、`node bristle/check.mjs --check` 和 `node labella/renderer.mjs --labella --pitch --check`，最后用 `python3 tools/bristle_report.py --check` 重建本页。",
    ]
    checked(d / "README.md", "\n".join(s) + "\n")
    print("calibration", len(s))


if __name__ == "__main__":
    main()
