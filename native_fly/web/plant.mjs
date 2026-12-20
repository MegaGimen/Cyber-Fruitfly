// Free-root FlyBody preparation. JavaScript port of Body.cycle to avoid
// dependence on Python or a remote physics service in the browser.
import { Reflex, eye, sensilla } from './reflex.mjs'
import { cycle } from '../controller.mjs'
const { PI, abs, min, max, cos, sin, exp, hypot, atan2, asin } = Math
const cap = (x, a, b) => max(a, min(x, b))
const zeros = (n) => Array(n).fill(0)

export function compile(mj, rig) {
  const m = mj.MjModel.from_xml_string(rig.xml)
  for (const key of ['nq', 'nv', 'nu', 'nbody']) if (m[key] !== rig[key]) throw Error('身体索引不匹配')
  m.opt.timestep = rig.dt
  for (const [key, values] of Object.entries(rig.override)) {
    if (m[key].length !== values.length) throw Error(key + ' 数量不匹配')
    m[key].set(values)
  }
  const tmp = new mj.MjData(m)
  mj.mj_setConst(m, tmp)
  tmp.delete()
  return m
}

// The optional second ceiling is expressed after the common steering
// factor. Limiting raw drive before the transmission multiplies the
// original ceiling by that factor. Never raise the original safety cap.
export function sweepAmplitude(raw, loadGain, transmission = 1) {
  return min(1.34, min(1.13, 1.13 * transmission, raw) * loadGain)
}

export class Body {
  constructor(mj, m, rig, previous = null, view = null) {
    this.mj = mj
    this.m = m
    this.rig = rig
    this.d = view ?? (previous ? new mj.MjData(m, previous.d) : new mj.MjData(m))
    if (!previous && !view) {
      this.d.qpos[2] = rig.neutral
      mj.mj_forward(m, this.d)
    }
    this.s = previous
      ? structuredClone(previous.s)
      : {
          placed: zeros(6),
          prevLegs: zeros(42),
          prevAdh: zeros(6),
          fold: zeros(6),
          previous: zeros(2),
          twitch: zeros(2),
          target: zeros(6),
          support: 1,
          clock: 0,
          light: [0, 0],
          phase: 0,
          recoil: 0,
        }
    this.reflex = new Reflex(rig, previous?.reflex.state)
    this.wingIds = new Set(rig.wingIds)
  }
  dispose() {
    this.d.delete()
  }
  sensors() {
    const { rig, d, m, s } = this
    const q = d.qpos,
      pos = d.xpos,
      h = d.xmat,
      j = rig.bodyID * 9
    const geo = d.geom_xpos,
      mat = d.geom_xmat,
      rad = m.geom_size
    const lips = rig.lips.map((n) => {
      const r = mat.subarray(9 * n, 9 * n + 9)
      const a = [0, 1, 2].map((i) => r[6 + i] * rad[3 * n + i])
      const norm = hypot(...a)
      return [0, 1, 2].map((i) => {
        let x = geo[n * 3 + i]
        for (let k = 0; k < 3; k++) x -= (r[3 * i + k] * rad[n * 3 + k] * a[k]) / norm
        return x * 10
      })
    })
    return {
      x: q[0] * 10,
      y: q[1] * 10,
      z: max(0, (q[2] - rig.neutral) * 10),
      yaw: atan2(h[j + 3], h[j]),
      rotation: this.reflex.state.yaw,
      speed: hypot(d.qvel[0], d.qvel[1]) * 10,
      contact: s.placed.slice(),
      lips,
      pads: rig.pads.map((i) => [pos[3 * i] * 10, pos[3 * i + 1] * 10, pos[3 * i + 2] * 10]),
    }
  }
  step(stim = null) {
    // An isolated lab has one body. The arena advances several bodies in
    // lockstep in one MjData, with the identical joint / haltere equations.
    return this.control(null, stim).next().value
  }
  *control(input, stim = null, substeps = 20) {
    const { rig: G, d, m, mj, s } = this,
      q = d.qpos,
      vel = d.qvel,
      ctrl = d.ctrl
    if (input?.passive) {
      ctrl.fill(0)
      s.placed.fill(0)
      for (let k = 0; k < substeps * 10; k++) yield
      s.clock += 40
      return
    }
    const sense = input ? null : this.sensors()
    if (!input && s.clock === 880)
      sense.threat = [sense.x + 1.5 * cos(sense.yaw), sense.y + 1.5 * sin(sense.yaw)]
    const u = input || cycle(sense)
    const perSense = substeps / 4
    const dt = 0.001 / substeps
    ctrl[G.head] = -0.5 * u.opening
    ctrl[G.rostrum] = -1.24 * u.opening
    ctrl[G.haustellum] = -1.59 * u.hinge - 0.08 * u.fill
    for (let i = 0; i < 2; i++) {
      ctrl[G.lab[i]] = 0.9 * u.lab[i]
      if (!u.tdt) s.twitch[i] = min(1, s.twitch[i] + max(0, u.jump[i] - s.previous[i]))
    }
    s.previous = u.jump
    const impact = max(...s.twitch)
    const [off, a1, p1, a2, p2] = G.g,
      targets = zeros(42),
      pads = zeros(6)
    for (let leg = 0; leg < 6; leg++) {
      const phase = u.phase[leg] + PI * G.gait[0] - G.gait[1]
      for (let j = 0; j < 7; j++) {
        let osc = a1[leg][j] * cos(phase + p1[leg][j]) + a2[leg][j] * cos(2 * phase + p2[leg][j])
        if (u.reverse && u.reverse[leg]) {
          const back = phase - 2 * u.phase[leg]
          const opposite = a1[leg][j] * cos(back + p1[leg][j]) + a2[leg][j] * cos(2 * back + p2[leg][j])
          osc += u.reverse[leg] * (opposite - osc)
        }
        targets[leg * 7 + j] = u.recruit[leg] * (off[leg][j] + osc * (j === 0 ? u.stride[leg] : 1))
      }
      if (leg < 2) {
        targets[leg * 7] += 0.26 * u.hinge
        targets[leg * 7 + 5] += 0.24 * u.hinge
      } else if (leg < 4) targets[leg * 7] += 0.35 * u.coxa[leg - 2]
      pads[leg] = u.recruit[leg] * cap(0.57 + 1.36 * cos(u.phase[leg]), 0, 1)
    }
    if (u.adjust) u.adjust(targets, pads, ctrl, s)
    s.placed.fill(0)
    let hits = 0,
      touch = 0
    const xx = d.xmat,
      sen = d.sensordata
    const scale = (2 * PI) / G.cycle.length
    for (let k = 0; k < 10; k++) {
      const [hz, l, r] = u.wings[k],
        mean = 0.5 * (l + r),
        alpha = 0.1 * (k + 1),
        twitch = u.tdt ? u.tdt.step(u.jump, u.liftInterneurons, q, vel, sen, m, G) : impact,
        release = min(1, max(mean, twitch))
      for (let i = 0; i < 6; i++) {
        const unload = (1 - s.support) * (1 - u.extension[i])
        s.fold[i] += G.fold_rate * (cap((mean - 0.68) * 3.2, 0, 1) * unload - s.fold[i])
        ctrl[G.adh[i]] = ((1 - alpha) * s.prevAdh[i] + alpha * pads[i]) * (1 - release)
        for (let j = 7 * i; j < 7 * i + 7; j++) {
          const target = (1 - alpha) * s.prevLegs[j] + alpha * targets[j]
          ctrl[G.legs[j]] = target * (1 - release) + G.retracted[j] * s.fold[i] * G.fold_gain
        }
      }
      if (input && u.legLoads) u.legLoads(ctrl, release, mean)
      if (u.tdt) u.tdt.apply(m, G, ctrl, u.jump, release)
      else if (max(...s.twitch) > 0.001) {
        for (let j = 0; j < 4; j++) ctrl[G.kick[j]] = s.twitch[j >> 1] * (j % 2 ? 0.65 : 1.4)
      }
      for (let j = 0; j < 2; j++) s.twitch[j] *= exp(-1 / 9)
      s.recoil += 0.01 * (mean - s.recoil)
      const recovery = 0.05 * max(0, s.recoil - 0.14)
      const active = mean > 0.14 && hz > 0
      const w = 2 * PI * (active ? hz : 0),
        strength = G.beat * (active ? min(1, mean * 1.6) : 0)
      // Extra hinge excursion only modulates existing wingbeats. The
      // physical torque and joint limits remain in the MuJoCo model.
      const raw = (G.stroke_gain * mean) / 0.943,
        amp = sweepAmplitude(raw, u.sweepGain ?? 1, u.transmission),
        diff = 0.5 * (l - r)
      if (u.inspectSweep) u.inspectSweep(active, raw, amp)
      let U, H
      for (let j = 0; j < substeps; j++) {
        if (j % perSense === 0) {
          if (s.clock % 8 === 0) s.light = eye(G, xx,u.sky)
          H = sensilla(G, q, vel)
          if (input) this.halteres = [H[0][4], H[1][4]]
          U = this.reflex.update(H, hz, s.light, abs(vel[G.wl]) - abs(vel[G.wr]))
          s.clock++
        }
        if (active) s.phase = (s.phase + hz * dt * G.cycle.length) % G.cycle.length
        const v = sin(scale * s.phase)
        if (active) {
          const idx = Math.floor(s.phase),
            a = G.cycle[idx],
            b = G.cycle[(idx + 1) % G.cycle.length],
            f = s.phase - idx
          const y = a[0] + f * (b[0] - a[0]),
            dorsal = a[1] + f * (b[1] - a[1]),
            pitch = a[2] + f * (b[2] - a[2])
          for (let side = 0; side < 2; side++) {
            const i = 3 * side,
              delta = side ? -diff : diff
            s.target[i] = 0.3 + (y - 0.3) * (amp + U.amp[side] + 0.12 * delta) + U.pitch
            s.target[i + 1] = dorsal - U.plane
            s.target[i + 2] = pitch - G.frame + 0.06 * delta + U.tip[side] * max(0, v)
          }
          for (let i = 0; i < 6; i++) ctrl[G.acts[i]] = cap(s.target[i] - q[G.idx[i]], -1, 1)
        } else
          for (let i = 0; i < 6; i++) {
            const idx = G.idx[i]
            ctrl[G.acts[i]] = recovery ? cap(recovery * (G.override.qpos_spring[idx] - q[idx]), -1, 1) : 0
          }
        const torque = strength * ((G.omega * G.omega - w * w) * cos(scale * s.phase) - 0.9 * G.omega * w * v)
        for (const [i, factor] of G.drivers) ctrl[i] = torque * factor
        if (stim && j % perSense === 0) stim.tick(this, H, hz)
        if (input) {
          if (u.hingeLoads) u.hingeLoads(ctrl, s, active, v, U, dt)
          yield
          continue
        }
        mj.mj_step(m, d)
        if (stim && j % 5 === 4) stim.pose(q)
        if (d.ncon) {
          const contacts = d.contact
          for (let i = 0, n = d.ncon; i < n; i++) {
            const hit = contacts.get(i)
            if (hit.geom1 === 0) {
              touch++
              if (this.wingIds.has(hit.geom2)) hits++
            }
            hit.delete()
          }
          contacts.delete()
        }
      }
      for (let i = 0; i < 6; i++) s.placed[i] += sen[G.feet[i]] > 0 ? 0.1 : 0
    }
    s.support = +(input ? input.support : touch > 0)
    s.prevLegs = targets
    s.prevAdh = pads
    if (!q.every(Number.isFinite) || abs(d.time - s.clock * G.step) > 1e-6)
      throw Error('物理解算出现数值异常')
    return { sense, u, hits, touch }
  }
}
