import { sharedRoundtree, roundtreeSites } from './oral_motifs.mjs'
import {armInput} from './landing_ensemble.mjs'
import { newPackets, deliver, useCourtEvents } from './court_events.mjs'
import { chargeOwner } from './oral_returns.mjs'
import { updateFeedback } from './song_feedback.mjs'
import { makeBank, integrateRelease, integrateTimed, filterReleases } from './release_bank.mjs'
// Terminal currents of the two aSP22 descending neurons. The three traces
// are PSPs with the integration times estimated by McKellar et al. (2019),
// Figure 4 and STAR Methods. No action probabilities or latencies are read.
import db from './engagement.json' with { type: 'json' }
import m from '../reproduction/male.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { mean, clip } from '../motor/connect.mjs'
import { mix } from '../endocrine/brain.mjs'
import { placeMouth } from '../labella/placement.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { mouthContact } from '../unified/leg_surface.mjs'
const { max, exp, tanh, expm1, floor } = Math
const { P, vec } = projectors(db)
const { groups: g, cells, maps } = db
const names = ['lh', 'bridge', 'touchIN', 'aotu', 'lc', 'moon', 'mdn']
const fields = (keys) => Object.fromEntries(keys.map((k) => [k, vec(k)]))
const cord = projectors({
  ...m,
  cells: Object.fromEntries(Object.entries(m.cells).map(([i, c]) => [i, [c[0], c[1], 0, c[2]]])),
}).P
const cutCell = (idx, cut, bodyIds) => bodyIds?.has(idx[0]) || cut[idx[1]]
const block = (k, j, cut, bodyIds) => cutCell(cells[g[k][j]], cut, bodyIds)
const silence = (k, j, cut, bodyIds) => cutCell(m.cells[m.groups[k][j]], cut, bodyIds)
const seconds = { jaw: exp(-1.5), abd: exp(-0.7), arm: exp(-0.8) }
const maxHz = db.reference.referenceHz
const transmission = db.reference.abdGain
const newPair = () => new Float64Array(2)
const channels = Object.keys(seconds)
export const terminalCells = [...g.arm, ...g.jaw.filter((_,j)=>!sharedRoundtree(j)), ...g.joint, ...m.groups.relay, ...m.groups.motor]
export function blank() {
  return {
    ...fields([...names, 'asp', 'arm', 'jaw', 'joint', 'oral', 'fore']),
    sums: fields(['arm', 'jaw', 'joint', 'oral', 'fore']),
    spiking: makeBank(2),
    packets: newPackets(),
    eventCurrent: newPair(),
    phase: newPair(),
    events: newPair(),
    firing: newPair(),
    total: newPair(),
    foreForce: newPair(),
    weighted: Object.fromEntries(channels.map((k) => [k, newPair()])),
    trace: Object.fromEntries(channels.map((k) => [k, newPair()])),
    common: newPair(),
    lipHits: newPair(),
    synaptic: newPair(),
    jawSteps: 0,
    peerTouchTicks: 0,
    ms: 0,
  }
}
// Split each interval into actual impulse times for the deterministic rate
// encoder. A 10-ms sample may contain two spikes. The kernels have unit area.
export function terminalStep(z, rate, dt = 0.01) {
  for (let i = 0; i < 2; i++) {
    const hz = rate[i] * maxHz
    const phase = z.phase[i]
    const n = floor(phase + dt * hz + 1e-12)
    z.total[i] += n
    z.events[i] = n
    z.firing[i] = hz
    z.phase[i] = max(0, phase + dt * hz - n)
    for (const k of channels) {
      const tau = seconds[k],
        w = z.weighted[k]
      w[i] *= exp(-dt / tau)
      for (let j = 1; j <= n; j++) w[i] += exp(-max(0, dt - (j - phase) / hz) / tau)
      z.trace[k][i] = w[i] / (tau * maxHz)
    }
    z.common[i] = (z.trace.arm[i] + z.trace.jaw[i]) * 0.5
  }
  z.ms += Math.round(dt * 1000)
}
// Response to maximal activity of the same anatomical motor pool. It sets
// the unit of muscle tension, without changing relative synaptic strengths.
const abdominalMax = (() => {
  const d = Float64Array.of(1, 1),
    i = new Float64Array(m.groups.relay.length),
    o = new Float64Array(m.groups.motor.length)
  cord['engage>relay'](d, i, transmission)
  for (let j = 0; j < i.length; j++) i[j] = max(0, tanh(i[j] / 10))
  cord['relay>motor'](i, o)
  cord['engage>motor'](d, o, transmission)
  return mean(o.map((x) => max(0, tanh(x / 20))))
})()
function abdomen(e, z, cut, bodyIds, dt) {
  const { relay, motor, buf } = e
  const v = z.trace.abd
  cord['engage>relay'](v, buf.fill(0), transmission)
  for (let j = 0; j < relay.length; j++)
    relay[j] =
      cut.terminalIN || silence('relay', j, cut, bodyIds) ? 0 : mix(relay[j], max(0, tanh(buf[j] / 10)), 0.026, dt)
  cord['relay>motor'](relay, buf.fill(0))
  cord['engage>motor'](v, buf, transmission)
  for (let j = 0; j < motor.length; j++)
    motor[j] =
      cut.abdominalMN || silence('motor', j, cut, bodyIds)
        ? 0
        : mix(motor[j], max(0, tanh(buf[j] / 20)), 0.024, dt)
  e.unit = mean(motor)
  e.curl = mix(e.curl, clip(e.unit / abdominalMax), 0.062, dt)
}
export function transmit(e, z, cut, bodyIds, dt = 0.01, oral = null, descent = null) {
  // Signed connections on both limbs, including inhibition. A relay
  // reaching both effector sets has one state and one averaged trace.
  for (const k of ['arm', 'jaw', 'joint']) {
    const current = z.sums[k].fill(0)
    if (k === 'jaw' && oral) chargeOwner(oral, current, 'jaw', cut, bodyIds)
    const sample = k === 'joint' ? z.common : z.trace[k]
    P['asp>' + k](sample, current, k === 'arm' || k === 'fore' ? db.reference.foreGain : 1)
    for (let j = 0; j < current.length; j++) {
      const shut = cut.aspRelay || block(k, j, cut, bodyIds)
      // GNG120 has a single membrane in the oral graph. The courtship
      // projection delivers its actual aSP22 current, but no motor copy.
      if(k==='jaw'&&oral?.motif&&!cut.priorOralMotifs&&sharedRoundtree(j)){
        oral.motif.jaw[j]=shut||cut.aspOral?0:current[j]/130
        z[k][j]=0
        continue
      }
      const drive=k==='arm'?armInput(descent,j,current[j]/130):current[j]/130
      z[k][j] = shut ? 0 : mix(z[k][j], max(0, tanh(drive)), 0.025, dt)
    }
  }
  for (const k of ['oral', 'fore']) {
    const current = z.sums[k].fill(0)
    const sample = k === 'fore' ? z.trace.arm : z.trace.jaw
    if (!cut.aspDirect) P['asp>' + k](sample, current, k === 'arm' || k === 'fore' ? db.reference.foreGain : 1)
    for (const pre of ['arm', 'jaw', 'joint']) P[pre + '>' + k](z[pre], current)
    for (let j = 0; j < current.length; j++) {
      z[k][j] = cut[k === 'fore' ? 'aspFore' : 'aspOral'] || block(k, j, cut, bodyIds) ? 0 : current[j]
    }
  }
  // Expose the owner's last completed voltage after the old projection
  // has finished. Its 27 outgoing motor pairs are delivered only inside
  // the common oral graph, including on a fly without male aSP22 cells.
  if(oral?.motif&&!cut.priorOralMotifs){
    for(const [slot,index] of roundtreeSites)z.jaw[slot]=oral.v[index]
  }
  abdomen(e, z, cut, bodyIds, dt)
}
function projectInputs(a, z, cut, bodyIds) {
  const b = a.brain,
    c = a.thirstCandidate.circuit
  const sources = [b.wings.lh, b.wings.bridge, b.legs.touchIN, b.v, b.lc, b.wings.moon, b.legs.mdn]
  const out = z.synaptic.fill(0)
  for (let h = 0; h < names.length; h++) {
    const k = names[h],
      x = z[k],
      v = sources[h]
    for (let i = 0; i < x.length; i++) {
      const type = cells[g[k][i]][1]
      const j = maps[k][i]
      // DNa02 appears in the old AOTU projection table. Sample the common
      // cell here, not the auxiliary intermediate visual current.
      const u =
        k === 'aotu' && type === 'DNa02' ? c.v[c.dna02Idx[c.g.nodes[c.dna02Idx[0]].idx === g[k][i] ? 0 : 1]] : v[j]
      x[i] = block(k, i, cut, bodyIds) ? 0 : clip(u)
    }
    if (!cut.aspAfferents) P[k + '>asp'](x, out)
  }
  return out
}
// Mouth contact is sampled in the same pre-movement pose as the resource
// ledger. Contact with a cuticle does not create a drinkable resource.
export function samplePeerMouth(w, a, s) {
  const z = a.reproductive.engagement?.terminal
  if (!z) return
  z.lipHits.fill(0)
  let measured = false
  for (const other of w.flies) {
    if (other === a || !other.alive || !other.cuticle || !a.jaw) continue
    if ((a.x - other.x) ** 2 + (a.y - other.y) ** 2 + (a.z - other.z) ** 2 > 36) continue
    if (!measured) {
      placeMouth(skinPose(a), a.jaw.rig)
      measured = true
    }
    for (let j = 0; j < 2; j++) if (mouthContact(a.jaw.rig.sides[j].points, other.cuticle)) z.lipHits[j] = 1
  }
  z.peerTouchTicks += Number(!!(z.lipHits[0] || z.lipHits[1]))
}
// The measured contacts are injected in the common oral cells one tick
// later. Their other inputs and their lesion masks remain in force.
export function sumOral(c, z) {
  for (let j = 0; j < z.oral.length; j++) {
    const i = maps.oral[j]
    c.aspDrive[i] = z.oral[j] / max(1, c.g.inSum[i])
  }
}
function update(a, b, w, s, cut, dt) {
  const e = this,
    z = e.terminal,
    tc = a.thirstCandidate
  const bodyIds = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  const buf = e.buf
  updateFeedback(a, cut, bodyIds, dt)
  const extra = projectInputs(a, z, cut, bodyIds)
  buf.fill(0)
  buf.set(e.p1Current)
  cord['an>engage'](e.an, buf)
  cord['engage>engage'](e.engage, buf)
  if (dt !== 0.01) throw Error('aSP22 input interval')
  const pulses = useCourtEvents(cut) && tc.court?.convergence && tc.court.front
  if (pulses) deliver(z.packets,tc.court,cut)
  for (let i = 0; i < 2; i++) {
    const contacts = buf[i] + extra[i]
    const off = cut.aSP22 || silence('engage', i, cut, bodyIds)
    // Equivalent rate for the observation panel only. The membrane uses
    // the time of each synaptic impulse, not this frame-average value.
    z.eventCurrent[i] = pulses ? z.packets.contacts[i] / (dt * maxHz) : 0
    z.asp[i] = contacts + z.eventCurrent[i]
    if (cut.gradedASP) {
      e.engage[i] = off ? 0 : mix(e.engage[i], max(0, tanh(contacts / 620)), 0.089, dt)
      continue
    }
    const bank = z.spiking
    const n = pulses
      ? integrateTimed(bank,i,contacts,maxHz,z.packets.arrivals[i],off)
      : integrateRelease(bank, i, contacts, maxHz, off)
    e.engage[i] = off ? 0 : filterReleases(bank, i, e.engage[i], 0.089, maxHz)
    z.total[i] += n
    z.events[i] = n
    z.firing[i] = e.engage[i] * maxHz
    for (const k of channels) {
      const tau = seconds[k]
      let integral = z.weighted[k][i] * exp(-dt / tau)
      for (let j = 0; j < n; j++) integral += exp(-(0.0001 * (100 - bank.time[5 * i + j])) / tau)
      z.weighted[k][i] = integral
      z.trace[k][i] = integral / (tau * maxHz)
    }
    z.common[i] = (z.trace.arm[i] + z.trace.jaw[i]) * 0.5
  }
  e.current = mean(e.engage)
  if (cut.gradedASP) terminalStep(z, e.engage, dt)
  else z.ms += 10
  transmit(e, z, cut, bodyIds, dt, tc.circuit,tc.wingPower?.descent)
  sumOral(tc.circuit, z)
  e.pressure = mix(e.pressure, cut.genitalPiezo ? 0 : clip(s.pressure * 1.8), 0.022, dt)
  e.tap = mean(z.foreForce)
  e.lick = mix(e.lick, mean(z.lipHits) * a.proboscis, 0.088, dt)
  return clip(e.curl + e.pressure) * (1 - b.release)
}
export function bindEngagement(a) {
  if (a.sex !== 'M') return
  const e = a.reproductive.engagement,
    c = a.thirstCandidate.circuit
  e.terminal ??= blank()
  e.terminal.ascending ??= new Float64Array(e.an.length)
  e.terminal.packets ??= newPackets()
  e.terminal.eventCurrent ??= newPair()
  c.aspDrive ??= new Float64Array(c.g.n)
  e.update = update.bind(e, a)
}
export function unbindEngagement(a) {
  if (a.reproductive.engagement) delete a.reproductive.engagement.update
}
export const forePositions = maps.fore
