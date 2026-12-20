// Low-frequency spontaneous EPSPs. The reported 0.75 s time constant
// belongs to walking reorientations, not to an identified ion channel.
// Their candidate site and conductance are hypotheses. A random draw
// never specifies a motor command, an angle, a direction or a duration.
import graph from './compass.json' with { type: 'json' }
import { clip, vec } from './connect.mjs'
const { exp, imul, log } = Math
const count = graph.groups.steer.length
const edges = graph.edges['steer>dn']
const trans = Array.from({ length: count }, () => vec(4))
for (let k = 0; k < edges.length; k += 3) trans[edges[k + 1]][edges[k]] = edges[k + 2]
export class Fluctuation {
  constructor(seed, id) {
    this.seed = (seed ^ imul(id, 0x93a793c3)) >>> 0
    this.dn = vec(4)
    this.hazard = -log(this.random())
    this.events = this.active = this.current = 0
  }
  random() {
    this.seed = (imul(1664525, this.seed) + 1013904223) >>> 0
    return (this.seed + 0.5) / 4294967296
  }
  step(s, dt, cut) {
    const d = this.dn
    // Exact decay, including the part of the step after each event.
    const tau = 0.075,
      period = 0.75
    const decay = exp(-dt / tau)
    for (let j = 0; j < 4; j++) d[j] *= decay
    this.hazard -= dt / period
    while (this.hazard <= 0) {
      const k = Math.floor(this.random() * count)
      const current = exp((this.hazard * period) / tau)
      if (!cut.PFL3 && !cut.fluctuation) for (let j = 0; j < 4; j++) d[j] += current * trans[k][j]
      this.events++
      this.hazard -= log(this.random())
    }
    if (cut.PFL3 || cut.fluctuation) d.fill(0)
    const lateral = d[2] - d[3] + (cut.DNa03 ? 0 : 0.14 * (d[0] - d[1]))
    // Candidates are pooled on the same two sides as the path integrator.
    // Opposing sensory currents can still reverse or suppress the effect.
    const conductance = clip(s.foot) * (s.wake ?? 1) * clip(1 - s.stroke)
    this.current = cut.DNa02 ? 0 : (conductance * lateral) / 13.4
    return this.current
  }
}
