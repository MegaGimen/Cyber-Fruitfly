"""Distinguish the fixed-pose assay from the time course in freely moving pairs."""
import json, sys, math
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / "results/reproduction"


def read(k):
    return json.loads((out / (k + ".json")).read_text())


def fmt(t):
    return "—" if t is None else f"{t:.2f}"


def report():
    grip = json.loads((root / "reproduction/grip.json").read_text())
    for k, n in [("sensory", 213), ("inhibitory", 102), ("clasp", 18)]:
        assert len(grip["groups"][k]) == n
    for k, b, c in [
        ("sensory>inhibitory", 2808, 31450),
        ("inhibitory>clasp", 684, 12784),
        ("sensory>clasp", 132, 633),
        ("cdn>inhibitory", 162, 917),
        ("cdn>clasp", 31, 610),
    ]:
        tr = grip["edges"][k]
        assert len(tr) == 3 * b and sum(tr[2::3]) == c
    m = read("fixture")
    case = {(k["x"], k["arm"]): k for k in m["rows"]}
    assert len(case) == len(m["rows"]) == 13
    assert m["dt"] == 0.01
    for x in [1.78, 1.84, 1.98]:
        old = case[x, "linear"]
        new = case[x, "intact"]
        assert old["seconds"] == 4500 and not old["released"] and old["seal"] > 0.5
        assert new["released"] and new["command"] < new["released"] and new["seal"] == 0
        assert new["sperm"] == old["sperm"] == 4000
    assert case[1.84, "intact"]["trace"] == case[1.84, "restore"]["trace"]
    assert (
        case[1.84, "onlySaturation"]["released"]
        and case[1.84, "linearPressure"]["released"]
    )
    assert all(
        not case[1.84, k]["released"] for k in ("CDN", "Gad1", "tonicGlu", "vCrz")
    )
    assert all(case[1.84, k]["command"] is not None for k in ["Gad1", "tonicGlu"])
    assert case[1.84, "CDN"]["command"] is None
    lines = [
        "# 从停止信号到实际脱离",
        "",
        "固定间距试验重现了一个反馈问题。原版先出现松开信号，接触压力随之减小，进一步松开的信号也变弱。结果停在半开位置。新模型分开模拟停止信号、局部抑制、肌肉松弛与有效接触面。两种版本的压力都来自实际计算的抓握和相对几何。",
        "",
        "## 固定两个胸部的相对位置",
        "",
        "在[台架](../../reproduction/fixture.mjs)上，两体起初已稳定接合，平行并落地。保持给定的胸部间距，只让神经、抓握、管道和库存演化。初始没有交配时长信息。原版观察 75 分钟，新版 30 分钟，若已脱离则再观察 5 秒。停止列是中枢抑制输出第一次高于 0.3 的读数。它不直接解除连接。脱离列是几何和负荷条件实际失效的时刻。",
        "",
        "| 间距 mm | 条件 | 停止信号 s | 脱离 s | 终点有效接触 | 转移精子 |",
        "|---:|---|---:|---:|---:|---:|",
    ]
    key = {
        "linear": "旧版线性反馈",
        "intact": "局部网络与感觉饱和",
        "Gad1": "关闭局部抑制",
        "tonicGlu": "保持闭合兴奋",
        "CDN": "关闭 CDN",
        "vCrz": "关闭腹部 Crz",
        "onlySaturation": "只引入感觉饱和",
        "linearPressure": "只加入局部网络",
        "restore": "复原",
    }
    for (x, a), r in case.items():
        assert r["after"] == 0 and r["sperm"] in (0, 4000)
        lines.append(
            f"| {x:.2f} | {key[a]} | {fmt(r['command'])} | {fmt(r['released'])} | {r['seal']:.3f} | {r['sperm']} |"
        )
    lines += [
        "",
        "在 1.84 mm 时单用压力饱和、单用局部反馈都能松开。两项并非各自必需。只改感觉曲线也能让材料接口失效，此时中枢读数甚至没达到表中的 0.3。局部模型的额外区分是两类失败。关闭 CDN 后没有出现足够的停止信号，关闭局部抑制后虽有停止信号却仍然接合。两种情况下均有精子通过。",
        "",
        "传入群覆盖经 AbNT 的 213 个感觉候选，不能确认每个细胞都是生殖器机械感受器。以 A7 至 A10、预测 GABA 且位于感觉到谷氨酸运动池之间为选取条件，保留 102 个中继。目标为 18 个经 AbNT 的谷氨酸运动候选。没有将这 102 个细胞视为已验证的 dsx/Gad1。输入投射 31,450 个接触，抑制性输出 12,784 个。感受器灵敏度、细胞招募和突触增益是模型假设。[原始记录](fixture.json) · [接触表](../../reproduction/grip.json) · [电流与肌肉](../../reproduction/detachment.mjs)",
        "",
        "## 加入自由运动",
        "",
        "接合不保证持续。以下为[30 秒短窗](short-motor.json)，两个开发初态、三个留出初态。未切换动作或外力。第三行在测试前选为完整留出长测。重建状态树后逐步比对第 3 至 4 秒，未用重建个体替代原个体。",
        "",
        "| 组别 | 种子 | 首次发声 s | 首次抓握 s | 首次接合 s | 松脱次数 | 最长连续 s | 末尾还在接合 |",
        "|---|---:|---:|---:|---:|---:|---:|---|",
    ]
    short = read("short-motor")
    assert [x["key"] for x in short] == ["develop", "near", "heldA", "heldB", "heldC"]
    for r in short:
        assert r["duration"] == 30 and r["errors"] == {"leak": 0, "breach": 0}
        a = r["first"]
        l = r["link"]
        assert (
            l["longest"] <= 30.01
            and r["store"]["ejected"] == 0
            and r["tract"]["spermReceived"] == 0
        )
        lines.append(
            f"| {r['key']} | {r['cfg']['seed']} | {fmt(a.get('song'))} | {fmt(a.get('grasp'))} | {fmt(l.get('first'))} | {l['broken']} | {fmt(l['longest'])} | {'是'if l['engaged']else'否'} |"
        )
    lines += [
        "",
        "短窗没有精液转移，也不足以判定自然解除或卵的去向。固定位置下的脱离不算自由双体试验成功。",
        "",
        "重算使用 `node reproduction/fixture.mjs` 和 `node reproduction/short.mjs`。复核使用 `python3 tools/release_report.py --check`。",
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    text = report()
    p = out / "release.md"
    if "--check" in sys.argv:
        assert p.read_text() == text
    else:
        p.write_text(text)
