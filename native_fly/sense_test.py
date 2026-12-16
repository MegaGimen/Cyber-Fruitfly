"""Unit checks for a bench rotation, afferent cuts and visual latency.
The isolated driver below never runs in the free-flight simulation.
"""
import math
import numpy as np
from balance import BEAT, PERIOD, CF, SF, Balance, PhaseDetector
from closed_loop import Body
from haltere import OMEGA


def rotary_rig():
    # Constant turn rates are sensor stimuli in an isolated test. There is
    # no simulated trajectory here and no intervention in Body.cycle.
    fly = Body([])
    d = fly.d
    for k in (0, 1, 2):
        for sign in (-1, 1):
            demand = np.zeros(3)
            demand[k] = sign * 45
            pitch, roll, yaw = demand
            d.qvel[3:6] = CF * roll + SF * yaw, -pitch, -SF * roll + CF * yaw
            decoder = PhaseDetector()
            measures = []
            for n in range(160):
                phase = OMEGA * PERIOD * n
                for i, j, *_ in fly.halteres.parts:
                    d.qpos[i] = BEAT * math.cos(phase)
                    d.qvel[j] = -BEAT * OMEGA * math.sin(phase)
                p, r = decoder.read(fly.halteres.sense(), 218.0)
                if n > 30:
                    measures.append([p, r, decoder.spin])
            observed = np.array(measures)
            print("Nominal rate", demand.round(2), "mean estimate", observed.mean(0).round(2))
            assert np.max(np.abs(observed.mean(0) - demand)) < 1
    for _, j, *_ in fly.halteres.parts:
        d.qvel[j] = 0.0
    assert all(row[-1] == 0 for row in fly.halteres.sense())


def controls():
    still = [(0.0, 0.0, 0.0, 0.0, 0.0)] * 2
    c = Balance()
    for _ in range(80):
        c.step(still, 0, (0.2, 0), 0.0)
        assert c.b1 == c.b2 == 0
    c.step(still, 0, (0.2, 0), 0.0)
    assert c.b1 < 0 and c.b2 == 0
    for cut in ["sky", "blind"]:
        test = Balance([cut])
        for _ in range(240):
            test.step(still, 0, (0.2, -0.2), 0.0)
        assert test.ip == test.ir == 0
    full, disabled = Balance(), Balance(["CL3"])
    assert full.common[0] > 0 and disabled.common[0] == 0
    assert full.common[1] > disabled.common[1] > 0
    assert full.higher[2] > Balance(["CL1"]).higher[2]
    for k in ["b1", "b2", "b3", "i1", "i2"]:
        w = Balance([k])
        assert np.count_nonzero(w.weights[:, ["b1", "b2", "b3", "i1", "i2"].index(k)]) == 0
    assert Balance(["tp1"]).tpweights == [0, 0]
    print("Dark field, delayed light and motor-channel masks checked")


if __name__ == "__main__":
    rotary_rig()
    controls()
