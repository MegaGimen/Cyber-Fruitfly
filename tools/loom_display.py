"""Lab display *only*. The downstream model receives arrays of contrasts.
Turner et al. 2022 Fig.3, PanGlomSuite and flystim's pre-registered Loom.
"""
import numpy as np
from scipy.special import ndtr
from scipy.sparse import csr_matrix

STD = 7.7 / np.sqrt(8 * np.log(2))


def blur(xyz):
    # Same finite single-eye aperture as radial/camera.mjs.
    dist = np.rad2deg(np.arccos(np.clip(xyz @ xyz.T, -1, 1)))
    a = np.exp(-0.5 * (dist / STD) ** 2)
    a[dist > STD * 3] = 0
    return csr_matrix(a / np.sum(a, axis=1, keepdims=True))


class Display:
    def __init__(self, g):
        self.xyz = g.d["eye"]
        self.pixels = []
        self.rays = []
        self.blur = [blur(s) for s in [self.xyz[:879], self.xyz[879:]]]
        self.az = np.rad2deg(np.arctan2(self.xyz[:, 1], self.xyz[:, 0]))
        self.el = np.rad2deg(np.arcsin(self.xyz[:, 2]))
        self.valid = (np.abs(self.az) <= 70) & (np.abs(self.el) <= 30)

    def integrate(self, frames):
        return np.hstack(
            [(b @ r.T).T for b, r in zip(self.blur, [frames[:, :879], frames[:, 879:]])]
        )

    def image(self, index, phase=0, dt=0.01):
        N = round(3 / dt)
        t = np.arange(N) * dt + phase
        x = self.az[None, :]
        y = self.el[None, :]
        a = t[:, None]

        def disk(location, radius):
            dist = np.rad2deg(
                np.arccos(
                    np.clip(
                        np.cos(np.deg2rad(x - location)) * np.cos(np.deg2rad(y)), -1, 1
                    )
                )
            )
            return dist <= radius

        def bars(rate):
            return np.where((x + a * rate) % 20 < 10, 1.0, -1.0)

        if index < 2:
            frame = bars(20 if index == 0 else -20)
        elif index < 14:
            i = index - 2
            diam = [5, 15, 50][i // 4]
            sign = (-1, 1)[(i // 2) % 2]
            speed = (-80, 80)[i % 2]
            frame = sign * disk(speed * (a - 1.5), diam / 2)
        elif index < 17:
            frame = np.sin(2 * np.pi * a * [1, 2, 8][index - 14]) * (
                (abs(x) <= 15) & (abs(y) <= 15)
            )
        elif index < 20:
            rv = 0.001 * [5, 20, 100][index - 17]
            th = np.rad2deg(np.arctan2(rv, 3 - a) - np.arctan(rv / 3)) + 1.25
            frame = -1.0 * disk(0, np.minimum(th, 40))
        elif index < 24:
            speed = 80 if index < 22 else -80
            frame = (-1, 1)[index % 2] * (abs(x - speed * (a - 1.5)) <= 5)
        elif index < 30:
            frame = 0.5 * bars([-120, -90, -30, 30, 90, 120][index - 24])
            frame[disk(60 * (a - 1.5), 7.5)] = -1
        elif index < 32:
            frame = np.full((N, len(self.az)), (-1.0, 1.0)[index - 30])
        elif index == 32:
            frame = np.zeros((N, len(self.az)))
        else:
            raise IndexError
        # 1.5 s pre at equilibrium, then the stimulus followed by 1.5 s grey.
        frames = np.zeros((N + round(1.5 / dt), len(self.az)))
        frames[:N] = frame * self.valid[None, :]
        return self.integrate(frames)
