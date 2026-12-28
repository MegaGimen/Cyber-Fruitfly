// Adult female BANC v888. Johnston's organ receives the previous 10 ms
// waveform in chronological order. Within a millisecond every connection
// reads the same presynaptic interval. No interval labels, song types,
// partner attributes, angular positions or mating scores enter this graph.
import { acousticPerMs, receiverState, transduceSound } from './arista.mjs'
import net from './auditory.json' with { type: 'json' }
import back from './auditory_return.json' with { type: 'json' }
import base from '../reproduction/banc.json' with { type: 'json' }
import { mean } from '../motor/connect.mjs'
const { cells, edges, groups } = net
const { min, max, abs, tanh, expm1, sqrt } = Math
const ears = ['JO-A', 'JO-B']
const existing = ['vpo', 'vpoEN', 'pC2l', 'reject', 'pC1']
for (const key of existing) {
  if (
    groups[key].length !== base.groups[key].length ||
    groups[key].some((id, i) => id !== base.cells[base.groups[key][i]][0])
  )
    throw Error('BANC ordering ' + key)
}
const output = ['relay', 'parallel', 'vpoEN', 'pC2l', 'vpo', 'reject']
const vector = (k) => new Float64Array(groups[k].length)
const buffers = (keys) => Object.fromEntries(keys.map((k) => [k, vector(k)]))
const tags = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.map((i) => cells[i][1])]))
const receiving = output.concat('pC1')
const destinations = Object.fromEntries(receiving.map((k) => [k, []]))
const conductance = buffers(output),
  total = buffers(output)
// Candidate efficacy of one standard fluctuation in independent inputs.
// Estimated sum-of-squares and absolute-count scales are frozen in the
// intact graph. Do not rescale after lesions.
const hz = (k) => (k === 'pC1' ? 20 : ears.includes(k) ? 200 : 100)
const functional = new Set(['vpoEN>vpo', 'pC2l>vpo', 'pC2l>reject', 'vpoEN>reject'])
// Existing feedforward and recurrent auditory currents share exactly
// the same ports as the omitted return projections. No additional copy
// of a pC1, vpoDN or rejection neuron is created here.
for (const [k, row] of [...Object.entries(edges), ...Object.entries(back.edges)]) {
  const extra = Object.hasOwn(back.edges, k)
  if (extra && (Object.hasOwn(edges, k) || Object.hasOwn(base.edges, k)))
    throw Error('Duplicated auditory projection ' + k)
  const [src, dst] = k.split('>')
  const n = row.length / 3
  const reference = hz(src)
  const pre = new Uint16Array(n),
    post = new Uint16Array(n),
    predicted = new Int32Array(n),
    weight = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const j = (post[i] = row[i * 3]),
      r = (pre[i] = row[i * 3 + 1]),
      size = row[i * 3 + 2]
    predicted[i] = size * cells[groups[src][r]][3]
    weight[i] = functional.has(k) ? size : predicted[i]
    if (extra) {
      if (size <= 0 || j >= groups[dst].length || r >= groups[src].length ||
          size > back.fullInputs[dst][j] || groups[src][r] === groups[dst][j])
        throw Error('Invalid return edge ' + k)
    } else {
      // Keep the legacy count-linear comparator denominators intact.
      conductance[dst][j] += size * size
      total[dst][j] += size
    }
  }
  destinations[dst].push({
    src,
    extra,
    descending: src === 'vpo' || src === 'reject',
    name: k,
    add(x, u, h, nt, linear) {
      const w = nt ? predicted : weight
      const rate = linear ? 1 : reference
      for (let i = 0; i < n; i++) {
        const value = x[pre[i]] * w[i] * rate
        if (value < 0) h[post[i]] -= value
        else u[post[i]] += value
      }
    },
  })
}
for (const k of output) {
  const pooled = new Map()
  for (const [i, t] of tags[k].entries()) {
    const r = pooled.get(t) ?? [0, 0, 0]
    r[0] += conductance[k][i]
    r[1] += total[k][i]
    r[2]++
    pooled.set(t, r)
  }
  for (const [i, t] of tags[k].entries()) {
    const [s2, s, n] = pooled.get(t)
    conductance[k][i] = max(1, sqrt(s2 / n))
    total[k][i] = max(1, s / n)
  }
}
const alpha = (seconds) => -expm1(-0.001 / seconds)
// The 10 ms afferent filter is the measured JON to AMMC-A1 time
// scale. Delays for other cells remain estimates, as in the original BANC.
const tau = { relay: 0.01, parallel: 0.01, vpoEN: 0.01, pC2l: 0.01, vpo: 0.19, reject: 0.07 }
const leak = Object.fromEntries(output.map((k) => [k, alpha(tau[k])]))
const samples = 10 * acousticPerMs
const quiet = new Float64Array(samples)
const sensory = ears.concat('relay', 'parallel')
export function auditoryState() {
  return {
    rate: buffers(sensory),
    input: buffers(receiving),
    hyper: buffers(receiving),
    pC1Delta: vector('pC1'),
    voltage: buffers(output),
    mask: buffers(Object.keys(groups)),
    activity: new Float64Array(2),
    receiver: receiverState(),
    power: 0,
    steps: 0,
  }
}
function receptor(x, wave, offset, cut) {
  const power = transduceSound(x.receiver, wave, offset, cut)
  for (let c = 0; c < 2; c++) {
    const y = x.receiver.current[c]
    const key = ears[c],
      rates = x.rate[key],
      mask = x.mask[key]
    for (let j = 0; j < rates.length; j++) rates[j] = mask[j] ? 0 : y
  }
  return power
}
// A conductance-based, graded approximation. Use the existing
// connectome LIF reference for the 7 mV depolarisation, 5 ms synaptic
// current, single-contact scale, 20 ms leak and 2.2 ms refractory time.
// The resting (-60), excitatory (0) and inhibitory (-70) potentials are
// model values in mV. VPO-specific absolute currents are not measured.
const conversion = (0.275 * 0.005) / 60
const reversal = { excitatory: 60, inhibitory: -10 }
function firing(v) {
  // Stationary rate of a leaky membrane under constant input, normalised
  // to a reference 100 Hz. Never compare an acoustic feature to a label.
  return v <= 7 ? 0 : min(1, 0.01 / (0.0022 - 0.02 * Math.log1p(-7 / v)))
}
function advance(x, src, cut) {
  const linear = cut.soundLinear || cut.soundL1
  const eInh = cut.soundStrongInhibition ? -30 : reversal.inhibitory
  for (const k of receiving) {
    const pc = k === 'pC1'
    // Only the slower pC1 cells integrate over the entire acoustic frame.
    const u = x.input[k], h = x.hyper[k]
    if (!pc) {
      u.fill(0)
      h.fill(0)
    }
    for (const item of destinations[k]) {
      if (cut[item.name] || (cut.auditoryFeedback && k === item.src)) continue
      if (item.extra && (cut.noAuditoryReturns || (pc && cut.noPcReturn) ||
          (cut.noDnReturn && item.descending))) continue
      item.add(src[item.src], u, h, cut.ntOnly || cut.soundPredicted, !pc && linear)
    }
  }
  for (const k of output) {
    const z = src[k],
      u = x.input[k],
      h = x.hyper[k],
      v = x.voltage[k],
      mask = x.mask[k]
    const dn = k === 'vpo' || k === 'reject'
    for (let j = 0; j < z.length; j++) {
      if (mask[j]) {
        z[j] = v[j] = 0
        continue
      }
      if (linear) {
        const den = cut.soundL1 ? total[k][j] : conductance[k][j]
        const target = max(0, tanh((u[j] - h[j]) / den))
        z[j] += leak[k] * (target - z[j])
        continue
      }
      const efficacy = cut.earSize ? 2000 / (2000 + total[k][j]) : 1
      const y = u[j] * conversion * efficacy,
        q = h[j] * conversion * efficacy
      const g = 1 + y + q
      const target = (reversal.excitatory * y + eInh * q) / g
      v[j] += -expm1((-0.001 * g) / 0.01) * (target - v[j])
      if (dn) z[j] += leak[k] * (firing(v[j]) - z[j])
      else z[j] = max(0, tanh(v[j] / 7))
    }
  }
}
const alias = {
  pC1: 'pC1',
  'JO-A': 'joA',
  'JO-B': 'joB',
  pC2l: 'pC2',
  parallel: 'auditoryParallel',
  relay: 'auditoryRelay',
  vpoEN: 'vpoEN',
  vpo: 'vpoDN',
  reject: 'DNp13',
}
function lesions(x, cut) {
  // IDs are strings and reside in a separate namespace from MaleCNS.
  const ids = cut.bancIds ? (cut.bancIds instanceof Set ? cut.bancIds : new Set(cut.bancIds)) : null
  for (const k of [...ears, ...receiving]) {
    const mask = x.mask[k]
    const off = cut[alias[k]] || (cut.hearing && ears.includes(k)) || (k === 'vpo' && cut.reject)
    for (let j = 0; j < mask.length; j++) mask[j] = +!!(off || ids?.has(groups[k][j]) || cut[tags[k][j]])
  }
}
// At receiveSound, ReproductiveCircuit has advanced pC1 from the previous
// value x0 to x0 + alpha * (f(u) - x0). Its original summed input u is
// still on the bus. Add only alpha * (f(u + du) - f(u)), so that each
// cell receives one, not two, membrane updates. du includes the extra
// shunt on the same resting-potential scale as the other hearing cells.
// Sound feeds these cells at the end of the sampled interval. Downstream
// cells see the completed pC1 state in the next hearing interval.
function feedback(b, x, cut, dt) {
  const alpha = -expm1(-dt / 0.065)
  const inh = cut.soundStrongInhibition ? -30 : reversal.inhibitory
  const strength = conversion / (dt * 1000)
  x.pC1Delta.fill(0)
  for (let i = 0; i < b.pC1.length; i++) {
    if (x.mask.pC1[i]) {
      b.pC1[i] = 0
      continue
    }
    const e = strength * x.input.pC1[i], h = strength * x.hyper.pC1[i]
    if (!e && !h) continue
    const baseInput = b.u[i]
    const target = (7 * baseInput + reversal.excitatory * e + inh * h) / (7 * (1 + e + h))
    const delta = alpha * (max(0, tanh(target)) - max(0, tanh(baseInput)))
    x.pC1Delta[i] = delta
    b.pC1[i] = max(0, b.pC1[i] + delta)
  }
}
export function listen(b, x, wave, cut = {}, dt = 0.01) {
  const steps = Math.round(dt * 1000)
  const segment = wave ?? quiet
  if (segment.length !== steps * acousticPerMs || steps < 1 || abs(steps - dt * 1000) > 1e-9)
    throw Error('Acoustic field is missing substeps')
  const src = { ...x.rate, vpo: b.vpo, vpoEN: b.vpoEN, pC2l: b.pC2l, reject: b.reject, pC1: b.pC1 }
  lesions(x, cut)
  x.input.pC1.fill(0)
  x.hyper.pC1.fill(0)
  for (const k of receiving) {
    const mask = x.mask[k]
    for (let i = 0; i < mask.length; i++) if (mask[i]) src[k][i] = 0
  }
  let sum = 0
  for (let t = 0; t < steps; t++) {
    sum += receptor(x, segment, t * acousticPerMs, cut)
    advance(x, src, cut)
  }
  for (let j = 0; j < ears.length; j++) x.activity[j] = mean(x.rate[ears[j]])
  x.power = sqrt(sum / segment.length)
  x.steps += steps
  b.envelope = mean(x.activity)
}
export function bindHearing(a) {
  const t = a.thirstCandidate
  if (a.brain.banc) {
    t.hearing ??= auditoryState()
    a.stimulus.acoustic ??= new Float64Array(samples)
    a.brain.banc.receiveSound = (s, cut, dt) => {
      listen(a.brain.banc, t.hearing, s.acoustic, cut, dt)
      feedback(a.brain.banc, t.hearing, cut, dt)
    }
  } else {
    t.source ??= { wave: new Float64Array(samples), pending: new Float64Array(samples) }
  }
}
export function unbindHearing(a) {
  if (a.brain.banc) delete a.brain.banc.receiveSound
}
