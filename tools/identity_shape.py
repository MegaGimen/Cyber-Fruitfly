"""Evaluate 2-D agreement without using any synaptic edges or activity to rank cells."""
import itertools, json, subprocess, shutil, tempfile
import cv2
import numpy as np
from scipy.spatial.transform import Rotation
from social_identity import cache, ann, selected, save, classify, out, get_cached

cv2.setNumThreads(1)
pdf = cache / "nihms-1651000.pdf"
sha = "416d912bda188d633743bab3a63e9ce25d464679ca3ae5834b63e50f49675834"
url = "https://authors.library.caltech.edu/api/records/tsgdb-exq24/files/nihms-1651000.pdf/content"
# x0,y0,x1,y1 (exclusive); centre of soma in full JPEG; length of 50 um bar, px.
rois = {
    "CAP_photo": (48, 925, 160, 1001, 131.5, 978.5, 45),
    "CAP_driver": (53, 1094, 177, 1192, 167, 1168.5, 47),
    "MAP_photo": (553, 925, 645, 1004, 629.5, 982, 47),
    "MAP_driver": (553, 1089, 651, 1190, 629, 1164, 49),
}


def targets():
    get_cached(pdf, url, sha)
    with tempfile.TemporaryDirectory() as directory:
        prefix = directory + "/fig"
        subprocess.run(
            ["pdfimages", "-f", "25", "-l", "25", "-j", str(pdf), prefix], check=True
        )
        img = cv2.imread(prefix + "-000.jpg", cv2.IMREAD_GRAYSCALE)
    assert img.shape == (1200, 795)
    refs = {}
    for k, (x, y, b, d, x0, y0, bar) in rois.items():
        arr = (img[y:d, x:b] < 172).astype("uint8")
        _, labels, stats, _ = cv2.connectedComponentsWithStats(arr)
        keep = stats[:, 4] >= 4
        keep[0] = False
        yy, xx = np.where(keep[labels])
        coords = np.array([xx + x - x0, yy + y - y0]).T * (50 / bar)
        refs[k] = coords
    return refs


hashes = dict(json.loads((out / "skeleton_hashes.json").read_text()))


def read(q):
    files = []
    for loc in ["sk", "original"]:
        p = cache / loc / (str(q.bodyId) + ".swc")
        get_cached(p, None, hashes[q.bodyId][loc])
        files.append(np.loadtxt(p))
    template, raw = files
    assert np.array_equal(template[:, [0, 6]], raw[:, [0, 6]])
    if q.somaLocation is None or q.somaSide not in ["L", "R"]:
        return None, None
    d = np.linalg.norm(raw[:, 2:5] - q.somaLocation, axis=1) * 0.008
    i = d.argmin()
    xyz = template[:, 2:5] - template[i, 2:5]
    if q.somaSide == "R":
        xyz[:, 0] *= -1
    # Densify the cable before projection. SWC may have disconnected roots.
    parent = template[:, 6].astype(int)
    valid = parent > 0
    assert np.array_equal(template[:, 0], np.arange(1, len(template) + 1))
    delta = xyz[parent[valid] - 1] - xyz[valid]
    n = np.ceil(np.linalg.norm(delta, axis=1)).astype(int).clip(1)
    j = np.repeat(np.arange(len(n)), n)
    alpha = (np.arange(len(j)) - np.repeat(n.cumsum() - n, n)) / n[j]
    cloud = xyz[valid][j] + alpha[:, None] * delta[j]
    return cloud.astype("float32"), float(d[i])


# Resolution one micron; penalize all cable falling outside the template canvas.
N = 369
origin = np.array([205, 194])


def project(points):
    a = np.rint(points).astype(np.int32) + origin
    a = np.clip(a, 0, N - 1)
    return np.unique(a[:, 0] + N * a[:, 1])


def distances(pix):
    grid = np.ones(N * N, dtype=np.uint8)
    grid[pix] = 0
    return cv2.distanceTransform(grid.reshape(N, N), cv2.DIST_L2, 5).ravel().clip(0, 25)


def score():
    refs = targets()
    ref = {k: project(v) for k, v in refs.items()}
    dis = {k: distances(p) for k, p in ref.items()}
    fields = {}
    for k, (x, y, b, d, x0, y0, bar) in rois.items():
        yy, xx = np.mgrid[0:N, 0:N]
        xp = (xx - origin[0]) * bar / 50 + x0
        yp = (yy - origin[1]) * bar / 50 + y0
        fields[k] = ((xp >= x) & (xp < b) & (yp >= y) & (yp < d)).ravel()
    angles = list(itertools.product([0, -15, 15], repeat=3))
    result = {}
    transforms = []
    for mirror, axis, scale in itertools.product([1, -1], angles, [1, 0.9, 1.1]):
        R = Rotation.from_euler("xyz", axis, degrees=True).as_matrix()
        M = np.ascontiguousarray(
            R[:2].T @ np.diag([mirror * scale, scale]), dtype="float32"
        )
        transforms.append((M, mirror, axis, scale))
    for m, (_, q) in enumerate(selected().iterrows()):
        if m % 30 == 0:
            print(m, flush=True)
        xyz, d = read(q)
        row = {
            "type": q.type,
            "side": q.somaSide,
            "screen": classify(q),
            "anchorError": None if d is None else round(d, 4),
        }
        result[str(q.bodyId)] = row
        if d is None:
            continue
        scores = []
        for M, mirror, axis, scale in transforms:
            pix = project(xyz @ M)
            dat = distances(pix)
            values = []
            for k, refpix in ref.items():
                imgMean = dat[refpix].mean()
                dists = dis[k][pix]
                inside = fields[k][pix]
                # Same nearest cable term, restricting the reverse comparison to
                # the published field of view only in the cropped sensitivity check.
                values.append(
                    [
                        (imgMean + dists.mean()) / 2,
                        (imgMean + dists[inside].mean()) / 2
                        if np.any(inside)
                        else 25.0,
                    ]
                )
            scores.append(values)
        S = np.array(scores)
        for idx, k in enumerate(rois):
            vector = S[:, idx, 0]
            j = int(vector.argmin())
            _, mirror, axis, scale = transforms[j]
            row[k] = {
                "distance": round(float(vector[j]), 4),
                "flip": mirror,
                "angles": list(axis),
                "scale": scale,
                "frontal": round(float(min(vector[0], vector[len(vector) // 2])), 4),
                "crop": round(float(S[:, idx, 1].min()), 4),
                "perMirror": [round(float(x.min()), 4) for x in np.split(vector, 2)],
            }
    save(
        "morphology.json",
        {
            "sourceSha256": sha,
            "rois": {k: list(v) for k, v in rois.items()},
            "cells": result,
        },
    )


if __name__ == "__main__":
    score()
