"""Read intake from fluid transfer, and reconstruct meals from unrounded event logs."""
from pathlib import Path
import json, sys, statistics

root = Path(__file__).resolve().parents[1]
out = root / "results/habitat"
read = lambda k: json.loads((out / (k + ".json")).read_text())


def audit(file):
    data = read(file)
    z = data["state"]
    a = z["flies"][0]
    meals = a["foodMeals"]
    assert z["maxError"] < 1e-5
    assert all(y["start"] - x["last"] >= 60 - 1e-7 for x, y in zip(meals, meals[1:]))
    assert abs(sum(x["nL"] for x in meals) - a["foodNL"]) < 1e-5
    valid = [x for x in meals if x["nL"] >= 1]
    assert len(valid) == a["meals"]
    readings = [(x["second"], x["flies"][0]) for x in data["trace"]]
    cycles = []
    for m, n in zip(valid, valid[1:]):
        before = [v for t, v in readings if t <= m["start"]]
        between = [v for t, v in readings if m["start"] < t < n["start"]]
        around = [
            v for t, v in readings if m["last"] < t < n["start"] and t < m["last"] + 900
        ]
        if not (before and around and between):
            continue
        first, last = before[-1], between[-1]
        peak = max(q["e"] for q in around)
        low = min(q["ak"] for q in around)
        crop = max(q["crop"] for q in between)
        hunger = min(q["hunger"] for q in around)
        if (
            peak > first["e"]
            and peak > last["e"]
            and low < last["ak"]
            and crop > last["crop"]
            and hunger < last["hunger"]
        ):
            cycles.append((m, n, first, last, peak, low, crop, hunger))
    return data, a, valid, cycles


def report():
    d = read("refeed")
    rows = d["rows"]
    assert len(rows) == 9
    assert {(x["seed"], x["arm"]) for x in rows} == {
        (i, k)
        for i in [72769, 49504, 67133]
        for k in ["limited", "sweetOnly", "retained"]
    }
    lines = [
        "# 耗尽后换源与自然再饥饿",
        "",
        "按[事前条件](../../habitat/TESTS.md)分开检查换源和第二餐。首滴耗尽后能从第二处咽下，未必经历过再次饥饿。前者由[9 场各 1 小时的试验](refeed.json)验证，后者由未重置的同一成虫长时记录验证。",
        "",
        "## 液滴耗尽、营养与吞咽",
        "",
        "开发种子 375 的[短测](refeed-dev.json)不计入。三组留出初态以 40% 能量、90% 体水开始，25°C、52% 相对湿度。近端为 90 nL 或 1,500 nL，远端为 2,700 nL。液体中加入 1 M 蔗糖等效成分，另一侧另有水。无热量组保留甜味以及与有热量组一样的远端蛋白记账，去掉全部进入可用能的糖。该对照不等同特定甜味剂或完全无营养。",
        "",
        "| 种子 | 近端配方 | 首滴耗尽 s | 远端取走 nL | 远端咽下确认 s | 总咽下 nL | 最后摄入 s | 能量峰值 → 终值 | 嗉囊峰值 → 终值 nL | 耗时 s |",
        "|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    names = {"limited": "90 nL", "retained": "1,500 nL", "sweetOnly": "90 nL 无热量"}

    def fmt(q):
        return "—" if q is None else f"{q:.2f}"

    for r in rows:
        arm = r["arm"]
        t = r["trace"]
        z = r["state"]
        a = z["flies"][0]
        assert (
            z["ms"] == 3600000
            and a["alive"]
            and z["maxError"] < 1e-5
            and min(x["amount"] for x in z["stock"]) >= 0
        )
        assert max(x[0] for x in t) <= 3600.5
        peak = max(x[1] for x in t)
        crop = max(x[5] for x in t)
        total = a["foodNL"]
        far = a["intakeBySource"][1]
        assert 0 <= sum(a["intakeBySource"]) - total - a["waterNL"] + 1e-6 < 1.48
        assert abs(total - sum(x["nL"] for x in a["foodMeals"])) < 1e-5
        proof = r["secondSip"] if r["depleted"] else None
        if arm == "limited":
            assert r["depleted"] < r["secondDraw"] <= proof and total > 91 and far > 1
            assert a["e"] > 0.4 and peak > a["e"] and a["lastFood"] < 3540
        elif arm == "sweetOnly":
            assert a["fluid"]["ingestedEnergy"] == 0 and peak <= 0.4 and a["e"] < 0.4
        else:
            assert (
                z["stock"][0]["amount"] > 0
                and r["depleted"] is None
                and a["lastFood"] < 3540
                and crop > t[-1][5]
                and peak > 0.4
            )
        lines.append(
            f"| {r['seed']} | {names[arm]} | {fmt(r['depleted'])} | {far:.2f} | {fmt(proof)} | {total:.2f} | {a['lastFood']:.2f} | {peak:.1%} → {a['e']:.1%} | {150*crop:.2f} → {150*t[-1][5]:.2f} | {r['seconds']:.1f} |"
        )
    lines += [
        "",
        "每个小剂量组均在 16.13 秒耗尽 90 nL。近端耗尽时已在口内的体积另计。远端取走量和累计咽下量都超过相应基线 1 nL 后才确认。每场独立水源摄入均为零。大滴未耗尽时不能只凭总咽下量推断远端吞咽时刻，故留空。3/3 大滴组都在食物尚存时停止摄食，剩余时间仍在消化。",
        "",
        "零热量甜液组 3/3 用尽全部 2,790 nL，能量继续下降。这个量明显偏大。长时模型可以反复排空嗉囊，水分超出容量后记为外排，不模拟完整的渗透毒性和肾小管调节。原有 139 秒转运常数缺少这类液体的验证。不能据此声称复现了对无热量甜味的偏好、饮水量或正常餐量。此项通过范围限于耗尽后换源、营养记账与停止后再觅食。",
        "",
        "## 同一只成虫的餐次",
        "",
        "下面列全部同期跨昼夜开发试验。除对照外是同一起点在不同版本中的多次试跑，不是独立总体。每轮至少 1 nL，且相邻摄入段至少相隔 60 秒。仅同时记录到餐后储备上升、嗉囊减少、可用能再次下降、AKH 和饥饿神经信号回升、再次吞咽时，才计为能核实的循环。每 5 分钟一次的稀疏采样可能漏掉短餐或峰值。",
        "",
        "| 版本 | 观察 h | 有效餐次 | 可核实循环 | 终点 |",
        "|---|---:|---:|---:|---|",
    ]
    base = "development/develop-119531-"
    selected = None
    for key, name in [
        ("pilot-no-blackout", "旧夜间视觉"),
        ("early-roof", "顶板旧版"),
        ("early-dry", "睡眠旧版"),
        (base + "noFood-918e5252", "无食"),
        (base + "normal-918e5252", "首轮整合"),
        (base + "normal-a8a2a243", "分段唤醒"),
        (base + "normal-0d53399e", "身体局部水汽与自发电流"),
    ]:
        run, a, b, c = audit(key)
        if key.endswith("a8a2a243"):
            selected = c
        cause = {"energy": "能量耗竭", "water": "失水死亡", None: "到时存活"}[a["death"]]
        lines.append(
            f"| [{name}]({key}.json) | {run['state']['ms']/3600000:.2f} | {len(b)} | {len(c)} | {cause} |"
        )
    assert selected
    m, n, pre, end, peak, ak, crop, h = selected[0]
    lines += [
        "",
        f"分段唤醒版的第一餐从 {m['start']/3600:.2f} 小时开始，咽下 {m['nL']:.2f} nL。之后的样本中，能量从 {pre['e']:.1%} 升至 {peak:.1%}，再降至 {end['e']:.1%}。嗉囊从至少 {crop*150:.2f} nL 降至 {end['crop']*150:.2f} nL。AKH 从 {ak:.3f} 回升到 {end['ak']:.3f}，饥饿信号从 {h:.3f} 回到 {end['hunger']:.3f}。第二餐从 {n['start']/3600:.2f} 小时开始，实吞 {n['nL']:.2f} nL。在两餐之间没有人为移入食物。该个体最终死于失水。",
        "",
        "复现一小时组用 [2181ac7](https://github.com/MegaGimen/Cyber-Fruitfly/tree/2181ac7) 的 `node habitat/refeed.mjs`，中断后仅续跑未保存的试验。独立复核为 `python3 tools/refeed_report.py --check`。",
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    p = out / "refeed.md"
    t = report()
    if "--check" in sys.argv:
        assert t == p.read_text()
    else:
        p.write_text(t)
