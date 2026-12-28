// A dark feature detector per LC10a field. The stimulus is a retinal arc
// with an elevation and width. There is no object label or bearing input.
import rf from '../motor/retina.json' with { type: 'json' }
import { project as P, clip, side, settle } from '../motor/connect.mjs'
const { exp, sin, cos, atan2, PI, abs, max, tanh } = Math
const kernel = (theta, w) => exp(-0.5 * (theta / w) ** 2)
const receptive = rf.lc.map(([az, el]) => {
  const center = new Float64Array(180),
    dog = new Float64Array(180)
  let c = 0,
    s = 0
  for (let i = 0; i < 180; i++) {
    const dx = ((2 * i - 179 - az) * PI) / 180
    const theta = (atan2(sin(dx), cos(dx)) * 180) / PI
    c += center[i] = kernel(theta, 8)
    s += dog[i] = kernel(theta, 28)
  }
  for (let i = 0; i < 180; i++) {
    center[i] /= c
    dog[i] = center[i] - dog[i] / s
  }
  return { center, dog, el }
})
// Same retinal geometry as motor/pursuit.mjs, but recipient-specific P1
// feedback and per-body-ID lesions. The original file stays frozen for the
// survival3 historical controller and its independent checksum tests.
import anatomy from '../motor/projections.json' with { type: 'json' }
import social from './social.json' with { type: 'json' }
const ids = (name) => anatomy.groups[name].map((i) => anatomy.cells[i][0])
const smpIds = ids('smp'),
  ttuIds = ids('tutu'),
  lcIds = ids('lc')
export function visualUpdate(b, s, cut) {
  const blocked = cut.bodyIds ? new Set(cut.bodyIds) : null
  const state = this.corticalInput
  const { lc, base } = b
  const { tutu, pc, smp, gate, history } = this
  const u = this.depolarization
  for (let i = 0; i < pc.length; i++) {
    const ix = social.views.pcVisual[i]
    const id = social.cells[social.groups.pc[ix]][0]
    pc[i] = cut.P1 || blocked?.has(id) ? 0 : state[ix]
  }
  P['pc1vis>smp'](pc, u.fill(0), 1 / 340)
  settle(smp, u, 0.16, cut.SMP054 ? 0 : 1)
  if (blocked) for (let i = 0; i < smp.length; i++) if (blocked.has(smpIds[i])) smp[i] = 0
  P['lc>tutu'](lc, u.fill(0.33), 1 / 2150)
  P['smp>tutu'](smp, u, 1 / 860)
  settle(tutu, u, 0.32, cut.TuTu ? 0 : 1)
  if (blocked) for (let i = 0; i < tutu.length; i++) if (blocked.has(ttuIds[i])) tutu[i] = 0
  P['tutu>lc'](tutu, gate.fill(0), 1 / 100)
  const pix = cut.blind ? [] : s.pixels
  let peak = 0,
    c0 = 0,
    c1 = 0,
    shift0 = 0,
    shift1 = 0
  for (let i = 0; i < lc.length; i++) {
    const { center, dog, el } = receptive[i]
    let c = 0,
      h = 0
    for (let k = 0; k < pix.length; k++) {
      const j = pix[k]
      const dy = s.elevation ? max(0, abs(el - s.elevation[j]) - s.radius[j]) : 0
      const intensity = dy ? kernel(dy, 29) : 1
      c += center[j] * intensity
      h += dog[j] * intensity
    }
    base[i] += 0.0799556 * (c - base[i])
    const response = max(h, 0) * (0.35 + 1.3 * abs(c - base[i])) * clip(1.21 + gate[i], 0.25, 1.25)
    lc[i] += 0.5654018 * (response - lc[i])
    if (cut.LC10a || blocked?.has(lcIds[i])) lc[i] = 0
    peak = max(peak, lc[i])
    // Compare occupancy of peripheral vs frontal fields with a delayed
    // copy. No angular velocity or eye direction comes from the world.
    const error = (abs(rf.lc[i][0]) - 25) / 25
    if (side.lc[i] === 0) {
      c0 += lc[i]
      shift0 += (lc[i] - history[i]) * error
    } else {
      c1 += lc[i]
      shift1 += (lc[i] - history[i]) * error
    }
    history[i] += 0.24 * (lc[i] - history[i])
  }
  // Efference copy hypothesis. The detailed copy pathway remains unresolved.
  const run = clip((b.r[0] + b.r[1]) / 25)
  this.gains[0] = 0.83 + 0.32 * run + 0.26 * tanh(shift0 / (0.1 + c0))
  this.gains[1] = 0.83 + 0.32 * run + 0.26 * tanh(shift1 / (0.1 + c1))
  return peak
}
