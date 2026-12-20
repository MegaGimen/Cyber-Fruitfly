// Experimental, receptor-specific slow modulation for an isolated assay.
// The source is the preceding 10 ms OA spike raster of the full graph.
// Each transition uses traced contacts. No pose, label or target is read.
import db from './initiation.json' with { type: 'json' }
import ids from '../results/world/flight-pools.json' with { type: 'json' }
const { tanh, expm1 } = Math
const sum = (a) => a.reduce((v, x) => v + x, 0)
const interval = 0.01
const oaReferenceHz = 26 // same isolated-cell reference as whole.mjs
function visit(g, i, fn) {
  for (let k = g.ptr[i]; k < g.ptr[i + 1]; k++) {
    const v = g.links[k]
    fn(v & 262143, v >>> 18)
  }
}
function connect(g, A, B) {
  const rank = new Map(B.map((id, i) => [id, i]))
  const pairs = []
  for (const [i, id] of A.entries())
    visit(g, id, (dest, n) => {
      if (rank.has(dest)) pairs.push([i, rank.get(dest), n])
    })
  return pairs
}
export function extractCircuit(g) {
  const find = (name) => ids[name].map((body) => g.ids.indexOf(body))
  const oa = db.groups.oct
  const pam = [...find('PAM13'), ...find('PAM14')],
    mbon = find('MBON10')
  const drive = db.groups.drive
  if ([...pam, ...mbon].some((x) => x < 0) || mbon.some((i) => g.sign[i] >= 0))
    throw Error('MB compartment mismatch')
  const next = new Set(),
    d = new Set(drive),
    relay = []
  for (const src of mbon)
    visit(g, src, (j) => {
      if (!mbon.includes(j) && !d.has(j)) next.add(j)
    })
  for (const mid of next) {
    let match = false
    visit(g, mid, (dst) => {
      if (d.has(dst)) match = true
    })
    if (match) relay.push(mid)
  }
  const groups = { oa, pam, mbon, relay, drive }
  const paths = {}
  for (const [src, dst] of [
    ['oa', 'pam'],
    ['pam', 'mbon'],
    ['mbon', 'relay'],
    ['relay', 'drive'],
  ])
    paths[src] = connect(g, groups[src], groups[dst])
  return { groups, paths, relaySigns: relay.map((i) => g.sign[i]) }
}
const denominators = (group, edges) => {
  const v = new Float64Array(group.length)
  for (const [, idx, count] of edges) v[idx] += count
  return v
}
export class FlightModulation {
  constructor(core, circuit, { gain = 1, kinetics = 'optical', block = null } = {}) {
    if (!Number.isFinite(gain) || gain < 0 || !['optical', 'electrical'].includes(kinetics))
      throw Error('Invalid gain or kinetics')
    this.core = core
    this.data = circuit
    const { groups: g, paths: p } = circuit
    this.gain = gain
    // Lv et al. (2024), Fig. 2. These are two indicator response
    // envelopes under stimulation, NOT in vivo OAMB rate constants.
    this.tauOn = kinetics === 'optical' ? 0.34 : 0.6
    this.tauOff = kinetics === 'optical' ? 5.9 : 9.4
    this.block = block
    this.pamInput = new Float64Array(g.pam.length)
    this.pam = new Float64Array(g.pam.length)
    this.release = new Float64Array(g.mbon.length)
    this.relay = new Float64Array(g.relay.length)
    this.returned = new Float64Array(g.drive.length)
    this.pamN = denominators(g.pam, p.oa)
    this.mbN = denominators(g.mbon, p.pam)
    this.typical = sum(denominators(g.relay, p.mbon)) / g.relay.length
    this.oaPresynaptic = Array.from(new Set(p.oa.map((e) => g.oa[e[0]])))
    this.previousSpikes = 0
  }
  add(input, unloaded) {
    const { groups, paths: p, relaySigns } = this.data
    const rates = this.rates
    const step = rates ? this.seconds : interval
    const spikes = this.core?.spikes
    this.previousSpikes = rates ? null : this.oaPresynaptic.reduce((n, id) => n + spikes[id], 0)
    // A first-order occupancy proxy, driven only by OA spikes arriving
    // through measured edges. Unconnected cells have no drive.
    const stim = this.pamInput.fill(0)
    if (this.block !== 'OAMB')
      for (const [i, j, n] of p.oa) {
        // Experimental alternative. Inputs are normalized rates from the
        // same OA population. Never substitute them for an observed raster.
        stim[j] += n * (rates ? rates[i] * oaReferenceHz * step : spikes[groups.oa[i]])
      }
    for (let j = 0; j < this.pam.length; j++) {
      const bind = stim[j] / ((this.pamN[j] || 1) * oaReferenceHz * step * this.tauOn)
      const rate = bind + 1 / this.tauOff
      this.pam[j] += -expm1(-step * rate) * (bind / rate - this.pam[j])
    }
    // Local change relative to an assumed ongoing GABAergic tone. A
    // decrease in inhibition can disinhibit downstream recipients. These
    // variables are not asserted to be individual measured spike rates.
    this.release.fill(0)
    if (this.block !== 'PAM')
      for (const [i, j, n] of p.pam) this.release[j] += (this.pam[i] * n) / this.mbN[j]
    this.relay.fill(0)
    if (this.block !== 'MBON')
      for (const [i, j, n] of p.mbon) this.relay[j] += (this.release[i] * n) / this.typical
    for (let i = 0; i < this.relay.length; i++) this.relay[i] = tanh(this.relay[i]) * relaySigns[i]
    this.returned.fill(0)
    for (const [i, j, n] of p.relay) this.returned[j] += (this.relay[i] * n) / 17
    for (let i = 0; i < input.length; i++) {
      // Wing activity and tarsal load give a continuous local state
      // signal. No takeoff count or time since any event enters it.
      const v = this.gain * unloaded * tanh(this.returned[i])
      this.returned[i] = v
      input[i] += v
    }
  }
}
