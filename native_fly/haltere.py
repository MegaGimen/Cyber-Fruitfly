"""Two driven haltere hinges with Coriolis transduction. Units g, cm, s."""
import math
import numpy as np
import mujoco as mj
from balance import CF, SF, BEAT

SIDES = ("left", "right")
H_MOTORS = "".join(
    f'<motor name="halter_drive_{sd}" joint="haltere_{sd}" gear=".0025" ctrlrange="-1 1"/>' for sd in SIDES
)
OMEGA = 2 * math.pi * 218
DORSAL = np.array((SF, 0.0, CF))
FWD = np.array((CF, 0.0, -SF))


class Halteres:
    def __init__(self, m, d):
        self.d = d
        self.parts = []
        self.drivers = []
        self.status = (0.0,) * 6
        for sd in SIDES:
            name = "haltere_" + sd
            j = m.joint(name)
            i = j.dofadr[0]
            obj = m.body(name)
            rot = d.body(name).xmat.reshape(3, 3)
            pos = rot @ obj.ipos
            radius = np.linalg.norm(pos)
            r = pos / radius
            axis = np.cross(r, DORSAL)
            axis /= np.linalg.norm(axis)
            tangent = np.cross(axis, r)
            # Rotate about the normal to the local beat plane. Preserve the
            # body-frame locations and the measured inertial axes at rest.
            j.axis[:] = rot.T @ axis
            j.range[:] = [-1.56, 1.56]
            intr = np.empty(9)
            mj.mju_quat2Mat(intr, obj.iquat)
            axial = np.sum((intr.reshape(3, 3).T @ j.axis) ** 2 * obj.inertia)
            moment = float(axial + obj.mass[0] * radius**2)
            m.dof_armature[i] = 0.0
            j.stiffness[0] = moment * OMEGA**2
            m.dof_damping[i] = 0.9 * moment * OMEGA
            self.drivers.append((m.actuator("halter_drive_" + sd).id, moment / 0.0025))
            self.parts.append(
                (
                    int(j.qposadr[0]),
                    int(i),
                    *map(float, (r @ FWD, tangent @ FWD, r[1], tangent[1], r @ DORSAL, tangent @ DORSAL)),
                )
            )
        mj.mj_setConst(m, mj.MjData(m))
        mj.mj_forward(m, d)

    def excite(self, phase, hz, stroke):
        # A driven resonator, powered by the common thoracic oscillation.
        # Wing elevation is lowest near phase zero. Halteres beat in opposition.
        w = 2.0 * math.pi * hz
        drive = (
            BEAT
            * min(1.0, stroke * 1.6)
            * ((OMEGA**2 - w * w) * math.cos(phase) - 0.9 * OMEGA * w * math.sin(phase))
        )
        for i, g in self.drivers:
            self.d.ctrl[i] = drive * g

    def sense(self):
        # Out-of-plane Coriolis acceleration projected onto the rotation
        # axis of each joint. Remove the common 2 * radius * reference rate.
        d = self.d
        x, y, z = d.qvel[3:6]
        roll = CF * x - SF * z
        yaw = SF * x + CF * z
        out = []
        for i, j, u0, u1, h0, h1, v0, v1 in self.parts:
            t = d.qpos[i]
            c, s = math.cos(t), math.sin(t)
            speed = d.qvel[j] / (BEAT * OMEGA)
            u, h, v = u0 * c + u1 * s, h0 * c + h1 * s, v0 * c + v1 * s
            bend = speed * (u * roll + h * y + v * yaw)
            out.append((u, h, v, speed, bend))
        self.status = (
            d.qpos[self.parts[0][0]],
            d.qpos[self.parts[1][0]],
            out[0][3],
            out[1][3],
            out[0][4],
            out[1][4],
        )
        return out
