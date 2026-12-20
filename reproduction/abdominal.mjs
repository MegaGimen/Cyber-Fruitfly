// Independent spinal circuit. Body IDs are MANC v1.0, distinct from the
// two whole CNS specimens. See extract_abdominal.py for alternatives.
import m from './abdominal.json' with { type: 'json' }
import { clip, vec, mean } from '../motor/connect.mjs'
import { mix } from '../endocrine/brain.mjs'
const { exp, expm1, max, min, tanh, log } = Math
const logistic = (u) => 1 / (1 + exp(-u))
const buffer = (k) => vec(m.groups[k].length)
// The four original MANC cells have excitatory predictions. One candidate
// homolog in MaleCNS has a conflicting transmitter assignment. Do not
// overwrite it. The two projections are selectable for the whole assay.
function connect(alt = false) {
  const paths = alt ? m.matchedEdges : m.edges
  const result = {}
  for (const [key, triples] of Object.entries(paths)) {
    const [source] = key.split('>')
    const g = m.groups[source]
    const e = Float64Array.from(triples)
    for (let i = 0; i < e.length; i += 3) {
      const k = g[e[i + 1]]
      const nt = alt ? m.matchedMaleCNS[k]?.[4] : m.nodes[k][3]
      // The sign of glutamate cannot be decided from anatomy alone.
      e[i + 2] *= nt === 'acetylcholine' ? 1 : nt === 'gaba' ? -1 : 0
    }
    result[key] = (x, y, scale = 1) => {
      for (let i = 0; i < e.length; i += 3) y[e[i]] += scale * e[i + 2] * x[e[i + 1]]
    }
  }
  return result
}
const primary = connect(),
  matched = connect(true)
const variation = [0.97, 1.03, 1.015, 0.985]
export class AbdominalCord {
  constructor() {
    this.calmodulin = buffer('crz')
    this.camp = buffer('crz')
    this.crz = buffer('crz')
    this.output = buffer('duct')
    this.synapse = buffer('duct')
    this.cdn = buffer('cdn')
    this.accumulator = buffer('cdn')
    this.hind = buffer('motor')
    this.input = buffer('drive')
    this.rise = this.gate = this.population = this.ssft = this.release = 0
    this.activity = this.suppression = this.contact = this.kinase = 0
    this.tau = 0
    this.dopamine = 1
  }
  step(pressure, alarm, cut, dt = 0.01) {
    const P = cut.homolog ? matched : primary
    const { calmodulin: cam, camp, crz, synapse: u, output, cdn, accumulator, kinase, hind, input } = this
    const stimulus = cut.genitalPiezo ? 0 : clip(pressure)
    const signal = mix(this.contact, stimulus, 0.25, dt)
    const rise = max(0, signal - this.contact)
    this.contact = signal
    // Receptor activation primes the kinase. Slow dephosphorylation
    // continues while electrical activity is experimentally suppressed.
    u.fill(0)
    if (!cut.recurrence) P['crz>crz'](crz, u, 1 / 302)
    P['cdn>crz'](cdn, u, 1 / 80)
    for (let i = 0; i < crz.length; i++) {
      cam[i] = clip((cam[i] + rise) * exp(-dt / (209 * variation[i])))
      const available = cut.highCaMKII ? 0 : cut.lowCaMKII ? 1 : 1 / (1 + (cam[i] / 0.25) ** 18)
      const enable = cut.vCrz || cut.crzCell === i ? 0 : signal * available
      const recurrent = tanh(u[i])
      camp[i] = mix(camp[i], cut.cAMP ? 0 : enable * (1 + 0.46 * recurrent), 120, dt)
      const excitation = logistic(37 * (camp[i] + 0.11 * recurrent - 0.47))
      crz[i] = mix(crz[i], enable * excitation, 0.84, dt)
    }
    this.population = mean(crz)
    this.gate = mix(this.gate, clip(this.population * 1.15), this.population > this.gate ? 6.5 : 1500, dt)
    // The four-to-23 projection records a candidate efferent drive, not a
    // 5-HT receptor label. Keep the unassigned serotonergic step separate.
    P['crz>duct'](crz, u.fill(0), 1 / 152)
    for (let i = 0; i < output.length; i++)
      output[i] = mix(output[i], cut.ductProjection ? 0 : max(0, tanh(u[i])), 1.6, dt)
    this.ssft = mix(this.ssft, cut.ssft ? 0 : signal * clip(mean(output) * 1.3), 76, dt)
    // Gautham et al. Extended Data 3. An input to a leaky integrator
    // changes its asymptotic amplitude as well as its time course. The
    // slow dopaminergic dynamics and the tonic input are assumptions.
    this.dopamine = mix(this.dopamine, 1 - signal, signal > 0.5 ? 870 : 120, dt)
    this.kinase = mix(kinase, cut.lowCDN ? 0 : cut.highCDN ? 1 : this.dopamine, 2.4, dt)
    this.tau = 0.2 + 28 / (1 + ((cut.copDA ? 0 : this.kinase) / 0.25) ** 4)
    // Functional gain reflects the ~8-fold change with silencing in
    // Extended Data 7. The two direct contacts alone are not its mechanism.
    const modulator = cut.crzGain ? 1 / 8 : (1 + 7 * this.gate) / 8
    input.fill(cut.shutdownDN ? 0 : clip(alarm))
    P['drive>cdn'](input, u.fill(0), 1 / 235)
    P['crz>cdn'](crz, u, 1 / 175)
    P['cdn>cdn'](cdn, u, 1 / 120)
    for (let i = 0; i < cdn.length; i++) {
      const drive = modulator * (0.025 * signal + max(0, u[i]) * 0.19)
      const on = !(cut.copGABA || cut.CDN || cut.cdnCell === i)
      accumulator[i] = mix(accumulator[i], on ? drive * this.tau : 0, this.tau, dt)
      cdn[i] = on ? clip(accumulator[i]) : 0
    }
    this.activity = mean(cdn)
    P['cdn>motor'](cdn, u.fill(0), 1 / 70)
    for (let j = 0; j < hind.length; j++)
      hind[j] = mix(hind[j], cut.cdnMotor ? 0 : max(0, -tanh(u[j])), 0.21, dt)
    this.suppression = mean(hind)
    this.release = mix(this.release, logistic(62 * (this.suppression - 0.34)), 0.22, dt)
    return this
  }
}
