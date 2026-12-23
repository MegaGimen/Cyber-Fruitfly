"""Read the two joint markers and separate repeated slow-motion frames.
Only the moving landmarks and public body geometry are exported.
"""
from pathlib import Path
import json, sys, os, subprocess, hashlib, math, statistics, requests
import numpy as np, cv2

root = Path(__file__).resolve().parents[1]
dest = root / "results/unified/labella"
cache = Path(os.environ.get("CYBER_PROBOSCIS", "/tmp/cyber-proboscis"))
cache.mkdir(parents=True, exist_ok=True)
cv2.setNumThreads(1)


def write(p, a):
    s = json.dumps(a, separators=(",", ":"), allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == s
    else:
        p.write_text(s)


def geometry():
    data = json.loads(
        (root / "docs/classic.html")
        .read_text()
        .split("window.assets=")[1]
        .split("</script>", 1)[0]
    )["body"]
    base = root / "fly-brain/public/body"
    source = json.loads((base / "fly_visual.json").read_text())
    blob = base / "fly_visual.bin"
    names = ["head", "rostrum", "haustellum", "labrum_left", "labrum_right"]
    joints = {k: data["local"][k] for k in names}
    ends = []
    for k in names[-2:]:
        (g,) = [
            q for q in source["parts"] if q["body"] == k and q["geom"] == k + "_lower"
        ]
        assert g["vCount"] == 122
        idx = np.fromfile(
            blob, dtype="<u4", count=g["iCount"], offset=g["iOff"]
        ).reshape(-1, 3)
        pts = (
            np.fromfile(blob, dtype="<f4", count=3 * g["vCount"], offset=g["vOff"])
            .astype(float)
            .reshape(-1, 3)
            * 10
        )
        assert np.array_equal(np.unique(idx), np.arange(len(pts)))
        ends.append(dict(name=k, points=pts.round(9).tolist(), triangles=idx.tolist()))
    with blob.open("rb") as f:
        sha = hashlib.file_digest(f, "sha256").hexdigest()
    result = dict(sha=sha, joints=joints, ends=ends)
    write(root / "labella/geometry.json", result)


def video():
    url = "https://pmc-oa-opendata.s3.amazonaws.com/PMC7316511.1/elife-54978-video2.mp4"
    path = cache / "video2.mp4"
    sha = "877c5528eafbdf028ce8da898f86ff3a1d7a9bba116c180642654071e34ec527"
    if not path.is_file():
        q = requests.get(url, timeout=45)
        q.raise_for_status()
        assert hashlib.sha256(q.content).hexdigest() == sha
        path.write_bytes(q.content)
    assert hashlib.sha256(path.read_bytes()).hexdigest() == sha
    probe = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "quiet",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height,r_frame_rate,avg_frame_rate,nb_frames",
            "-of",
            "json",
            str(path),
        ]
    )
    d = json.loads(probe)["streams"][0]
    assert (
        d["r_frame_rate"] == d["avg_frame_rate"] == "30/1" and d["nb_frames"] == "1229"
    )
    w, h = d["width"], d["height"]
    assert (w, h) == (644, 394)
    proc = subprocess.Popen(
        [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-threads",
            "1",
            "-i",
            str(path),
            "-pix_fmt",
            "rgb24",
            "-f",
            "rawvideo",
            "-threads",
            "1",
            "-",
        ],
        stdout=subprocess.PIPE,
    )
    blocks = []
    last = None
    maxSmall = 0
    minBig = 255
    for i in range(int(d["nb_frames"])):
        raw = proc.stdout.read(3 * w * h)
        p = np.frombuffer(raw, np.uint8).reshape(h, w, 3)[:230, :245].astype(np.int16)
        diff = 100 if last is None else np.abs(last - p).mean()
        if diff > 1.5:
            blocks.append([i, []])
            minBig = min(minBig, diff)
        else:
            maxSmall = max(maxSmall, diff)
        red, green, blue = p.transpose(2, 0, 1)
        mask = (np.minimum(red, blue) - green > 20).astype("uint8")
        n, _, stats, centres = cv2.connectedComponentsWithStats(mask)
        pts = [v.tolist() for v, z in zip(centres[1:], stats[1:]) if z[-1] > 15]
        assert 1 <= len(pts) <= 2
        pts.sort(key=lambda q: q[1])
        blocks[-1][1].append(pts)
        last = p
    assert proc.wait() == 0
    assert len(blocks) == 41 and [len(v) for _, v in blocks] == [29] + [30] * 40
    assert minBig > maxSmall and minBig > 1.5
    out = []
    for j, (t, v) in enumerate(blocks):
        p = np.asarray(v)
        assert p.ndim == 3
        avg = np.median(p, axis=0)
        angle = None
        if avg.shape[0] == 2:
            dx, dy = avg[1] - avg[0]
            angle = round(math.degrees(math.atan2(dx, dy)), 5)
        out.append(
            dict(
                index=j,
                frame=t,
                repeated=len(v),
                ms=round(1000 * j / 30, 4),
                centres=avg.round(4).tolist(),
                angle=angle,
            )
        )
    observed = [v for v in out if v["angle"] is not None]
    assert len(observed) == 37
    angles = [v["angle"] for v in observed]
    final = statistics.median(angles[-6:])
    delta = final - angles[0]
    for q in observed:
        q["fraction"] = round((q["angle"] - angles[0]) / delta, 6)

    def cross(x):
        return next(
            (v["index"] - observed[0]["index"] for v in observed if v["fraction"] >= x),
            None,
        )

    summary = dict(
        maxWithin=round(float(maxSmall), 5),
        minBetween=round(float(minBig), 5),
        finalDeg=round(final, 5),
        changeDeg=round(delta, 5),
        riseFrames=[cross(0.1), cross(0.9)],
        visible=len(observed),
    )
    print(summary)
    write(
        dest / "markers.json",
        dict(source=url, sha=sha, summary=summary, relativeHz=30, trace=out),
    )


if __name__ == "__main__":
    geometry()
    if "--geometry" not in sys.argv:
        video()
