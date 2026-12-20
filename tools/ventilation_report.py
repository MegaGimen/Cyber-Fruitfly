"""Check the gridded air fields and their handoff to the antennal receptors."""
from pathlib import Path
import gzip, json, math, sys
from hashlib import sha256
from steering_report import old, read, labels, summarize, verify, save
from aperture_report import code

base = Path(__file__).resolve().parents[1]
src = base / "ventilation"
out = base / "results/life/ventilation"
hashfile = lambda file: sha256(file.read_bytes()).hexdigest()


def models():
    fields = {}
    rows = read(out / "check.json")
    assert len(rows) == 6
    info = [
        "# 屏障前后的局部气流与气味",
        "",
        "[条件与判据](../../../ventilation/PLAN.md) · [复算](../../../ventilation/README.md) · [独立通量检查](check.json) · [三维浓度和风速文件](./)",
        "",
        "风在水平面内求解，气味沿三个方向输运。照明、温度、室内几何和入口风不变。位置单位 mm，速度 mm/s，气味浓度按饱和果面归一。两侧的风和食源共同镜像。内部墙面不允许空气或挥发物穿过，左右空气接触面和进出口的速度另行核对。",
        "",
        "## 数值检查",
        "",
        "用实际给身体和触角读取的 32 位浮点场，独立重新计算面通量和质量收支。表中的释放、出口和损失按相同的归一浓度乘以体积计算，单位为等效 mm³/s。这里的收支指稳态空气中的挥发物。饮入的液体和体内能量另算。",
        "",
        "| 条件 | 格距 mm | 速度峰值 | 马赫数 | 最大散度 /s | 内墙通量 | 净释放 | 出口 | 背景损失 | 相对收支误差 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    tags = {"empty": "无墙", "high": "高墙", "wide": "宽墙"}
    records = {}
    for small in [True, False]:
        for name, title in tags.items():
            key = name + ("-coarse" if small else "")
            x = read(out / (key + ".json"))
            assert x["form"] == name and x["version"] == hashfile(src / "solver.cc")
            assert x["spacing"] == (1 if small else 0.5) and x["nz"] * x["dz"] == 40
            assert x["nx"] * x["spacing"] == 104 and x["ny"] * x["spacing"] == 64
            assert math.isclose(x["nu"], 15.620482646884907) and x["D"] == 7.2
            raw = gzip.decompress((out / (key + ".gz")).read_bytes())
            assert sha256(raw).hexdigest() == x["field"]
            assert len(raw) == x["nx"] * x["ny"] * (4 * (4 + x["nz"]) + 1)
            assert x["mach"] < 0.2 and x["flowChange"] < 0.0001 and x["wallFlux"] == 0
            assert x["divergence"] < 1e-5 and x["residual"] < 1e-8
            assert 0 <= x["minimum"] <= x["maximum"] <= 1
            assert (
                abs(x["emitted"] - x["outflow"] - x["decay"]) <= 0.00001 * x["emitted"]
            )
            assert abs(0.012 * x["mass"] - x["decay"]) < 0.00001
            assert x["performance"]["cpu"] > 0 and x["performance"]["peakKiB"] > 0
            u = next(y for y in rows if y["form"] == name and y["coarse"] == small)
            z = u["checks"]
            assert (
                z["wall"] == 0
                and z["div"] < 1e-5
                and z["error"] < 1e-5
                and z["residual"] < 0.000015
            )
            assert (
                u["field"] == x["field"] and u["impulse"][0][:2] == u["impulse"][1][:2]
            )
            assert [m[0] for m in u["rows"]] == [-18, -12, -8, -6, -2, 1, 6, 14]
            assert all(len(m) == 6 and all(map(math.isfinite, m)) for m in u["rows"])
            assert 0 <= z["small"] < z["big"] <= 1
            if not small:
                fields[name] = x["field"]
            info.append(
                f"| [{title}]({key}.json) | {x['spacing']} | {z['peak']:.3f} | {x['mach']:.4f} | {z['div']:.2e} | {z['wall']} | {z['emit']:.3f} | {z['escape']:.3f} | {z['decay']:.3f} | {z['error']:.2e} |"
            )
            records[name, small] = u
    info += [
        "",
        "## 固定采样位置比较",
        "",
        "正向场景，身体沿 x 正向。以 x = −12 mm、y = 0、z = 1.15 mm 为中心，另在左右各 0.13 mm 同时采样。这个固定截面用于查风场，模拟时触角还会随身体和口器改变位置。",
        "",
        "| 条件 | 水平格距 | 风 x | 风 y | 中心浓度 | 左侧浓度 | 右侧浓度 | 左减右 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for form, word in tags.items():
        for small in (True, False):
            x, u, v, c, l, r = records[form, small]["rows"][1]
            info.append(
                f"| {word} | {1 if small else .5} | {u:.3f} | {v:.3f} | {c:.5f} | {l:.5f} | {r:.5f} | {l-r:+.5f} |"
            )
    info += [
        "",
        "两个网格都核查了非负性、镜像、浓度收支与接入后的触角输入，两个网格之间的差别仍然存在。相邻格点直接插值，固体内不采样。方形网格对边沿的位置有误差。没有计算三维风速、地板边界层、两翅产生的射流或实时气味波动。这个对照只适用于固定通风、源量非零且几何不变的短窗。",
    ]
    save(out / "README.md", "\n".join(info) + "\n")
    print("Verified fluid grids and budget", len(rows))
    return fields


def runhash(fields):
    h = sha256(code().encode())
    for k in ["PLAN.md", "solver.cc", "field.mjs", "trials.mjs"]:
        h.update(k.encode())
        h.update((src / k).read_bytes())
    for k in ["high", "wide", "empty"]:
        h.update(k.encode())
        h.update(fields[k].encode())
    return h.hexdigest()


def behavior(fields):
    arms = [
        "originalAir",
        "odor",
        "intact",
        "occluded",
        "silent",
        "deafferent",
        "prior",
    ]
    pairs = [(i, s) for i in old for s in (1, -1)]
    records = {}
    for seed, side in pairs:
        path = str(seed) + ("-L" if side == 1 else "-R") + ".json"
        z = read(out / path)
        baseline = read(out.parent / "aperture-initial" / path)
        assert z["source"] == runhash(fields) and z["hashes"] == fields
        assert z["seed"] == seed and z["side"] == side
        assert z["fields"] == "ms bodyX bodyY leftX leftY cL rightX rightY cR".split()
        for k in ("model", "settings", "columns", "channels", "reference", "state"):
            assert z[k] == baseline[k]
        schedule = [
            dict(seed=seed, side=side, form=y, arm=a)
            for y in ("high", "wide", "empty")
            for a in (arms if y != "empty" else ("absent", "maskedAbsent"))
        ]
        assert schedule == z["cases"] and len(z["rows"]) == 16
        for k in ("points", "clips", "final", "reads", "samples", "activity"):
            assert z["rows"][-1][k] == z["rows"][-2][k]
        for q, u in zip(schedule, z["rows"], strict=True):
            form, arm = q["form"], q["arm"]
            assert q == {k: u[k] for k in q}
            verify(u, z["columns"], z["channels"])
            if arm == "originalAir":
                assert not u["samples"]
                ref = next(
                    v
                    for v in baseline["rows"]
                    if v["form"] == form and v["arm"] == "intact"
                )
                for k in ("points", "clips", "final", "reads", "activity"):
                    assert u[k] == ref[k]
            else:
                for p, t in zip(u["points"], u["samples"], strict=True):
                    assert len(t) == 9 and t[0] == p[0] and all(map(math.isfinite, t))
                    for c, y in ((t[5], p[13]), (t[8], p[14])):
                        assert 0 <= c <= 1 and abs((2.5 * c) / (1 + 1.5 * c) - y) < 1e-6
            records[seed, side, form, arm] = {
                **{
                    k: v
                    for k, v in u.items()
                    if k not in ("final", "reads", "points", "activity", "samples")
                },
                "points": [v[:3] for v in u["points"]],
            }
    names = dict(labels, originalAir="均匀风与原气味", odor="均匀风与三维气味")
    lines = [
        "# 遮挡后的气味与贴近屏障的风",
        "",
        "[物理范围](../../../ventilation/PLAN.md) · [气味收支](README.md) · [配对结果](scores.json)",
        "",
        "在相同的初始释放、两个侧别和两个固定墙上，分别更换气味和实际风场。两种浓度相同的处理保留相同的三维气味场，一种用入口风，一种用所在位置气流。每行六个场景。6.4 秒和 30 秒为同一只动物。原气味臂的 12 场与独立的密集视野结果逐个核对了路线、神经、气味、摄入和末态。",
    ]
    table, summary = summarize("./", records, pairs, arms, "同起点的 96 场独立运算", names)
    lines += [
        "",
        *table,
        "",
        "配对要求出现无碰绕过并实吞，同时比较臂有真实内墙接触，且在两者任一次接触之前已出现超过 0.25 mm 的轨迹分离。早期横移要求和先前各组相同。开发初态中的差异不证明新个体也能成功。",
    ]
    save(out / "behavior.md", "\n".join(lines) + "\n")
    save(out / "scores.json", json.dumps(summary, indent=2) + "\n")
    print("Verified 96 antenna and field trials")


if __name__ == "__main__":
    values = models()
    if "--body" in sys.argv:
        behavior(values)
