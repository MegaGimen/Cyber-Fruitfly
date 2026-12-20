// Browser implementation of the local sensorimotor loop. The only arguments
// to update() are transducer signals and beat frequency. Coefficients, contact
// maps and sensor axes are exported from the Python preparation by browser.py.
const { cos, sin, tanh, min, max, round } = Math
const cap = (x, a, b) => max(a, min(x, b))
const zeros = (n) => Array(n).fill(0)

export function eye(rig, mat, sky) {
  const k = 9 * rig.headID + 6
  // Thorax and head can be expressed in a tilted chamber frame.
  // Project the *external* light axis into the current head basis.
  const along = (i) =>
    sky ? mat[k - 6 + i] * sky[0] + mat[k - 3 + i] * sky[1] + mat[k + i] * sky[2] : mat[k + i]
  const x = along(0),
    y = along(1),
    z = along(2)
  const light = zeros(4)
  for (let i = 0; i < rig.rays.length; i++) {
    const v = rig.rays[i]
    light[i % 4] += 0.5 + 0.5 * tanh(6 * (v[0] * x + v[1] * y + v[2] * z))
  }
  return [(1.49 * (light[0] - light[2])) / 16, (1.49 * (light[1] - light[3])) / 16]
}

export function sensilla(rig, q, pos) {
  const roll = rig.cf * pos[3] - rig.sf * pos[5],
    yaw = rig.sf * pos[3] + rig.cf * pos[5],
    y = pos[4]
  return rig.parts.map(([i, j, ua, ub, ha, hb, va, vb]) => {
    const c = cos(q[i]),
      s = sin(q[i]),
      speed = pos[j] / (rig.beat * rig.omega)
    const u = ua * c + ub * s,
      h = ha * c + hb * s,
      v = va * c + vb * s
    return [u, h, v, speed, speed * (u * roll + h * y + v * yaw)]
  })
}

function decode(state, sample, hz, step) {
  const [[ul, hl, vl, sl, l], [ur, hr, vr, sr, r]] = sample
  const norm = min(sl * sl, sr * sr)
  let reliable = norm / (norm + 0.00025),
    y = 0
  if (norm > 1e-8 && Math.abs(hl - hr) > 0.025) y = (r / sr - l / sl) / (hl - hr)
  else reliable = 0
  const u = ul * sl,
    v = vl * sl,
    du = ur * sr,
    dv = vr * sr
  const z = l + hl * sl * y,
    dz = r + hr * sr * y
  const row = [
    u * u + du * du,
    u * v + du * dv,
    v * v + dv * dv,
    u * z + du * dz,
    v * z + dv * dz,
    y * reliable,
    reliable,
  ]
  const { history, total } = state
  history.push(row)
  for (let i = 0; i < 7; i++) total[i] += row[i]
  while (history.length > round(1 / (step * max(160, hz)))) {
    const entry = history.shift()
    for (let i = 0; i < 7; i++) total[i] -= entry[i]
  }
  const [aa, ab, bb, ax, bx, ay, count] = total
  const det = aa * bb - ab * ab
  return det < 1 || count < 2 ? [0, 0, 0] : [ay / count, (bb * ax - ab * bx) / det, (aa * bx - ab * ax) / det]
}

export class Reflex {
  constructor(rig, init = null) {
    this.rig = rig
    this.state = init
      ? structuredClone(init)
      : {
          history: [],
          total: zeros(7),
          wings: [],
          ip: 0,
          ir: 0,
          visual: Array.from({ length: 80 }, () => [0, 0]),
          delay: Array.from({ length: 9 }, () => [0, 0, 0]),
          p: 0,
          r: 0,
          yaw: 0,
        }
    this.configure('intact')
  }
  configure(cut) {
    const { fanc: f, tp1 } = this.rig.HALdata
    const values = f.contacts.map((row, i) =>
      row.slice(0, 5).map((count, j) => (f.fields[i] === cut || f.muscles[j] === cut ? 0 : count)),
    )
    const map = (g) => values[0].map((v, j) => values.reduce((sum, row, i) => sum + row[j] * g[i], 0))
    this.common = map(this.rig.profiles[0])
    this.higher = map(this.rig.profiles[1])
    this.lower = map(this.rig.profiles[2])
    this.tp = tp1.mn.map((id) =>
      cut === 'tp1' ? 0 : tp1.contacts.reduce((s, row) => s + (row[3] === id ? row[4] : 0), 0) * 0.008,
    )
    this.cut = cut
    if (cut === 'slow') this.state.delay.push(...Array(32).fill(this.state.delay[0]))
  }
  update(sample, hz, light, wing) {
    const { cut, rig, common, higher, lower } = this,
      S = this.state
    const h = rig.step,
      g = rig.gains
    const rates = decode(S, sample, hz, h)
    S.wings.push(wing)
    while (S.wings.length > S.history.length) S.wings.shift()
    S.feedback = cut === 'wingCS' ? 0 : (g.wgain * S.wings.reduce((a, b) => a + b, 0)) / S.wings.length
    rates[1] += S.feedback
    rates[2] += S.feedback * (g.spinGain / g.wgain)
    S.delay.push(rates)
    const delayed = S.delay.shift()
    S.p = cut === 'haltere' ? 0 : cap(delayed[0], -240, 240)
    S.r = cut === 'haltere' ? 0 : cap(delayed[1], -280, 280)
    S.yaw = cut === 'haltere' ? 0 : cap(delayed[2], -240, 240)
    S.visual.push([light[0] - S.ip, light[1] - S.ir])
    const [vp, vr] = S.visual.shift()
    const alpha = cut === 'sky' ? 0 : g.vgain
    const cross = cut === 'uncoupled' ? 0 : g.cross
    const ip = S.ip
    S.ip = cap(ip + (S.p + cross * S.ir * S.yaw) * h + alpha * vp, -1.25, 1.25)
    S.ir = cap(S.ir + (S.r - cross * ip * S.yaw) * h + alpha * vr, -1, 1)
    const level = (S.ip / 0.213) ** 4,
      large = level / (1 + level)
    S.b1 = -(0.6931 + large * (0.3984 - 0.6931)) * S.ip * common[0] * 0.0036
    S.b2 = -(0.0075794 + large * (0.006293 - 0.0075794)) * S.p * common[1] * 0.00412
    S.pitch = cap(g.trim - S.b1 - S.b2, -0.65, 0.3)
    S.plane = cap(g.lift * S.b1 - g.off, 0, 0.72)
    const roll = g.kr * S.ir + g.kv * S.r
    S.tp = S.p * large * (0.0012 - 0.0005099)
    const other = large * (0.1616 * S.ip + 0.0005099 * S.p)
    S.amp = []
    S.tip = []
    for (let i = 0; i < 2; i++) {
      const w = i ? -roll : roll
      const v = higher.map((u, j) => max(0, w) * u + max(0, -w) * lower[j])
      S.amp.push(cap(0.72 * (v[0] + v[1]) * 0.002 - 1.28 * (v[2] + v[3] + v[4]) * 0.0018, -0.24, 0.18))
      const feather = cut === 'noFeather' ? 0 : g.feather
      S.tip.push(cap(other + S.tp * this.tp[i] + feather * (v[3] + v[4] + 0.08 * v[2]) * 0.005, -0.55, 0.64))
    }
    return S
  }
}
