"""Check forked tactile trials against the unmodified 48-hour trajectories."""
from pathlib import Path
import hashlib, json, math, sys

root = Path(__file__).resolve().parents[1]
out = root / "results/night"
digest = hashlib.sha256()
for name in ["contact.mjs", "new_contacts.mjs", "REPEAT.md"]:
    digest.update((root / "dimming" / name).read_bytes())
names = dict(
    revert="原始", antenna="触角", both="触角及前足", noTLA="触角、断 TLA", noMDN="触角、断 MDN"
)
settings = dict(
    revert=dict(disabled=True),
    antenna=dict(noLeg=True),
    both={},
    noTLA=dict(noLeg=True, cut=dict(TLA=True)),
    noMDN=dict(noLeg=True, cut=dict(MDN=True)),
)
lines = [
    "# 独立时段的前部接触试验",
    "",
    "[预先登记的条件](../../dimming/REPEAT.md) · [原始长时轨迹](floor1/days/) · [开发窗口](front-touch.md)",
    "",
    "同一只的两个时刻分别观察 300 秒。五种处理从同一存档开始。触角和前足使用前部刚毛的感觉代理。起飞数不含窗口开始前已经离地的飞行。末能量是模型的无量纲储备。",
    "",
    "| 个体及小时 | 处理 | 触壁 s | 起飞 | 接地 | 伸足兼减速 | 食物 nL | 水 nL | 末能量 | 睡眠 s |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|",
]
wins = []
losses = []
other = []
missing = []
pending = []
checked = []
for i in [2, 3]:
    key = f"{i}-12-normal"
    fn = out / f"floor1/days/{key}.json"
    run = json.loads(fn.read_bytes()) if fn.exists() else None
    for hour in [16, 39]:
        label = f"{i} 号 {hour} h"
        start = hour * 3600
        raw = out / f"front-{key}-{hour}.json"
        if run and run["ms"] <= start * 1000:
            assert not run["final"]["flies"][0]["alive"] and not raw.exists()
            missing.append(label)
            continue
        if not raw.exists():
            pending.append(label)
            continue
        record = json.loads(raw.read_bytes())
        assert (
            record["version"] == digest.hexdigest()
            and record["id"] == key
            and record["hour"] == hour
            and record["arms"] == settings
        )
        rows = record["rows"]
        assert [r["arm"] for r in rows] == list(names)[: len(rows)]
        if run:
            assert record["tag"] == run["hash"]
            trace = {t["second"]: t for t in run["book"]["trace"]}
            assert (
                trace[start] == rows[0]["init"]
                and trace[rows[0]["finish"]["second"]] == rows[0]["finish"]
            )
            checked.append(label)
        elif "--complete" in sys.argv:
            raise ValueError("Missing original trajectory " + label)
        scores = {}
        for row in rows:
            arm = row["arm"]
            assert row["init"] == rows[0]["init"] and row["init"]["second"] == start
            a = row["init"]["flies"][0]
            b = row["finish"]["flies"][0]
            elapsed = (row["finish"]["second"] - start) * 1000
            assert (
                elapsed == 300000 or (not b["alive"] and 0 < elapsed < 300000)
            ) and row["error"] < 1e-5
            assert 0 <= row["air"] <= elapsed and 0 <= row["wall"] <= elapsed
            m = row["meter"]
            assert 0 <= m["changed"] <= m["either"] <= elapsed
            assert (
                max(m["foreleg"], m["antenna"])
                <= m["either"]
                <= m["foreleg"] + m["antenna"]
            )
            if arm != "both":
                assert not m["foreleg"]
            if arm == "revert":
                assert not m["antenna"]
            path = row["path"]
            assert len(path) == int(elapsed // 1000)
            for j, v in enumerate(path):
                assert (
                    len(v) == 11
                    and all(map(math.isfinite, v))
                    and v[0] == (start + j + 1) * 1000
                )
                if j:
                    assert all(v[n] >= path[j - 1][n] for n in range(6, 11))
            if elapsed == 300000:
                for j, k in enumerate(
                    ["x", "y", "z", "e", "w", "consumed", "drank"], 1
                ):
                    assert abs(path[-1][j] - b[k]) < 1e-7, k
                assert path[-1][-1] == m["changed"]
            diff = lambda k: b["motor"][k] - a["motor"][k]
            events = [v for v in row["events"] if v["touch"] is not None]
            assert diff("sustained") == len(row["events"]) - row["carry"] and diff(
                "landings"
            ) == len(events)
            assert diff("resolved") == sum(
                bool(v["extension"] and v["slowing"]) for v in events
            )
            food = b["consumed"] - a["consumed"]
            water = b["drank"] - a["drank"]
            assert min(food, water) >= 0
            scores[arm] = (food, b["e"])
            lines.append(
                f"| [{label}]({raw.name}) | {names[arm]} | {row['wall']/1000:.2f} | {diff('sustained')} | {diff('landings')} | {diff('resolved')} | {food:.3f} | {water:.3f} | {b['e']:.5f} | {b['slept']-a['slept']:.2f} |"
            )
        if len(rows) != len(names):
            pending.append(label)
            continue
        f, e = scores["revert"]
        g, h = scores["antenna"]
        group = (
            wins
            if f == 0 and g > 1 and h > e
            else losses
            if g == 0 and f > 1 and e > h
            else other
        )
        group.append(label)
if "--complete" in sys.argv:
    assert not pending and len(checked) + len(missing) == 4
lines += ["", "只有原始组没有吃、仅补触角后实际摄食超过 1 nL 且末能量提高才算正向。反向按交换两组计算。两种方向的所有摄入和能量差异均见上表。"]
for title, items in [
    ("正向", wins),
    ("反向", losses),
    ("其余完整配对", other),
    ("此前已死亡", missing),
    ("待完成", pending),
    ("已与原轨迹核对初末态", checked),
]:
    lines += [
        "",
        f"{title} {len(items)} 项" + ("，" + "、".join(items) if items else "") + "。",
    ]
text = "\n".join(lines) + "\n"
target = out / "front-repeat.md"
if "--check" in sys.argv:
    assert target.read_text() == text
elif "--dry" not in sys.argv:
    target.write_text(text)
print("\n".join(lines[-12:]))
