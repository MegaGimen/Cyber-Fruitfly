"""Fit a sagittal joint to an independent length ratio and a tracked optical direction."""
from bristle_joint import base, destination, save, rotate, translate
from bristle_displacement import tmp
from urllib.request import urlopen
import json, hashlib, math, subprocess, statistics as st, cmath, sys


def capture():
    tmp.mkdir(parents=True, exist_ok=True)
    p = tmp / "reach19.mp4"
    src = (
        "https://pmc-oa-opendata.s3.amazonaws.com/PMC7316511.1/elife-54978-video19.mp4"
    )
    if not p.is_file():
        p.write_bytes(urlopen(src, timeout=60).read())
    sha = hashlib.sha256(p.read_bytes()).hexdigest()
    assert sha == "23f73470964833a8e4d35e0e440b06a47e5ab068777c6a8cef0af64d7a59c28d"
    rest = [90, 110, 135, 140, 160]
    active = [240, 250, 260, 275, 290, 330]
    test = [180, 190, 200, 210, 220, 230, 340, 350, 360, 370]
    clock = sorted(rest + active + test)
    filt = "select='" + "+".join(f"eq(n,{j})" for j in clock) + "',format=gray"
    cmd = [
        "ffmpeg",
        "-nostdin",
        "-v",
        "error",
        "-threads",
        "1",
        "-i",
        str(p),
        "-filter_threads",
        "1",
        "-vf",
        filt,
        "-threads",
        "1",
        "-vsync",
        "0",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "gray",
        "-",
    ]
    rows = []
    with subprocess.Popen(cmd, stdout=subprocess.PIPE) as proc:
        for k in clock:
            buf = proc.stdout.read(424 * 304)
            assert len(buf) == 424 * 304

            # Bright patch on the posterior lower lobe, i.e., an optical marker,
            # not an anatomical correspondence to an individual bristle.
            def track(x0, x1, y0, y1, n):
                pixels = sorted(
                    (
                        (buf[y * 424 + x], x, y)
                        for y in range(y0, y1)
                        for x in range(x0, x1)
                    ),
                    reverse=True,
                )
                return [round(st.mean(x), 5) for x in zip(*pixels[:n])]

            rows.append(
                [
                    k,
                    track(279, 301, 109, 126, 9),
                    track(300, 315, 83, 92, 9),
                    track(279, 301, 109, 126, 5),
                    track(279, 301, 109, 126, 17),
                ]
            )
        assert proc.stdout.read() == b"" and proc.wait() == 0
    return {
        "url": src,
        "sha": sha,
        "before": rest,
        "active": active,
        "hold": test,
        "frames": rows,
    }


def locus():
    robot = json.loads((base / "labella/geometry.json").read_text())
    joints = robot["joints"]
    distal = []
    for g in robot["ends"]:
        p = g["points"]
        i = max(range(len(p)), key=lambda k: math.hypot(*p[k]))
        distal.append(i)

    def point(k, angle):
        g = robot["ends"][k]
        p = g["points"][distal[k]]
        parent, offset, q, _ = joints[g["name"]]
        assert parent == "haustellum"
        pos = translate(
            rotate(rotate(p, q), [math.cos(angle / 2), math.sin(angle / 2), 0, 0]),
            offset,
        )
        for label in ["haustellum", "rostrum"]:
            parent, t, rotation, _ = joints[label]
            pos = translate(rotate(pos, rotation), t)
        x, _, z = rotate(pos, joints["head"][2])
        return complex(x, -z)

    def mid(rad):
        return (point(0, rad) + point(1, rad)) / 2

    origin = (mid(0) + mid(math.pi)) / 2
    a = mid(0) - origin
    b = mid(math.pi / 2) - origin
    assert (
        max(
            abs(mid(t) - origin - a * math.cos(t) - b * math.sin(t)) for t in (1, -1, 2)
        )
        < 1e-9
    )
    return origin, a, b, distal


def solve(reach, turn):
    origin, a, b, distal = locus()
    posterior = [complex(x, -y) for x, y in reach["morphometry"]["back"]]
    scale = cmath.rect(reach["morphometry"]["ratio"], turn)

    def put(t):
        return origin + a * math.cos(t) + b * math.sin(t)

    def project(p):
        s = p - origin
        return complex((s / b).imag / (a / b).imag, (s / a).imag / (b / a).imag)

    def delta(t):
        return cmath.phase(cmath.exp(1j * t))

    candidates = []
    for anchor in posterior:

        def target(t):
            return project(anchor + (put(t) - anchor) * scale)

        def e(t):
            return abs(target(t)) - 1

        left = -math.pi
        for j in range(-179, 181):
            right = math.radians(j)
            if e(left) * e(right) < 0:
                lo, hi = left, right
                for _ in range(42):
                    mid = (lo + hi) / 2
                    if e(lo) * e(mid) < 0:
                        hi = mid
                    else:
                        lo = mid
                r = (lo + hi) / 2
                on = cmath.phase(target(r))
                shift = delta(on - r)
                z0, z1 = put(r), put(on)
                if max(abs(v - z0) for v in posterior) - abs(anchor - z0) > 1e-8:
                    left = right
                    continue
                if (z1 - z0).real <= 0 or abs(shift) > math.pi / 2:
                    left = right
                    continue
                ratio = (z1 - anchor) / (z0 - anchor)
                assert abs(ratio - scale) < 1e-8
                vec = lambda z: [round(z.real, 8), round(z.imag, 8)]
                # Figure 9A places the tip posterior and ventral to its pivot.
                # The other inverse solution points back into the head.
                consistent = (
                    z0.real < origin.real
                    and z0.imag > origin.imag
                    and z1.imag > origin.imag
                    and z1.real > z0.real
                )
                candidates.append(
                    dict(
                        posteroventral=consistent,
                        rest=r,
                        change=shift,
                        degrees=[math.degrees(r), math.degrees(on)],
                        base=vec(anchor),
                        before=vec(z0),
                        active=vec(z1),
                        v=vec(ratio),
                        ratio=abs(ratio),
                        turn=cmath.phase(ratio),
                    )
                )
            left = right
    return sorted(candidates, key=lambda q: abs(q["change"]))


def main():
    body = json.loads((destination / "motor.json").read_text())
    clip = capture()

    def track(label, k):
        points = [
            complex(row[k][1], row[k][2])
            for row in clip["frames"]
            if row[0] in clip[label]
        ]
        return complex(
            st.median(x.real for x in points), st.median(x.imag for x in points)
        )

    tests = []
    # Posterodorsal head edge estimated on frame 90. Vary the landmark by
    # four pixels in both directions, independently of the saliency window.
    for k in [1, 3, 4]:
        for dx, dy in [(0, 0), (-4, -4), (-4, 4), (4, -4), (4, 4)]:
            rear = complex(257 + dx, 39 + dy)
            z0, z1 = track("before", k) - rear, track("active", k) - rear
            angle = cmath.phase(z1 / z0)
            tests.append(
                {
                    "pixels": [9, 5, 17][[1, 3, 4].index(k)],
                    "rear": [rear.real, rear.imag],
                    "ratio": abs(z1 / z0),
                    "turn": angle,
                    "fits": solve(body, angle),
                }
            )
    print(
        [
            (
                r["pixels"],
                r["rear"],
                round(r["ratio"], 4),
                round(r["turn"], 3),
                [
                    (round(y["degrees"][0], 2), round(y["degrees"][1], 2))
                    for y in r["fits"]
                ],
            )
            for r in tests[:5]
        ],
        flush=True,
    )
    assert tests[0]["fits"]
    selected = [[z for z in t["fits"] if z["posteroventral"]] for t in tests]
    assert all(len(row) == 1 for row in selected)
    choice = selected[0][0]
    print(
        "anatomical solution",
        choice["degrees"],
        "angular change",
        math.degrees(choice["change"]),
    )
    print(
        "sensitivity",
        min(math.degrees(x[0]["change"]) for x in selected),
        max(math.degrees(x[0]["change"]) for x in selected),
    )
    anchors = [track(label, 2) for label in ("before", "active")]
    report = {
        "movie": clip,
        "distal": locus()[3],
        "headMarkerTravelPx": abs(anchors[1] - anchors[0]),
        "sensitivity": tests,
        "selected": choice,
    }
    save(destination / "pose.json", report)
    save(base / "bristle/angle.json", {k: choice[k] for k in ("rest", "change")})


if __name__ == "__main__":
    main()
