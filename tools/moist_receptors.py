"""Digitize Chu et al. Fig. 3 from the deposited PDF's JPEG. Plot bounds
are measured in pixels; no calibrated turns or intake outcomes are inputs."""
import numpy as np
from pathlib import Path
import tempfile, sys, json, subprocess, hashlib, os, requests
from PIL import Image

base = Path(__file__).resolve().parents[1]
out = base / "results/unified/moisture"
root = Path(os.environ.get("CYBER_WET", "/tmp/cyber-moisture"))
root.mkdir(exist_ok=True, parents=True)
pdf = root / "PMC11348324.1.pdf"
url = "https://pmc-oa-opendata.s3.amazonaws.com/PMC11348324.1/" + pdf.name
if not pdf.exists():
    z = requests.get(url, timeout=40)
    z.raise_for_status()
    pdf.write_bytes(z.content)
hashfile = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
assert (
    hashfile(pdf) == "ff954472abd9ceca694147e3f5e6b54664bc3a02de9239cd3d722683171d2a55"
)
with tempfile.TemporaryDirectory() as d:
    subprocess.run(
        ["pdfimages", "-f", "4", "-l", "4", "-j", str(pdf), d + "/f"], check=True
    )
    raw = Path(d) / "f-001.jpg"
    img = hashfile(raw)
    assert img == "959c0f72a860601a2c1e3bab45faa9203692d83f8cc7726b26f099b9541b9796"
    g = np.asarray(Image.open(raw), float).mean(2)
assert g.shape == (846, 1028)
# Each strip crosses the bar edge, excluding the error-bar cap.
settings = {
    "IR8a": (
        291.4,
        89.5,
        200,
        [153, 198, 274, 319, 395, 441],
        [175, 331, 172, 320, 245, 335],
    ),
    "IR68a": (
        244.5,
        115.2,
        50,
        [676, 724, 803, 850, 929, 977],
        [215, 172, 232, 213, 241, 239],
    ),
    "IR40a": (
        716.4,
        536.4,
        100,
        [143, 187, 259, 302, 375, 419],
        [679, 705, 673, 652, 621, 645],
    ),
}
record = {}
gains = {}
for tag, (zero, top, span, xs, ys) in settings.items():
    edge = []
    for x, y in zip(xs, ys):
        scan = np.mean(g[y - 2 : y + 3, x - 9 : x + 10], axis=1)
        # Exclude the horizontal zero line in short response bars.
        scan[np.abs(np.arange(y - 2, y + 3) - zero) <= 2] = np.inf
        hit = np.argmin(scan) - 2 + y
        assert abs(hit - y) <= 2 and scan.min() < 134
        edge.append(int(hit))
    v = (zero - np.array(edge)).reshape(-1, 2) * span / (zero - top)
    control = tag == "IR40a"
    rh = np.array(
        [[100, 70], [100, 30], [70, 30]]
        if control
        else [[0, 100], [30, 100], [70, 100]]
    )
    delta = abs(rh[:, 0] - rh[:, 1]) / 100
    slope = delta @ v / (delta @ delta)
    preds = []
    for j in range(3):
        ok = np.arange(3) != j
        preds.append(delta[j] * delta[ok] @ v[ok] / (delta[ok] @ delta[ok]))
    estimate = slope / max(abs(slope))
    gains[tag] = estimate.round(9).tolist()
    record[tag] = dict(
        axis=[zero, top, span],
        x=xs,
        y=edge,
        pixel=span / (zero - top),
        rh=rh.tolist(),
        deltaF=v.round(5).tolist(),
        slope=slope.round(5).tolist(),
        gain=gains[tag],
        held=np.round(preds, 5).tolist(),
        heldError=float(np.mean(np.abs(np.array(preds) - v))),
    )
    print(tag, edge, v.round(2).tolist(), slope.round(4), gains[tag], flush=True)
assert gains["IR8a"][1] < 0 < gains["IR8a"][0]
assert 0 < gains["IR68a"][0] < gains["IR68a"][1]
for file, data in [
    (out / "fig3.json", dict(url=url, sha=hashfile(pdf), jpeg=img, channels=record)),
    (base / "moisture" / "channels.json", gains),
]:
    s = json.dumps(data, indent=2, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert s == file.read_text()
    else:
        file.write_text(s)
