"""Bound unidentified flight substrates by conservation, not attribution."""
import hashlib, json, sys, math
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / "results/night"
h = hashlib.sha256()
for k in ["PLAN.md", "audit.mjs", "../night/extended.mjs", "../wake/registration.json"]:
    h.update((root / "substrate" / k).read_bytes())
d = json.loads((out / "substrate.json").read_bytes())
assert d["version"] == h.hexdigest() and d["accounts"] == [
    "basal",
    "walking",
    "stroke",
    "lipidUsed",
    "glycogenUsed",
    "glucoseUsed",
]
plan = [(i, t) for i in (1, 2, 3) for t in ([16, 39, 40] if i == 1 else [16, 39])]
if "--partial" not in sys.argv:
    assert len(d["rows"]) == 7
lines = [
    "# 振翅开销由什么储备承担",
    "",
    "[核查口径](../../substrate/PLAN.md) · [七个窗口和原始账目](substrate.json) · [现有支出方程](../../endocrine/reserves.mjs)",
    "",
    "每段 300 秒，按满储备 4.1 J 换算为 mJ。振翅由原有支出减去基础和行走能耗取得，包括尚未离地的振翅。空中秒数只计起飞确认后的空中状态。糖类包含模型中的游离糖和糖原。这里只核查模拟收支，不能当作活体燃料测量。",
    "",
    "| 个体 | 时间 h | 新离地 | 空中 s | 基础及行走 | 振翅 | 糖类支出 | 脂质支出 | 窗口下限 | 逐步下限 | 逐步上限 | 最小身体能力 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for j, r in enumerate(d["rows"]):
    i, t = plan[j]
    assert r["id"] == f"{i}-12-normal" and t == r["hour"]
    base = json.loads((out / "floor1/days" / (r["id"] + ".json")).read_bytes())
    assert r["tag"] == base["hash"]
    trace = {z["second"]: z for z in base["book"]["trace"]}
    assert r["init"] == trace[t * 3600] and r["finish"] == trace[t * 3600 + 300]
    a = r["init"]["flies"][0]
    b = r["finish"]["flies"][0]
    assert r["maxImbalance"] < 1e-10 and r["steps"] > 0 and 0 <= r["wingTime"] <= 300000
    v = r["readings"]
    assert all(
        len(x) == 15 and all(map(math.isfinite, x)) and abs(sum(x[1:4]) - x[4]) < 1e-6
        for x in v
    )
    assert v[-1][0] == t * 3600000 + 300000 and v[-1][-6:] == r["after"]
    assert all(x[0] < y[0] and x[7] <= y[7] and x[8] <= y[8] for x, y in zip(v, v[1:]))
    basal, walk, stroke, fat, gly, sugar = [
        (x - y) * 4100 for x, y in zip(r["after"], r["before"], strict=True)
    ]
    low = max(0, stroke - gly - sugar)
    minimum = 4100 * r["minimum"]
    upper = r["surplus"] * 4100
    assert (
        abs(basal + walk + stroke - fat - gly - sugar) < 1e-6
        and low <= minimum + 1e-6
        and minimum <= upper + 1e-6
        and upper <= min(fat, stroke) + 1e-6
    )
    starts = b["motor"]["sustained"] - a["motor"]["sustained"]
    lines.append(
        f"| {i} | {t} | {starts} | {r['wingTime']/1000:.2f} | {basal+walk:.2f} | {stroke:.2f} | {gly+sugar:.2f} | {fat:.2f} | {low:.2f} | {minimum:.2f} | {upper:.2f} | {r['capacity']:.3f} |"
    )
lines += [
    "",
    "窗口下限为整个时段的振翅支出减糖类支出的正部。逐步下限对每一步做同样的运算再加总。逐步上限取每一步脂质和振翅支出中较小者再加总。上下限只表示在现有账目中给翼肌分配脂质的可能范围，没有考虑组织间底物转化、ATP 缓冲或飞行前积累。身体能力是当前模型的输出，不代表实测肌力。",
]
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "substrate.md").read_text() == text
elif "--partial" not in sys.argv:
    (out / "substrate.md").write_text(text)
print("Verified", len(d["rows"]), "fuel windows")
