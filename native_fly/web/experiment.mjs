// All simulations begin from the normal grounded configuration. The reference
// branch enters the offline measurement only, never the motor computation.
import { Body, compile } from './plant.mjs'
import { cycle, reset } from '../controller.mjs'
const { round, abs, asin, acos, min, max, hypot, PI } = Math
const deg = 180 / PI
const cuts = [
  'intact',
  'haltere',
  'wingCS',
  'sky',
  'noFeather',
  'b1',
  'b2',
  'slow',
  'uncoupled',
  'tp1',
  'CL1',
  'CL3',
]
const check = (v, a, b) => Number.isFinite(v) && v >= a && v <= b
function validate({ axis, cut, seed, torqueNnm, pulseMs, durationMs }) {
  if (
    !['pitch', 'roll'].includes(axis) ||
    !cuts.includes(cut) ||
    !Number.isInteger(seed) ||
    !check(seed, 0, 4294967295) ||
    !check(torqueNnm, -45, 45) ||
    !check(pulseMs, 555, 625) ||
    !check(durationMs, 1, 10) ||
    !Number.isInteger(4 * pulseMs) ||
    !Number.isInteger(4 * durationMs)
  )
    throw Error('参数超出物理试验的范围')
}
class Pulse {
  constructor(G, options, body) {
    this.cfg = options
    this.rows = []
    this.contacts = []
    this.index = 0
    this.poses = new Float32Array(G.nq * 961)
    this.pose(body.d.qpos)
    this.ticks = 0
    this.start = round(options.pulseMs * 4)
    this.end = this.start + round(options.durationMs * 4)
    const strength = options.torqueNnm * 0.01
    this.vector = options.axis === 'roll' ? [G.cf * strength, 0, -G.sf * strength] : [0, -strength, 0]
  }
  pose(q) {
    this.poses.set(q, this.index)
    this.index += q.length
  }
  tick(b, H, hz) {
    const { rig: G, d, s, reflex } = b,
      S = reflex.state
    const k = s.clock - 1
    if (k === this.start) reflex.configure(this.cfg.cut)
    const active = k >= this.start && k < this.end
    if (active) {
      d.qfrc_applied.set(this.vector, 3)
      this.ticks++
    } else if (k === this.end) d.qfrc_applied.fill(0, 3, 6)
    const q = d.qpos,
      w = q[3],
      x = q[4],
      y = q[5],
      z = q[6]
    const v = d.xipos,
      h = 3 * G.headID,
      a = 3 * G.endID
    const axis =
      deg * asin((v[h + 2] - v[a + 2]) / hypot(v[h] - v[a], v[h + 1] - v[a + 1], v[h + 2] - v[a + 2]))
    this.rows.push([
      k / 4,
      2 * (x * z - w * y),
      2 * (y * z + w * x),
      1 - 2 * (x * x + y * y),
      q[G.parts[0][0]],
      q[G.parts[1][0]],
      H[0][4],
      H[1][4],
      S.p,
      S.r,
      S.yaw,
      S.ip,
      S.ir,
      S.b1,
      S.b2,
      S.tp * (reflex.tp[0] + reflex.tp[1]) * 0.5,
      S.pitch,
      ...S.amp,
      ...S.tip,
      S.feedback,
      ...s.light,
      active ? this.cfg.torqueNnm : 0,
      hz,
      10 * q[2],
      q[G.idx[0]],
      q[G.idx[3]],
      q[G.idx[2]],
      q[G.idx[5]],
      s.target[0],
      s.target[3],
      axis,
      S.pitch,
      0.5 * (S.amp[0] - S.amp[1]),
      0.5 * (S.tip[0] - S.tip[1]),
      s.support,
    ])
  }
  collect(b, progress) {
    for (let i = 0; i < 24; i++) {
      const { touch, hits } = b.step(this)
      this.contacts.push([touch, hits])
      if (i % 3 === 0) progress(i)
    }
    if (
      this.ticks !== this.end - this.start ||
      this.index !== this.poses.length ||
      this.rows.length !== 960 ||
      this.rows.some((row) => row.length !== b.rig.signalKeys.length || !row.every(Number.isFinite))
    )
      throw Error('脉冲或姿态记录不完整')
    return this
  }
}

function summarize(G, trial, control, source) {
  const cfg = trial.cfg
  const s = round((cfg.pulseMs - 540) * 4)
  const raw = trial.rows.map((r, i) => {
    const v = control.rows[i]
    if (i < s && r.some((value, j) => value !== v[j])) throw Error('两组在施加冲击前的状态不同')
    return deg * acos(min(1, max(-1, r[1] * v[1] + r[2] * v[2] + r[3] * v[3])))
  })
  const smoothed = raw.map((v, i) => {
    let total = 0
    for (let j = -9; j <= 9; j++) total += raw[max(0, min(raw.length - 1, i + j))]
    return total / 19
  })
  const peakDeg = max(...smoothed.slice(s, s + 240))
  const peakMs = smoothed.indexOf(peakDeg, s) - s
  const limit = max(3, peakDeg * 0.1)
  const last = smoothed.slice(s, s + 560).findLastIndex((v) => v > limit)
  const settleMs = last >= 0 && last < 500 ? (last + 1) / 4 : null
  const minUp = min(...trial.rows.map((r) => r[3]))
  const contacts = trial.contacts.reduce((tot, row) => tot + row[0], 0)
  const wingHits = trial.contacts.reduce((tot, row) => tot + row[1], 0)
  const recovered = settleMs !== null && minUp > 0 && contacts === 0 && peakDeg > limit
  const result = {
    ...cfg,
    custom: true,
    scene: 'balance',
    peakDeg,
    peakMs: peakMs / 4,
    minUp,
    contacts,
    wingHits,
    settleMs,
    recovered,
    err40: smoothed[s + 160],
    err100: smoothed[s + 400],
    ...source,
  }
  return {
    result,
    dt: 0.00025,
    nq: G.nq,
    nframes: 961,
    signalDt: 0.00025,
    columns: [...G.signalKeys, 'rawError', 'tiltError'],
    signals: trial.rows.map((r, i) => r.concat(raw[i], smoothed[i])),
    startMs: 540,
    contact: trial.contacts,
    positions: trial.poses,
  }
}

export class Bench {
  constructor(mj, rig) {
    this.mj = mj
    this.rig = rig
    this.m = compile(mj, rig)
    this.prefix = null
    this.version = mj.mj_versionString()
  }
  dispose() {
    this.prefix?.dispose()
    this.m.delete()
  }
  run(config, progress = () => {}) {
    validate(config)
    const { seed } = config
    const init = { seed, cuts: [], scene: 'loom' }
    if (this.seed !== seed || !this.reference) {
      const b = new Body(this.mj, this.m, this.rig)
      const history = []
      let airborneMs = 0
      reset(init)
      try {
        for (let n = 0; n < 54; n++) {
          const result = b.step()
          history.push(result.sense)
          airborneMs = result.touch ? 0 : airborneMs + 10
          if (n % 2 === 0) progress('起飞与感觉反馈', n / 102)
        }
        const ref = new Body(this.mj, this.m, this.rig, b)
        try {
          this.reference = new Pulse(this.rig, { ...config, cut: 'intact', torqueNnm: 0 }, ref).collect(
            ref,
            (i) => progress('无冲击对照', (54 + i) / 102),
          )
        } finally {
          ref.dispose()
        }
        this.airborneMs = airborneMs
        this.prefix?.dispose()
        this.prefix = b
        this.history = history
        this.seed = seed
      } catch (e) {
        b.dispose()
        throw e
      }
    }
    // Restore the controller from just-computed past senses. The body and
    // all filters are forked. No saved pose or response file is an input.
    reset(init)
    for (const sense of this.history) cycle(sense)
    const b = new Body(this.mj, this.m, this.rig, this.prefix)
    try {
      const trial = new Pulse(this.rig, config, b).collect(b, (i) =>
        progress('施加力矩并计算响应', (78 + i) / 102),
      )
      const out = summarize(this.rig, trial, this.reference, {
        engine: this.version,
        priorAirMs: this.airborneMs,
      })
      progress('完成', 1)
      return out
    } finally {
      b.dispose()
    }
  }
}
