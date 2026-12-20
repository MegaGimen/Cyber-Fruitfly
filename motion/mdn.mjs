// Experimental population coupling and T3 inhibition. Never read position,
// wall side, stimulus labels, yaw, movement outcome or the acquisition clock.
import map from './retreat.json' with { type: 'json' }
import labels from './mdn-matches.json' with { type: 'json' }
import { VisualLegs } from './physiology.mjs'
import { gain, leg, types, mean } from '../motor/connect.mjs'
const { tanh, max, exp, log1p } = Math
const chosen = new Set(
  labels.mcns.filter((q) => q.type === 'IN12B003' && q.somaNeuromere === 'T3').map((q) => q.bodyId),
)
const relays = map.groups.relay.map((k) => map.cells[k])
const rank = []
for (const [i, x] of relays.entries()) if (chosen.has(x[0])) rank.push(i)
if (chosen.size !== 2 || rank.length !== 2 || rank.some((i) => relays[i][3] !== -1))
  throw Error('inhibitory identity')
function connections(k, input) {
  const rows = [],
    v = map.edges[k]
  for (let i = 0; i < v.length; i += 3) {
    const index = rank.indexOf(v[i + (input ? 0 : 1)])
    if (index < 0) continue
    const p = input ? v[i + 1] : v[i]
    const weight = v[i + 2]
    const cell = input ? map.cells[map.groups.mdn[p]] : relays[rank[index]]
    rows.push({ index, p, weight, effective: weight * cell[3] })
  }
  return rows
}
const pre = connections('mdn>relay', true),
  post = connections('relay>legMN', false)
const targets = Array.from(new Set(post.map((q) => q.p)))
const rate = (raw, i) => 60 * tanh(max(0, (raw * gain.legMN[i]) / 110 - 1) / 60)
const flex = types.legMN.map((t) => /flexor|anterior rotator|promotor/.test(t))
const actuator = leg.legMN
export const footprint = {
  sources: rank.map((i) => relays[i][0]),
  afferentContacts: pre.reduce((v, a) => v + a.weight, 0),
  efferentContacts: post.reduce((v, a) => v + a.weight, 0),
  targetCells: targets.length,
}
// A gap-only update preserves the sum, unlike feedforward excitation.
// Its strength is a sensitivity parameter, not an EM-derived conductance.
const relaxation = -log1p(-0.27)
export function equalize(v, amplitude) {
  if (!amplitude) return
  const mu = mean(v),
    keep = exp(-relaxation * amplitude)
  for (let i = 0; i < v.length; i++) v[i] = mu + keep * (v[i] - mu)
}
export class LinkedLegs extends VisualLegs {
  addCircuit({ gap = 1, rateScale = 35 } = {}) {
    this.linkGain = gap
    this.relayScale = rateScale
    this.suppression = new Float64Array(2)
    this.suppressionInput = new Float64Array(2)
    this.inhibitory = new Float64Array(map.groups.legMN.length)
    this.deltaRate = new Float64Array(6)
    this.atExtensor = new Float64Array(6)
    this.jointChange = new Float64Array(6)
    return this
  }
  touchDrive(s, cut) {
    // Couple remaining activity of MDNs before the next chemical input.
    if (!cut.MDNgap) equalize(this.mdn, this.linkGain)
    super.touchDrive(s, cut)
    const x = this.suppression,
      y = this.suppressionInput.fill(0)
    for (const edge of pre) y[edge.index] += edge.effective * this.mdn[edge.p]
    for (let i = 0; i < 2; i++) x[i] += 0.19 * ((cut.IN12B003 ? 0 : tanh(max(0, y[i]) / 165)) - x[i])
    const u = this.inhibitory.fill(0)
    for (const e of post) u[e.p] += e.effective * x[e.index] * this.relayScale
  }
  motor(cut) {
    super.motor(cut)
    this.deltaRate.fill(0)
    this.atExtensor.fill(0)
    this.jointChange.fill(0)
    // Evaluate the same membrane response with and without the additional
    // signed input at each target. The unchanged part of the projection
    // was already computed in Legs.motor; apply its difference exactly once.
    for (const i of targets) {
      const k = actuator[i],
        q = this.inhibitory[i]
      if (q === 0 || cut.legMN || cut.leg === k || (cut.extensorOnly && types.legMN[i] !== 'Ti extensor MN'))
        continue
      const before = this.mIn[i],
        delta = 0.54 * (rate(before + q, i) - rate(before, i))
      this.mIn[i] = before + q
      this.mn[i] += delta
      const change = delta * (flex[i] ? 1 : 0.4)
      this.rate[k] += change
      this.deltaRate[k] += change
      if (types.legMN[i] === 'Ti extensor MN') {
        this.atExtensor[k] += q
        this.jointChange[k] += delta
      }
    }
  }
}
export function linkLegs(brain, params = {}) {
  const q = brain.legs
  if (!q.image) throw Error('visual preparation not installed')
  if (q instanceof LinkedLegs) throw Error('linked twice')
  return Object.setPrototypeOf(q, LinkedLegs.prototype).addCircuit(params)
}
