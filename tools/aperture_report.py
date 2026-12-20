"""Check the registered geometry fit, calibration traces and all pairs."""
from pathlib import Path
import json, sys, math
from hashlib import sha256
from steering_report import verify, old, read, save, labels, summarize, digest, seed

root = Path(__file__).resolve().parents[1]
out = root / "results/life"
eye = root / "aperture"


def code():
    h = sha256(digest().encode())
    for k in [
        "PROTOCOL.md",
        "geometry.json",
        "axes.mjs",
        "image.mjs",
        "channels.mjs",
        "trials.mjs",
    ]:
        h.update(k.encode())
        h.update((eye / k).read_bytes())
    return h.hexdigest()


def geometry():
    x = read(eye / "geometry.json")
    a = read(out / "aperture-current.json")
    names = {
        "main": "密集视野",
        "old": "密集原角度",
        "plus": "p 加一格",
        "minus": "p 减一格",
        "darkAdapt": "暗适应宽度",
    }
    assert (
        x["matched"] == 778
        and x["rightLenses"] == 852
        and x["percentiles"] == [50, 90, 95, 100]
    )
    assert x["degree"] == next(
        k
        for k in range(2, 8)
        if x["folds"][str(k)][0] < 1 and x["folds"][str(k)][2] < 1.5
    )
    assert x["degree"] == 5 and len(x["coeff"]) == 21
    assert all(len(b) == 3 and all(map(math.isfinite, b)) for b in x["coeff"])
    assert a["grid"] == [144, 73] and a["identities"] == 1920
    assert a["reference"] == read(out / "visual-steer.json")["reference"]
    assert list(a["options"]) == list(names)
    assert (
        a["columns"]
        == "ms low high transient current signal LT51_L LT51_R LC33_L LC33_R LLPC1_L LLPC1_R".split()
    )
    n = len(read(root / "steering/inputs.json")["groups"]["columns"])
    lines = [
        "# 从标注视柱重新估计观看方向",
        "",
        "[登记方案](../../aperture/PROTOCOL.md) · [拟合系数](../../aperture/geometry.json) · [原始记录](aperture-current.json) · [七向视野](visual-steer.md)",
        "",
        "## 三维光轴",
        "",
        "相同的 778 枚光轴位置用于比较原有均匀近似和微型 CT 拟合。每一个格点的预测来自另外四折。原近似不做拟合。阶数的选择使用了下面的几何误差。误差角是两个单位向量内积的反余弦。",
        "",
        "| 方法 | 中位数 ° | 90 分位 ° | 95 分位 ° | 最大 ° |",
        "|---|---:|---:|---:|---:|",
    ]
    for label, v in [("均匀近似", x["old"])] + [
        (f"{k} 次多项式", v) for k, v in x["folds"].items()
    ]:
        assert v == sorted(v)
        lines += ["| " + label + " | " + " | ".join(f"{b:.3f}" for b in v) + " |"]
    lines += [
        "",
        f"使用 {x['degree']} 次多项式，以 (p, q) = (0, 0) 对齐不同标本中心。拟合中心方位为 {x['origin'][0]:.2f}°，仰角为 {x['origin'][1]:.2f}°，替代原先的 75° 和 0°。在 {n:,} 枚前级细胞的估计位置中，{a['clipped']['main']} 枚落在匹配网格凸包外，沿中心射线限制到边界。它们仍在投射和归一化中。",
        "",
        f"将 p、q 或两者同时移动一格，对仍在参考格点中的位置复查，六个方向的中位角差在 {min(v['delta'][0]for v in x['shift'].values()):.2f}° 至 {max(v['delta'][0]for v in x['shift'].values()):.2f}°。雄性标本和提供微型 CT 的雌性并非同一只动物。这部分误差没有包含在上一张表内。",
        "",
        "## 视觉信号对照",
        "",
        "固定半场、中央遮光和经过的暗条均从空白起始。每种光学模型另跑完全空白，一共 40 场。表中为 150 ms 时还没有经过限幅的左右转向量，正值向左。",
        "",
        "| 条件 | 左半场 | 右半场 | 中央 | 左向外 | 右向外 | 左向内 | 右向内 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    cues = ["left", "right", "front", "outwardL", "outwardR", "inwardL", "inwardR"]
    scene = {(v["mode"], v["scene"]): v["trace"] for v in a["rows"]}
    assert len(scene) == len(a["rows"]) == 40
    for (k, s), h in scene.items():
        assert len(h) == 86 and k in names and s in cues + ["blank"]
        for i, t in enumerate(h):
            assert t[0] == 10 * i and len(t) == 12 and all(map(math.isfinite, t))
            assert abs(t[4] - t[2] - t[3] - 0.5 * t[1]) <= 2.1e-8
            assert abs(t[5] - 1.55 * min(1, max(-1, t[4] / a["reference"]))) < 1e-7
            assert all(0 <= u <= 1 for u in t[6:])
            if not i or s == "blank":
                assert not any(t[1:])
    for k, name in names.items():
        for i in (15, 45):
            assert scene[k, "left"][i][4] < 0 < scene[k, "right"][i][4]
        lines += [
            "| "
            + name
            + " | "
            + " | ".join(f"{scene[k,s][15][4]:+.4f}" for s in cues)
            + " |"
        ]
    lines += [
        "",
        "输入相同的 339 枚视觉投射读数，在 8 种开关组合共 1,920 个更新步中，密集版本和七向版本的中继、下行与转向运算均逐项相同。半场刺激的末端转向量在多个条件均达到饱和。单凭这些半场反应无法判断能否看到通路、绕过墙后重新找到食物。",
        "",
        "复核使用 `npm run test:aperture`。从外部原始测量表独立复算见[数据说明](../../aperture/README.md)。",
    ]
    save(out / "aperture.md", "\n".join(lines) + "\n")
    print(
        "Verified 778 measured axes, 40 optical probes and 1920 matched neural updates"
    )


prefix = "cyber-fly-optical-axis-v1/"
heldseeds = [seed(prefix + str(i)) for i in range(1, 4)]
desc = {
    **labels,
    "old": "密集原角度",
    "minus": "p 减一格",
    "plus": "p 加一格",
    "darkAdapt": "暗适应宽度",
    "seven": "七向视野",
}


def acquire(tag):
    test = tag == "held"
    folder = out / ("aperture-" + tag)
    cases = (
        ["intact", "occluded", "deafferent", "silent", "seven", "prior", "old"]
        if test
        else ["intact", "old", "plus", "minus", "darkAdapt", "occluded", "silent"]
    )
    pairs = [(i, s) for i in (heldseeds if test else old) for s in (1, -1)]
    policy = code()
    records = {}
    for i, s in pairs:
        p = folder / (str(i) + ("-L" if s > 0 else "-R") + ".json")
        d = read(p)
        assert (
            d["seed"] == i
            and d["side"] == s
            and d["label"] == prefix
            and d["source"] == policy
            and d["held"] == test
        )
        assert d["model"] == read(root / "wake/registration.json")["tag"]
        assert d["reference"] == read(out / "aperture-current.json")["reference"]
        assert d["settings"] == dict(x=-12, y=0, energy=0.32, water=0.94)
        assert d["parameters"] == dict(
            old=dict(old=True),
            plus=dict(shift=1),
            minus=dict(shift=-1),
            darkAdapt=dict(width=9.65),
        )
        assert d["state"] == "LT51_L LT51_R LC33_L LC33_R LLPC1_L LLPC1_R".split()
        assert (
            d["columns"]
            == "ms x y z speed foot lip foodNL front wallLeft wallRight hit heading leftOdor rightOdor strike".split()
        )
        assert (
            d["channels"]
            == "ms low high transient combined visualTurn steer load brake olf lateral steerGain wind selfTurn motion0 motion1 motion2 motion3 motion4 motion5 motion6".split()
        )
        plan = [
            dict(seed=i, side=s, arm=b, form=a)
            for a in ("high", "wide", "empty")
            for b in (("absent", "maskedAbsent") if a == "empty" else cases)
        ]
        assert plan == d["cases"]
        assert len(d["rows"]) == len(plan)
        for x, y in zip(d["rows"][-2:-1], d["rows"][-1:]):
            for k in ("points", "clips", "final", "reads", "activity"):
                assert x[k] == y[k]
        for q, u in zip(plan, d["rows"], strict=True):
            assert q == {k: u[k] for k in q}
            verify(u, d["columns"], d["channels"])
            assert len(u["activity"]) == len(u["reads"])
            assert all(
                len(v) == 6 and all(0 <= r <= 1 for r in v) for v in u["activity"]
            )
            if u["form"] == "empty" or u["arm"] == "occluded":
                assert not any(any(v) for v in u["activity"])
            elif u["arm"] != "prior":
                assert max(map(max, u["activity"])) > 0
            records[i, s, u["form"], u["arm"]] = {
                **{
                    k: v
                    for k, v in u.items()
                    if k not in ("reads", "activity", "points", "final")
                },
                "points": [a[:3] for a in u["points"]],
            }
    return folder.name + "/", records, pairs, cases


def body(held):
    bands = [("initial", "开发组")]
    if held:
        bands.append(("held", "新初态"))
    lines = [
        "# 只改变眼部几何与空间采样的绕行对照",
        "",
        "[事前规则](../../aperture/PROTOCOL.md) · [光轴和视觉台架](aperture.md) · [七向条件](steering.md) · [同起点配对](aperture-scores.json)",
        "",
        "每行六个场景，三个起点各两侧。6.4 秒与 30 秒来自同一条轨迹。有利配对要求完整组全程不碰内墙，从侧面清出远端 1.5 mm 后实吞。相同初态的对照要发生实际身体接触。两组须在任一接触前已经相距 0.25 mm 以上。反向配对也列出。完整条件均用预定光轴和相同神经参数。",
    ]
    res = {}
    for tag, title in bands:
        rows, scores = summarize(*acquire(tag), title, desc)
        lines += ["", *rows]
        res[tag] = scores
        for t, x in scores.items():
            print(
                tag,
                t,
                [
                    (k, v["arms"]["intact"]["clean"], v["reached"])
                    for k, v in x.items()
                    if k != "empty"
                ],
            )
    lines += [
        "",
        "p 的偏移只测试标本对齐的敏感性。较宽的感受野只模拟光感受器光学宽度随适应改变，其他环境照度保持一致。所有场次使用相同的近地力身体。翼面干涉另列。",
    ]
    save(out / "aperture-body.md", "\n".join(lines) + "\n")
    save(out / "aperture-scores.json", json.dumps(res, indent=2) + "\n")


if __name__ == "__main__":
    geometry()
    if "--initial" in sys.argv or "--held" in sys.argv:
        body("--held" in sys.argv)
