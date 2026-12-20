"""Strict recheck of free-flight forces, before any border impact."""
from pathlib import Path
import json, sys

root = Path(__file__).resolve().parents[1] / "results/life"
expected = 0.3 * 0.98462147 * 9.81
lines = [
    "| 场地 | 角度 | 天空 | 场数 | 离面 50 ms | 触边前确认升力 | 试验内后来触边 |",
    "|---|---:|---|---:|---:|---:|---:|",
]
for label, file in [("小室", "peel"), ("36 cm 试验箱", "peel-large")]:
    data = json.loads((root / (file + ".json")).read_text())
    rows = data["rows"]
    assert len(rows) == (16 if file == "peel" else 8)
    for angle in sorted({x["angle"] for x in rows}):
        for arm, sky in [("fixed", "相对表面固定"), ("horizon", "相对重力固定")]:
            group = [x for x in rows if x["angle"] == angle and x["condition"] == arm]
            assert len(group) == 4
            ok = 0
            for row in group:
                c = row["confirmed"]
                if not c:
                    continue
                assert not row["edge"] or c < row["edge"]
                assert row["preload"] >= 15
                sample = row["series"][c - 5 : c]
                assert all(
                    r[6] == 0 and r[3] > 1.9 and r[7] > 0.25 and r[10] == 0
                    for r in sample
                )
                assert sample[-1][3] > 2.07 and sum(r[8] for r in sample) / 5 > expected
                ok += 1
            if file == "peel-large":
                assert ok == 4
            lines.append(
                f"| {label} | {angle}° | {sky} | 4 | {sum(bool(r['cleared']) for r in group)} | {ok} | {sum(bool(r['edge'] and r['confirmed']) for r in group)} |"
            )
table = "\n".join(lines)
text = f"""# 从附着到离地

[上爬对照](incline.md) · [预先条件](MECHANICS.md) · [小室](peel.json) · [试验箱](peel-large.json) · [探索记录](peel-dev.json)

角度实验中飞行发生在与重力方向不一定正交的表面。纸面上的“向上”有两种方向。相对墙面向外说明离墙，相对地球向上才抵抗自重。因此保留原记录的法向升力条件，同时单列真实竖直方向分量。在小室内接触边框后才出现的升力不能用于确认离地。

{table}

每场从相同表面开始，100 ms 后用 250 ms 改变重力方向，观察到 1.7 秒。两组都有固定视觉纹理，亮天空分别朝向表面法线或重力反方向。只有眼部收到光分布，动力学求解器使用重力矢量，运动神经不读取安装角。使用 63883、56919、90181、44357 四个种子和真实关节求解。没有给起飞指令。

36 cm 箱体的竖直面离地，8 场在首次撞到边界之前都满足严格的气动力要求。每一场确证前连续 5 帧均无足部或表面支撑、振幅超过 0.25，朝地球上方的平均气动力超过 {expected:.2f} µN。这个结果只说明附着后能离墙并产生升力。没有证明小室中同样可靠，也没有证明它之后能安全着陆。改变光照方向无法解释两种箱体的全部差异。

[重测脚本](../../observe/world/peel-study.mjs)默认小室，加 `--large` 重测大箱。轨迹字段依次为帧号、沿面坐标、离面胸高、背轴相对表面及地球竖直方向的余弦、承重足数、振幅、向上及向外气动力、支撑、边框接触、俯仰和速度。气动力以 µN 计。
"""
path = root / "peel.md"
if "--check" in sys.argv:
    assert text == path.read_text()
else:
    path.write_text(text)
print("Recomputed supported wall departures for 24 articulated trials.")
