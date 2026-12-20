// Graded model of transient image change and motion opponent input.
// No shape label, position, velocity or predicted crossing time enters it.
import net from './contacts.json' with { type: 'json' }
import leg from '../motor/projections.json' with { type: 'json' }
import central from '../motor/periphery.json' with { type: 'json' }
import { clip, mean } from '../motor/connect.mjs'
import { projectors } from '../motor/subgraph.mjs'
import { columns as n, rad, azimuth } from './retina.mjs'
const { P, vec, relax } = projectors(net)
const { min, max, abs, floor, round, sin, tanh, exp, cos } = Math
const tags = (k) => net.groups[k].map((i) => net.cells[i])
const tonic = net.groups.pause.map((i) => central.groups.halt.indexOf(i))
if (tonic.some((i) => i < 0) || leg.groups.mdn.some((i, j) => i !== net.groups.backward[j]))
  throw Error('unaligned motor map')
const positions = (k) =>
  tags(k).map(([id, type, side, nt, [az, el]]) => {
    const j = round((az + 179) / 2)
    return {
      j,
      el,
      bright: type === 'T4b',
      side: az >= 0 ? 1 : -1,
      frontal: max(0, cos(az * rad)),
      lateral: sin(az * rad) ** 2,
    }
  })
const flow = positions('motion'),
  field = positions('spot'),
  loom = positions('approach'),
  sides = positions('integrator')
const speed = central.edges['halt>speed']
const inputMass = vec('bridge')
for (let i = 0; i < net.edges['approach>bridge'].length; i += 3)
  inputMass[net.edges['approach>bridge'][i]] += net.edges['approach>bridge'][i + 2]
const sensitivity = Float64Array.from(inputMass, (n) =>
  clip(Math.sqrt(mean(inputMass) / Math.max(1, n)), 0.5, 3),
)
const rates = () => new Float64Array(n)
function sample(v, j) {
  const k = floor(j),
    t = j - k
  return v[(k + n) % n] * (1 - t) + v[(k + n + 1) % n] * t
}
export class Approach {
  constructor(opt = {}) {
    this.initialSurround = opt.initialSurround ?? false
    this.dynamic = opt.edges ?? false
    this.short = opt.rapid ?? false
    this.tripod = opt.tripod ?? false
    this.inputScale = opt.scale ?? 1
    this.depression = opt.depression ?? 0
    this.highpass = opt.highpass ?? 0
    this.adapted = vec('approach')
    this.transferred = vec('approach')
    this.available = vec('approach').fill(1)
    for (const name of Object.keys(net.groups)) this[name] = vec(name)
    this.previous = rates()
    this.adaptation = rates()
    this.local = rates()
    this.bright = rates()
    this.dark = rates()
    this.contrast = rates()
    this.leading = rates()
    this.transit = rates()
    this.mapped = this.parallel = 0
    this.motionIn = vec('integrator')
    this.spotIn = vec('integrator')
    this.slowIn = vec('slow')
    this.loomIn = vec('approach')
    this.ascending = vec('bridge')
    this.haltInput = vec('haltIN')
    this.mdn = vec('backward')
    this.stop = vec('pause')
    this.speeds = new Float64Array(2)
    this.initial = false
    this.slowing = this.expansion = this.size = this.previousSize = this.looming = this.observation = 0
  }
  read(eye, angular, dt, cut) {
    const novelty = -Math.expm1(-dt / 0.065)
    // Align the delayed trace via the observer's angular proprioception.
    const shift = cut.visualReafference ? 0 : (angular * dt) / (2 * rad)
    const previous = this.previous,
      v = eye.dark
    let area = 0
    for (let i = 0; i < n; i++) {
      const smear = (v[(i + n - 1) % n] + 2 * v[i] + v[(i + 1) % n]) / 4
      this.local[i] = smear
      area += smear * 2
      this.adaptation[i] = this.initial ? sample(previous, i + shift) : smear
    }
    const cur = this.local,
      prior = this.adaptation
    for (let i = 0; i < n; i++) {
      const side = azimuth(i) > 0 ? 1 : -1
      const j = (i + side * 2 + n) % n,
        k = (i - side * 2 + n) % n
      // Opponent Hassenstein-Reichardt correlators across a 4° baseline.
      this.dark[i] = max(0, prior[j] * cur[k] - prior[k] * cur[j])
      this.bright[i] = max(0, (1 - prior[j]) * (1 - cur[k]) - (1 - prior[k]) * (1 - cur[j]))
      this.contrast[i] = abs(cur[i] - prior[i])
      previous[i] = prior[i] + novelty * (cur[i] - prior[i])
    }
    const size = this.initial ? this.previousSize : area
    const delta = (area - size) / dt
    this.previousSize = area
    this.initial = true
    this.size = area
    // Small angular fluctuations are smoothed before rectification.
    const rise = this.short ? -Math.expm1(-dt / 0.019) : novelty
    this.expansion += (delta - this.expansion) * rise
    this.looming += rise * (max(0, this.expansion) - this.looming)
    // Bilateral motion detectors and spot transients use the same elevation.
    for (let i = 0; i < flow.length; i++) {
      const { j, el, bright } = flow[i]
      const a = clip((eye.upper[j] - el + 5) / 10) * clip((el - eye.lower[j] + 5) / 10)
      this.motion[i] = cut.T4T5 || cut.blind ? 0 : a * (bright ? this.bright[j] : this.dark[j])
    }
    for (let i = 0; i < field.length; i++) {
      const { j, el } = field[i]
      const h = eye.upper[j] - eye.lower[j]
      const a = clip((eye.upper[j] - el + 6) / 12) * clip((el - eye.lower[j] + 6) / 12)
      const size = clip(h / 10) * (0.015 + 0.985 * exp(-max(0, h - 10) / 19))
      this.spot[i] = cut.T2T3 || cut.blind ? 0 : size * a * this.contrast[j]
    }
    P['motion>integrator'](this.motion, this.motionIn.fill(0), 1 / 20)
    P['spot>integrator'](this.spot, this.spotIn.fill(0), 1 / 24)
    for (let i = 0; i < this.integrator.length; i++) {
      const side = sides[i]
      const local = this.motionIn[i],
        spot = this.spotIn[i]
      // Back-to-front selectivity is strongest laterally. The inferred
      // inhibitory gain is not an assignment to an identified interneuron.
      const coincident = (0.22 + 0.78 * clip(4 * spot)) * local
      // Approximate the vertical suppressive surround across the
      // dendritic field. Evaluate the extent of all occupied columns
      // within 20 degrees. A single centre column misses the leading edge.
      let h = 0
      for (let u = -10; u <= 10; u++) {
        const k = (side.j + u + n) % n
        h = max(h, eye.upper[k] - eye.lower[k])
      }
      const surround = this.initialSurround
        ? 0.02 + 0.98 * exp(-max(0, eye.upper[side.j] - eye.lower[side.j] - 10) / 21)
        : 0.015 + 0.985 * exp(-max(0, h - 10) / 10)
      const input =
        surround * (spot * (0.18 + 0.56 * side.frontal) + coincident * (0.45 + 1.8 * side.lateral))
      this.integrator[i] += 0.34 * ((cut.LPLC1 ? 0 : tanh(input)) - this.integrator[i])
    }
    P['integrator>slow'](this.integrator, this.slowIn.fill(0), 1 / 74)
    relax(this.slow, this.slowIn, 0.24, cut.PLP219)
    P['slow>haltIN'](this.slow, this.haltInput.fill(0), 1 / 45)
    relax(this.haltIN, this.haltInput, 0.24, cut.haltIN)
    P['haltIN>pause'](this.haltIN, this.stop.fill(0), 1 / 1.6)
    relax(this.pause, this.stop, 0.25, cut.halt)
    this.speeds.fill(0)
    for (let i = 0; i < speed.length; i += 3)
      this.speeds[speed[i]] -= (this.pause[tonic[speed[i + 1]]] * speed[i + 2]) / 520
    this.mapped = 0.5 * (-tanh(this.speeds[0]) - tanh(this.speeds[1]))
    // The direct anatomical path to GNG458 is absent and the two-hop
    // candidate is strongly lateralized. Retain the measured PLP219
    // slowing effect as a distinct, individually ablatable net input.
    this.parallel = cut.parallelStop || cut.halt ? 0 : tanh(8 * mean(this.slow))
    this.slowing = clip(0.23 * this.mapped + this.parallel)
    // A separate visual expansion pathway. LC16 has no direct chemical
    // edge to any of the four traced MDNs in this specimen.
    const growth = this.short ? clip((this.looming - 14) / 54) : clip((this.looming - 18) / 72)
    if (this.dynamic) {
      for (let j = 0; j < n; j++) this.leading[j] = max(0, cur[j] - prior[j])
      for (let j = 0; j < n; j++) {
        let v = 0
        for (let offset = -6; offset <= 6; offset++)
          v += this.leading[(j + n + offset) % n] * (7 - abs(offset))
        this.transit[j] = clip(v / 14)
      }
    }
    for (let i = 0; i < loom.length; i++) {
      const { j, el, frontal } = loom[i]
      const elevation = clip((eye.upper[j] - el + 9) / 18) * clip((el - eye.lower[j] + 9) / 18)
      let current = growth * frontal * cur[j]
      if (this.dynamic) {
        // LC16 also responds to moving bars. Pool transient darkening
        // across the RF. The delayed angular image has been shifted
        // by proprioception; depth and wall velocity are not inputs.
        const edge = cut.darkEdge ? 0 : this.transit[j]
        current = (current + edge * (0.25 + 0.75 * frontal)) * this.inputScale
      }
      this.loomIn[i] = current * elevation
    }
    relax(this.approach, this.loomIn, this.short ? 0.58 : 0.3, cut.LC16 || cut.blind)
    this.project(dt, cut)
  }
  project(dt, cut) {
    // A fitted, reversible activity-dependent reduction at the LC16
    // output. The exact biological locus of the transient is not known.
    const depletion = cut.sustained ? 0 : this.depression
    for (let i = 0; i < this.approach.length; i++) {
      const firing = this.approach[i]
      this.transferred[i] = firing * this.available[i]
      if (this.highpass && !cut.sustained) {
        this.transferred[i] = max(0, firing - this.adapted[i])
        this.adapted[i] += -Math.expm1(-dt / this.highpass) * (firing - this.adapted[i])
      }
      if (!depletion) {
        this.available[i] = 1
        continue
      }
      const total = 1 + depletion * firing
      this.available[i] += -Math.expm1(-total * dt) * (1 / total - this.available[i])
    }
    P['approach>bridge'](this.transferred, this.ascending.fill(0), 1 / 60)
    if (this.dynamic && !cut.inputMass)
      for (let i = 0; i < sensitivity.length; i++) this.ascending[i] *= sensitivity[i]
    relax(this.bridge, this.ascending, this.short ? 0.56 : 0.27, cut.visualRelay)
    P['bridge>backward'](this.bridge, this.mdn.fill(0), 1 / 8)
    relax(this.backward, this.mdn, this.short ? 0.57 : 0.28, cut.MDN)
    this.observation = mean(this.backward)
  }
}
