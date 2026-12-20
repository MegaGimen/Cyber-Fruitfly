"""Separate a model-imposed food penalty from loss of the odor stimulus."""
from pathlib import Path
import hashlib, json, sys, math
from statistics import mean
from retinal_report import digest

root = Path(__file__).resolve().parents[1]
out = root / "results/life"
h = hashlib.sha256(digest().encode())
for k in ["odor.mjs", "ODOR.md", "bearing.mjs", "food.mjs"]:
    h.update((root / "airborne" / k).read_bytes())
d = json.loads((out / "air-odor.json").read_bytes())
assert d["tag"] == h.hexdigest()
names = dict(
    intact="完整",
    odorless="无果香",
    history="撤下历史",
    local="撤下整项",
    noOA="再断 OA",
    noStart="再断启动募集",
)
keys = [(s, q) for s in [622081, 687109] for q in [1, -1]]
assert d["plan"] == [dict(seed=k, side=q, arm=n) for k, q in keys for n in names]
old = {
    (x["seed"], x["side"], x["arm"]): x
    for x in json.loads((out / "air-food.json").read_bytes())["records"]
}
assert (
    d["columns"]
    == "ms x y z food pn hunger history janu evidence oa drive upper jump flights".split()
)
rows = {}
verified = 0
lines = [
    "# 觅食信号怎样影响离地",
    "",
    "[事前假设](../../airborne/ODOR.md) · [24 个窗口](air-odor.json) · [75 秒场景](air-food.md)",
    "",
    "保留果香时的两项干预只作用于起飞募集。撤下历史仅去掉该支路的气味历史影响，撤下整项还去掉湿度相关寻水和瞬时觅食输入的人工抑制。另两组在撤下整项的基础上分别关闭 OA 或启动募集。其他嗅觉输入保留。",
    "",
    "| 种子 | 侧 | 处理 | 初次离地 s | 起飞数 | PN | 气味历史 | 启动证据 | OA | 下行募集 | 展翼 | 起跳 | 起飞前 OA |",
    "|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for j, r in enumerate(d["records"]):
    assert {k: r[k] for k in d["plan"][j]} == d["plan"][j]
    seed, side, arm = r["seed"], r["side"], r["arm"]
    k = seed, side, arm
    trace = r["rows"]
    assert (
        r["error"] < 1e-5
        and r["final"]["second"] == 10
        and r["final"]["flies"][0]["alive"]
    )
    assert all(len(x) == 15 and all(map(math.isfinite, x)) for x in trace)
    assert trace[-1][0] == 10000 and all(
        u[0] < v[0] and u[-1] <= v[-1] for u, v in zip(trace, trace[1:])
    )
    flown = trace[-1][-1]
    assert flown == r["final"]["flies"][0]["motor"]["sustained"] and bool(flown) == (
        r["first"] is not None
    )
    if arm == "noOA":
        assert all(z[10] == 0 for z in trace)
    if arm == "noStart":
        assert all(z[11] == 0 for z in trace)
    if k in old:
        expected = {x[0]: x for x in old[k]["rows"]}
        for x in trace:
            y = expected[x[0]]
            assert x[:4] == y[:4] and x[4] == y[8]
        verified += 1
    early = [x for x in trace if x[0] <= 2000]
    before = [x for x in trace if r["first"] is not None and x[0] < r["first"] * 1000]
    e = " | ".join(f"{mean(x[i]for x in early):.4f}" for i in [5, 7, 9, 10, 11, 12, 13])
    last = "—" if not before else f"{before[-1][10]:.4f}"
    t = "—" if r["first"] is None else f"{r['first']:.2f}"
    lines.append(f"| {seed} | {side} | {names[arm]} | {t} | {flown} | {e} | {last} |")
    rows[k] = bool(flown)
print("Matched", verified, "baseline windows", len(rows), "trials")
if "--partial" in sys.argv:
    sys.exit()
assert verified == 8 and len(rows) == 24
wins = reverse = 0
for seed, side in keys:
    a, b, c, e, f, g = (rows[seed, side, k] for k in names)
    wins += not a and e and not f and not g
    reverse += a and not e
lines += [
    "",
    "信号列为起始两秒的采样均值。最后一列为确认的首次离地开始前最后一帧 OA。所有数值均是模型量。完整和无果香两组的 8 个窗口逐个核对了长轨迹中的位置和摄入。",
    "",
    f"符合起飞与两项阻断条件 {wins}/4，原本离地但撤下抑制后不再离地 {reverse}/4。各组起飞场数如下。",
    "",
]
for k, v in names.items():
    lines.append(f"- {v} {sum(rows[s,q,k] for s,q in keys)}/4")
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "air-odor.md").read_text() == text
else:
    (out / "air-odor.md").write_text(text)
