"""Check additional night challenges against finished, public trajectories."""
from pathlib import Path
import json, sys, math

root = Path(__file__).resolve().parents[1]
path = root / "results/night/round1"
read = lambda f: json.loads(f.read_bytes())
lock = read(root / "night/freeze.json")
data = read(path / "matched.json")
cases = [("1-03-normal", 16), ("2-01-normal", 40), ("3-02-normal", 42)]
arms = ["historical", "intact", "noCoupling", "light"]
names = ["原版本", "维持调制", "断开调制", "从起点照亮"]
assert lock["tag"] == data["tag"] and lock["hashes"]["revision"] == data["revision"]
assert (
    data["seconds"] == 300
    and [tuple(k) for k in data["tests"]] == cases
    and data["arms"] == arms
)
assert len(data["rows"]) == 12
out = [
    "# 同一暗处状态下的补充干预",
    "",
    "[复核条件](../../../night/VALIDATION.md) · [五分钟实测数据](matched.json) · [脚本](../../../night/challenge.mjs) · [短时回归与独立复测](README.md)",
    "",
    "每个时段从原版存下的同一身体和神经状态开始，分别运行 300 秒。第一个条件不改变任何输入。其余条件为冻结的低照度分支、仅断开其中的触角维持调制，以及保留此分支并在开始时从外部照亮。新增传感器从静息开始。选择这三个时段时已知道原版曾反复短跳，不能用来推断一个昼夜的起飞频率。",
    "",
    "| 原始个体 | 时刻 h | 条件 | 清醒 s | 触边 s | 已确认振翅 s | 起飞 | 接地 | 短段 | 伸足 | 伸足并减速 | 最高末速 mm/s |",
    "|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
stats = {}
for i, (key, hour) in enumerate(cases):
    d = read(root / "results/cohort" / (key + ".json"))
    assert (
        d["id"] == key
        and d["revision"] == data["revision"]
        and d["status"] == "finished"
    )
    stats[key] = {}
    for j, arm in enumerate(arms):
        x = data["rows"][4 * i + j]
        assert x["id"] == key and x["start"] == 3600000 * hour and x["arm"] == arm
        assert (
            x["first"] == d["trace"][12 * hour]
            and x["last"]["second"] == hour * 3600 + 300
        )
        assert x["error"] < 1e-5 and x["cpu"] > 0 and x["wall"] > 0
        assert x["dark"] == (0 if arm == "light" else 300000)
        if not j:
            assert x["last"] == d["trace"][12 * hour + 1]
        assert x["last"]["light"] == int(arm == "light")
        assert all(0 <= x[k] <= 300000 for k in ("awake", "wing", "ceil", "contact"))
        assert all(len(y) == 13 and all(map(math.isfinite, y)) for y in x["readings"])
        assert all(
            a[0] < b[0] and a[9] <= b[9] and a[10] <= b[10]
            for a, b in zip(x["readings"], x["readings"][1:])
        )
        e = x["events"]
        flights = len(e)
        z = [b for b in e if b["touch"] != None]
        for a in z:
            assert a["impulse"] > 0 and a["touch"] > a["start"]
            assert a["extension"] == bool(
                a["firstReach"] != None
                and a["firstReach"] < a["touch"]
                and a["touchReach"] > 0.025
            )
            assert a["slowing"] == (
                a["peakDown"] > 1 and a["impact"] < 0.9 * a["peakDown"]
            )
        assert len(z) <= flights <= len(z) + 1
        t = dict(
            sustained=flights,
            landings=len(z),
            legs=sum(a["extension"] for a in z),
            slowing=sum(a["slowing"] for a in z),
            resolved=sum(a["extension"] * a["slowing"] for a in z),
        )
        for k, n in t.items():
            assert (
                x["last"]["flies"][0]["motor"][k] - x["first"]["flies"][0]["motor"][k]
                == n
            )
        short = sum(a["touch"] - a["start"] <= 0.100001 for a in z)
        peak = max((a["impact"] for a in z), default=None)
        t.update(short=short, peak=peak, awakeMS=x["awake"], contactMS=x["contact"])
        stats[key][arm] = t
        v = "—" if peak == None else f"{peak:.2f}"
        out.append(
            f"| [{key}](../../cohort/{key}.json) | {hour} | {names[j]} | {x['awake']/1000:.2f} | {x['contact']/1000:.2f} | {x['wing']/1000:.2f} | {flights} | {len(z)} | {short} | {t['legs']} | {t['resolved']} | {v} |"
        )
out += [
    "",
    "每段的原版复算都与下一条完整五分钟采样逐字段相同。清醒按唤醒读数超过 0.5 计，触边是本体接触时间，振翅时间只计离地已满足动力标准之后。短段指首次离地到接地不超过 100 ms。末尾仍在飞行的个体不会计为落地。照明也能改变唤醒和后续接触，不能当作只改变某一视觉神经元。",
    "",
    "复核用 `python3 tools/night_matched.py --check`。脚本默认用零时刻的参数重建相同状态，运行条件见[复核方法](../../../night/VALIDATION.md)。",
]
for name, text in [
    ("matched.md", "\n".join(out) + "\n"),
    ("matched-summary.json", json.dumps(stats, indent=2) + "\n"),
]:
    if "--check" in sys.argv:
        assert (path / name).read_text() == text
    else:
        (path / name).write_text(text)
print("Verified 3 matched checkpoint challenges and all 12 responses")
