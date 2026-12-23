"""Use a head-to-tip ratio, not a fitted behavior or a fictitious measured joint angle."""
from bristle_displacement import base, destination, save
from pathlib import Path
import statistics, math, struct, json, hashlib, os
from itertools import groupby
from PIL import Image
from urllib.request import urlopen


def measure():
    path = Path(os.environ.get("CYBER_PROBOSCIS", "/tmp/cyber-proboscis")) / "big9.jpg"
    src = json.load(open(base / "results/unified/sap/joints.json"))["sources"]["9"]
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(urlopen(src["url"], timeout=60).read())
    assert hashlib.sha256(path.read_bytes()).hexdigest() == src["sha"]
    im = Image.open(path)
    assert im.size == (3279, 4428)
    im.draft("L", im.size)
    im.load()
    scale = im.width / 728
    ticks = []
    for y in [591.5, 621.6, 652, 682.2, 712.5, 742.9]:
        good = []
        for j in range(round((y - 1) * scale), round((y + 1) * scale)):
            a = round(33 * scale)
            b = round(38 * scale)
            if sum(int(v < 100) for v in im.crop((a, j, b, j + 1)).tobytes()) >= 11:
                good.append(j)
        assert good
        ticks.append(statistics.mean(good) / scale)
    unit = (ticks[-1] - ticks[0]) / 0.5
    assert all(abs(ticks[j] - ticks[0] - unit * 0.1 * j) < 0.5 for j in range(6))

    def bar(x):
        hit = []
        for j in range(round(623 * scale), round(703 * scale)):
            a, b = round((x - 8) * scale), round((x + 8) * scale)
            z = im.crop((a, j, b, j + 1)).tobytes()
            for black, v in groupby(z, lambda q: q < 94):
                width = len(list(v))
                if (
                    black
                    and 61 <= width <= 68
                    and abs((a + width / 2) / scale - x) < 0.85
                ):
                    hit.append(j)
                a += width
        if not hit:
            return None
        clusters = []
        for y in hit:
            if not clusters or y - clusters[-1][-1] > 1:
                clusters.append([])
            clusters[-1].append(y)
        cc = [u for u in clusters if len(u) >= 5]
        if not cc:
            return None
        assert len(cc) == 1
        y = statistics.mean(cc[0]) / scale
        return [round(y, 4), round(1 + (ticks[3] - y) / unit, 6)]

    bars = list(map(bar, [61.9, 79, 96.6, 114]))
    print("bars", bars, flush=True)
    assert bars[2] and bars[3]
    im.close()
    # Numbers on bars in Fig 9F--I correspond to 16 flies in each column.
    # Check the six listed genotypes of interest against the bar heights.
    return dict(
        src=src,
        ticks=ticks,
        bars=bars,
        scoreN=16,
        activation={"MN6": [16, 1], "MN7": [16, 16]},
        silencing={"MN6": [1, 16], "MN7": [16, 3]},
    )


def rotate(p, q):
    w, x, y, z = q
    a, b, c = p
    s, t, u = 2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)
    return [
        a + w * s + y * u - z * t,
        b + w * t + z * s - x * u,
        c + w * u + x * t - y * s,
    ]


def translate(a, b):
    return [x + y * 10 for x, y in zip(a, b)]


def hull(points):
    p = sorted(set(points))

    def side(data):
        h = []
        for x, y in data:
            while len(h) > 1:
                a, b = h[-2]
                c, d = h[-1]
                if (c - a) * (y - b) > (d - b) * (x - a):
                    break
                h.pop()
            h.append((x, y))
        return h[:-1]

    return side(p) + side(reversed(p))


def calibrate(ref):
    folder = base / "fly-brain/public/body"
    head = json.load(open(folder / "fly_visual.json"))
    data = (folder / "fly_visual.bin").read_bytes()
    robot = json.load(open(base / "labella/geometry.json"))
    joints = robot["joints"]

    def axis(point):
        x, y, z = rotate(point, joints["head"][2])
        return (x, z)

    back = []
    for r in head["parts"]:
        if r["body"] != "head":
            continue
        for i in range(r["vCount"]):
            v = struct.unpack_from("<fff", data, r["vOff"] + 12 * i)
            a = axis([10 * t for t in v])
            if a[0] < 0:
                back.append(a)
    back = hull(back)
    lip = []
    for side in robot["ends"]:
        name = side["name"]
        parent, t, q, _ = joints[name]
        assert parent == "haustellum"
        lip.append(([rotate(p, q) for p in side["points"]], t))

    def distance(rad):
        qq = [math.cos(rad / 2), math.sin(rad / 2), 0, 0]
        reach = []
        for points, pos in lip:
            projected = []
            for p in points:
                point = translate(rotate(p, qq), pos)
                for label in ["haustellum", "rostrum"]:
                    parent, t, q, _ = joints[label]
                    point = translate(rotate(point, q), t)
                projected.append(axis(point))
            reach.append(
                max(
                    (a - x) ** 2 + (b - y) ** 2
                    for x, y in hull(projected)
                    for a, b in back
                )
                ** 0.5
            )
        return reach

    start = max(distance(0))

    def value(theta):
        return max(distance(theta)) / start

    series = [[v, round(value(math.radians(v)), 6)] for v in range(-90, 91, 5)]
    print("sample", series[::4], flush=True)
    solutions = []
    for direction in [-1, 1]:
        low = 0
        for k in range(1, 91):
            high = math.radians(k) * direction
            if value(high) >= ref:
                for j in range(39):
                    middle = (low + high) / 2
                    if value(middle) < ref:
                        low = middle
                    else:
                        high = middle
                solutions.append(high)
                break
            low = high
    return {
        "back": back,
        "series": series,
        "ratio": ref,
        "rest": distance(0),
        "angles": solutions,
        "sampled": [[a, distance(a)] for a in solutions],
    }


def main():
    measured = measure()
    # The published ratio is defined relative to the prestimulus frame of
    # the same individual. Do not divide a second time by the other controls.
    measured["morphometry"] = calibrate(measured["bars"][2][1])
    angles = measured["morphometry"]["angles"]
    save(destination / "motor.json", measured)
    print("solutions", angles)
    assert (
        not angles
    ), "the original neutral geometry now reaches the target independently"


if __name__ == "__main__":
    main()
