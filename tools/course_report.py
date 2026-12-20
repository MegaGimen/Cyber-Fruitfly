"""First-flight drift and turn comparisons without filtering failed releases."""
from pathlib import Path
import hashlib, json, math, sys
from statistics import mean
from retinal_report import digest

root = Path(__file__).resolve().parents[1]
out = root / "results/life"
h = hashlib.sha256(digest().encode())
for k in ["course.mjs", "COURSE.md", "forage.mjs", "bearing.mjs", "loads.mjs"]:
    h.update((root / "airborne" / k).read_bytes())
d = json.loads((out / "course.json").read_bytes())
assert d["tag"] == h.hexdigest()
assert (
    d["columns"]
    == "ms x y z food air yaw rot pitch pn olf steering compass sat turn torque wing support".split()
)
keys = [(s, q) for s in [622081, 687109] for q in [1, -1]]
names = dict(
    original="完整",
    noContrast="解除对罗盘的压制",
    both="断双侧嗅觉转向两路",
    olfA="断 A",
    olfB="断 B",
    PFNa="断 PFNa",
    EPG="断 EPG",
    PFL3="断 PFL3",
    haltere="断平衡棒",
    sum="去掉合成处嗅觉差",
)
assert d["plan"] == [dict(seed=s, side=q, arm=a) for s, q in keys for a in names]
ref = {
    (r["seed"], r["side"]): r
    for r in json.loads((out / "air-odor.json").read_bytes())["records"]
    if r["arm"] == "history"
}
rows = {}
for j, r in enumerate(d["records"]):
    k = d["plan"][j]
    assert k == {v: r[v] for v in k}
    s, q, a = r["seed"], r["side"], r["arm"]
    y = r["rows"]
    assert y[-1][0] == 10000 and all(
        len(x) == 18 and all(map(math.isfinite, x)) for x in y
    )
    assert (
        r["error"] < 1e-5
        and 0 <= r["wall"] <= r["ms"] <= 10000
        and min(r["turn"], r["wing"]) >= 0
    )
    assert all(0 < v[0] - u[0] <= 140 for u, v in zip(y, y[1:]))
    if a == "original":
        assert [x[:5] for x in y] == [x[:5] for x in ref[s, q]["rows"]]
    rows[s, q, a] = r
print("Verified", len(rows))
if "--partial" in sys.argv:
    sys.exit()
assert len(rows) == 40
lines = [
    "# 离地后的偏航和逆风位移",
    "",
    "[登记方案](../../airborne/COURSE.md) · [40 条轨迹](course.json) · [起飞与气味](air-odor.md)",
    "",
    "同两个开发起点和左右两侧，每次重新释放十秒。完整组已在启动通路撤下气味历史抑制，保留两触角间的气味差及正常的罗盘输入。飞行段内对绝对偏航速度积分，再除以一圈。交替左右摆动也会累计，因此不等于实际沿同一方向绕圈的次数。上风为正，下风为负。信号为开始两秒的采样均值，含起飞前的部分。",
    "",
    "| 处理 | 起飞 | 平均空中 s | 偏航圈当量 | 平均逆风 mm | 空中到远面 | 同时改善 |",
    "|---|---:|---:|---:|---:|---:|---:|",
]
more = [
    "",
    "| 种子 | 侧 | 处理 | 首次落地 s | 空中 s | 偏航圈当量 | 逆风 mm | 触边 s | 翼接触量 | 双侧嗅觉差信号绝对值 | 罗盘信号绝对值 |",
    "|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for a, name in names.items():
    g = [rows[s, q, a] for s, q in keys]
    ok = 0
    for (s, q), r in zip(keys, g, strict=True):
        b = rows[s, q, "original"]
        ok += r["ms"] > 0 and r["turn"] < b["turn"] and r["up"] > b["up"]
        v = next((e["touch"] for e in r["events"] if e["touch"] is not None), None)
        val = lambda i: mean(abs(x[i]) for x in r["rows"] if x[0] <= 2000)
        more.append(
            f"| {s} | {q} | {name} | {v if v is not None else '—'} | {r['ms']/1000:.2f} | {r['turn']/math.tau:.2f} | {r['up']:.2f} | {r['wall']/1000:.2f} | {r['wing']:.2f} | {val(13):.3f} | {val(12):.3f} |"
        )
    avg = lambda key: mean(r[key] for r in g)
    lines.append(
        f"| {name} | {sum(r['ms']>0 for r in g)} | {avg('ms')/1000:.2f} | {avg('turn')/math.tau:.2f} | {avg('up'):.2f} | {sum(r['far'] is not None for r in g)} | {ok if a!='original'else '—'} |"
    )
lines += [
    "",
    "同时改善要求仍有确认的飞行、偏航总量减少且逆风位移增加。飞行时间可能不同，不能只凭偏航减少断定控制更好。到远面只依据位置，不作为无碰或吞咽证据。关闭两路会同时影响侧角传入，去掉合成处嗅觉差保留其余投射。",
    *more,
]
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / "course.md").read_text() == text
else:
    (out / "course.md").write_text(text)
