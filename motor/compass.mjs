// A candidate wind + odor integration circuit in the central complex.
// No source position, heading angle or target vector is supplied to this module.
import graph from './compass.json' with { type: 'json' }
import { clip, vec, mean, positive } from './connect.mjs'
const { abs, tanh, cos, sin, PI, sqrt } = Math
const { groups, cells } = graph
const matrices = {}
for (const [key, triples] of Object.entries(graph.edges)) {
  const [src, dst] = key.split('>')
  const d = [],
    s = [],
    w = [],
    totals = vec(groups[dst].length)
  for (let i = 0; i < triples.length; i += 3) {
    d.push(triples[i])
    s.push(triples[i + 1])
    w.push(triples[i + 2])
    totals[triples[i]] += abs(triples[i + 2])
  }
  const post = Uint8Array.from(d),
    pre = Uint8Array.from(s)
  // Density normalization for spatially tuned inputs. Wind is unilateral on
  // each PFNa, so keep the absolute contact count there.
  const ref = mean(totals)
  const weights = Float64Array.from(w, (x, i) => x / (src === 'wind' ? ref : totals[d[i]]))
  matrices[key] = (x, y, k = 1) => {
    for (let i = 0; i < pre.length; i++) y[post[i]] += x[pre[i]] * weights[i] * k
  }
}
const pref = graph.pb.map((g) => (Math.sign(g) * (abs(g) - 0.75) * PI) / 4)
const direction = groups.pen.map((i) => (cells[i][2] === 1 ? 1 : -1))
const angularGain = Float64Array.from(pref, (t) => cos(t))
const angularShift = Float64Array.from(pref, (t) => sin(t))
function centre(row) {
  const x = mean(row)
  for (let j = 0; j < row.length; j++) row[j] -= x
}
const empty = () => Object.fromEntries(Object.keys(groups).map((k) => [k, vec(groups[k].length)]))
export class Compass {
  constructor() {
    Object.assign(this, empty())
    this.buf = empty()
    this.confidence = 0
    this.error = 0
    this.turnGain = 0
  }
  step(s, olf, cut = {}) {
    const { epg, delta, peg, pen, pen2, pfn, h, relay, goal, steer, speed, wind, odor, dn, buf } = this
    const { stripe, driftL = 0, driftR = 0 } = s
    const P = matrices
    // The visual stripe on the panorama projects onto overlapping columns.
    // Two quadrature components are sufficient for a sinusoidal panorama.
    const x = s.pathBearing?.[0] ?? (cut.blind || cut.compassVision ? 0 : (stripe?.[0] ?? 0))
    const y = s.pathBearing?.[1] ?? (cut.blind || cut.compassVision ? 0 : (stripe?.[1] ?? 0))
    const omega = tanh((s.rotation || 0) * 0.2)
    const excite = buf.epg.fill(0)
    P['epg>epg'](epg, excite, 0.56)
    P['delta>epg'](delta, excite, 0.5)
    P['pen>epg'](pen, excite, 0.4)
    P['pen2>epg'](pen2, excite, 0.24)
    centre(excite)
    for (let i = 0; i < epg.length; i++) {
      const visual = angularGain[i] * x + angularShift[i] * y
      const value = clip(0.16 + 0.64 * visual + excite[i])
      epg[i] += 0.45 * ((cut.EPG ? 0 : value) - epg[i])
    }
    P['epg>delta'](epg, delta.fill(0))
    P['epg>pen'](epg, pen.fill(0.18))
    P['epg>peg'](epg, peg.fill(0.18))
    P['delta>pen'](delta, pen, 0.62)
    P['delta>peg'](delta, peg, 0.62)
    for (let i = 0; i < pen.length; i++)
      pen[i] = cut.PEN ? 0 : clip(pen[i] * (1 + 0.6 * direction[i] * omega))
    for (let i = 0; i < peg.length; i++) peg[i] = clip(peg[i])
    P['peg>pen2'](peg, pen2.fill(0))
    // LNOa neurons inhibit PFNa. Antennal ON channels estimate wind from
    // +/- 45 degrees. No directional command is stored in the odor source.
    wind[0] = cut.LNOa ? 0 : driftL
    wind[1] = cut.LNOa ? 0 : driftR
    const magnitude = clip(wind[0] + wind[1])
    P['epg>pfn'](epg, pfn.fill(0), 0.18)
    P['delta>pfn'](delta, pfn, 0.82)
    centre(pfn)
    const inhibition = buf.pfn.fill(0)
    P['wind>pfn'](wind, inhibition)
    for (let i = 0; i < pfn.length; i++) {
      pfn[i] = cut.PFNa ? 0 : clip(0.36 + 1.52 * pfn[i]) * clip(magnitude + inhibition[i])
    }
    const od = clip(tanh(olf * 11))
    odor.fill(cut.FB5AB ? 0 : od)
    P['pfn>h'](pfn, h.fill(0))
    const odorIn = buf.h.fill(0)
    P['odor>h'](odor, odorIn)
    for (let i = 0; i < h.length; i++) h[i] = cut.hDeltaC ? 0 : h[i] * odorIn[i]
    // FC2 persistence is phenomenological. The input topology is fixed.
    P['h>relay'](h, relay.fill(0))
    centre(relay)
    if (cut.hRelay) relay.fill(0)
    const drive = buf.goal.fill(0)
    P['relay>goal'](relay, drive, 2.2)
    P['h>goal'](h, drive, cut.directGoal ? 0 : 0.35)
    P['odor>goal'](odor, drive, 0.04 * magnitude)
    centre(drive)
    for (let i = 0; i < goal.length; i++) {
      const rate = 0.09 * drive[i] - (0.09 * odor[0] * magnitude + 0.008) * goal[i]
      goal[i] = cut.FC2 ? 0 : goal[i] + rate
    }
    const heading = buf.steer.fill(0)
    P['epg>steer'](epg, heading, 0.2)
    P['delta>steer'](delta, heading, 0.8)
    centre(heading)
    P['goal>steer'](goal, steer.fill(0))
    P['relay>steer'](relay, steer, 0.4)
    centre(steer)
    let energy = 0
    // Nonlinear coincidence on the two offset PFL3 maps.
    for (let i = 0; i < steer.length; i++) {
      const z = steer[i]
      energy += z * z
      steer[i] = cut.PFL3 ? 0 : clip(0.2 + heading[i] * 1.8) * positive(z)
    }
    const opposing = buf.speed.fill(0)
    P['epg>speed'](epg, opposing, 0.2)
    P['delta>speed'](delta, opposing, 0.8)
    centre(opposing)
    P['goal>speed'](goal, speed.fill(0))
    P['relay>speed'](relay, speed, 0.4)
    centre(speed)
    for (let i = 0; i < speed.length; i++)
      speed[i] = cut.PFL2 ? 0 : clip(0.2 + opposing[i] * 1.8) * positive(speed[i])
    P['steer>dn'](steer, dn.fill(0))
    P['speed>dn'](speed, dn, 0.35)
    this.confidence = clip(9 * sqrt(energy / steer.length))
    this.error = tanh(20 * (dn[2] - dn[3] + 0.14 * (dn[0] - dn[1])))
    this.turnGain = clip(12 * mean(speed))
    return this.error
  }
}

// Reuse the very same MaleCNS projections for a separate candidate source
// of FC2 input. Keeping the split explicit permits separate interventions.
export const projectCompass = (edge, from, to, gain = 1) => matrices[edge](from, to, gain)
