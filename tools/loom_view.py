"""Small reverse projection for visualizing measured column luminance.
A display texture, never an input to the simulated cells.
"""
import numpy as np, base64
from radial_voltage import Data
from velocity_pack import write
from optic_axes import direction

w, h = 176, 80
axis = Data().d["eye"]
x, y = np.meshgrid(
    180 - (np.arange(w) + 0.5) * 360 / w, 90 - (np.arange(h) + 0.5) * 180 / h
)
ray = direction(np.column_stack((x.ravel(), y.ravel())))
idx = []
for group in np.array_split(ray, 55):
    r = group @ axis.T
    order = np.argmax(r, axis=1)
    order[np.max(r, axis=1) < np.cos(np.deg2rad(7.7))] = 65535
    idx.extend(order)
assert len(idx) == w * h
write(
    "view",
    dict(
        w=w,
        h=h,
        n=len(axis),
        cells=base64.b64encode(np.array(idx, dtype="<u2").tobytes()).decode(),
    ),
)
print(w, h, len(set(idx)), idx.count(65535))
