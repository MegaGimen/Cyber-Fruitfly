import { restraintCompete } from './restraint.mjs'
// Head and notum grooming in the same MaleCNS preparation. The tactile
// populations and leg pools live on a.clean. Do not instantiate another copy.
import { readSweep } from './segmental.mjs'
import { cleanCopies } from './recruitment.mjs'
import { tasteToSupport } from './leg_taste.mjs'
import { sharedFlightCell } from './flight_feedback.mjs'
import front from '../motor/grooming.json' with { type: 'json' }
import back from '../motor/thoracic-groom.json' with { type: 'json' }
import extra from './maintenance.json' with { type: 'json' }
import graph from './circuit.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { clip, mean } from '../motor/connect.mjs'
const { min, max, tanh, exp, PI } = Math
const F = projectors(front).P,
  B = projectors(back).P
const groups = {
  ...front.groups,
  ...back.groups,
  ...extra.groups,
  frontMN: front.groups.motor,
  hindMN: back.groups.motor,
}
const cells = { ...front.cells, ...back.cells, ...extra.cells }
const E = projectors({ groups, cells, edges: extra.edges }).P
const coreIndex = new Map(graph.unified.nodes.map((n, k) => [n.idx, k]))
const shared = new Map()
for (const [i, k] of front.groups.central.entries()) {
  if (coreIndex.has(k)) {
    const c = coreIndex.get(k)
    if (graph.unified.nodes[c].bodyId !== cells[k][0]) throw Error('Inconsistent central cell')
    shared.set(i, c)
  }
}
const walk = extra.groups.walk.map((i) => coreIndex.get(i))
const walkSlot = new Map(walk.map((n, k) => [n, k]))
export const supportInput = (c, i) => c.maintenance?.walk[walkSlot.get(i)] ?? 0
export const sharedInput = (c, i) => c.maintenance?.centralCurrents[i] ?? 0

const side = (g, k) => g.groups[k].map((i) => g.cells[i][2] - 1)
const sensorSide = side(front, 'sensory'),
  anteriorSide = side(front, 'motor')
const notumSide = side(back, 'notum'),
  posteriorSide = side(back, 'motor')
const bm = front.groups.sensory.map((i) => cells[i][1] === 'BM')
const seg = groups.brk.map((i) => ({ T1: 0, T2: 1, A1: 2 })[cells[i][4]])
if (seg.some((j) => j == null)) throw Error('Unmapped BRK segment')
const auxiliary = Object.keys(extra.groups).filter((k) => k !== 'walk')
const vector = (k) => new Float64Array(groups[k].length)
const reset = () => Object.fromEntries(auxiliary.map((k) => [k, vector(k)]))
function fresh() {
  return {
    ...reset(),
    sum: reset(),
    walk: vector('walk'),
    centralCurrents: new Float64Array(graph.unified.nodes.length),
    segments: new Float64Array(3),
    support: 0,
  }
}

// Relax a pool using signed premotor deviations or nonnegative rates.
// All perturbations silence the cell BEFORE the next projection.
function advance(name, x, current, alpha, ids, cut, off = false, bias = 0, signed = false) {
  const idx = groups[name]
  for (let j = 0; j < x.length; j++) {
    if (name === 'compete' && restraintCompete.has(j)) continue
    if (name === 'central' && shared.has(j)) continue
    if (name === 'vpre' && sharedFlightCell(j)) continue
    const nd = cells[idx[j]]
    const blocked = off || cut[nd[1]] || ids?.has(nd[0])
    const target = tanh(current[j] - bias)
    x[j] = blocked ? 0 : x[j] + alpha * ((signed ? target : max(0, target)) - x[j])
  }
}
function head(clean, s, c, m, cut, ids) {
  const g = clean.care,
    b = g.buf
  const dust = cut.groom ? 0 : clip((s.dust - 0.11) / 0.84 - 0.58 * g.adaptation)
  for (let j = 0; j < g.sensory.length; j++) {
    const nd = cells[groups.sensory[j]]
    const signal = bm[j] ? dust : dust * 0.52 * (1 - 0.13 * g.contact[sensorSide[j]])
    g.sensory[j] = ids?.has(nd[0]) || cut[nd[1]] || (bm[j] && cut.bristle) ? 0 : signal
  }
  // A spatially uniform head load deflects interommatidial bristles.
  for (let j = 0; j < m.eye.length; j++)
    m.eye[j] = cut.eyeBristle || cut.bristle || ids?.has(cells[groups.eye[j]][0]) ? 0 : dust
  F['sensory>central'](g.sensory, b.central.fill(0), 1 / 180)
  advance('central', g.central, b.central, 0.42, ids, cut)
  if(g.launch)for(const [j,slot] of cleanCopies){
    g.launch.scrub[slot]=b.central[j]
    g.central[j]=g.launch.rate[slot]
  }
  for (const [j, ni] of shared) {
    // These five interneurons belong to the thermal circuit too. Their
    // tactile input joins the main update; no second integrator or max().
    m.centralCurrents[ni] = b.central[j]
    g.central[j] = c.v[ni]
  }
  F['sensory>dn'](g.sensory, b.dn.fill(0), 1 / 73)
  F['central>dn'](g.central, b.dn, 0.25 / 73)
  advance('dn', g.dn, b.dn, 0.37, ids, cut, cut.groom)
  const a = m.sum
  E['eye>relay'](m.eye, a.relay.fill(0), 1 / 800)
  advance('relay', m.relay, a.relay, 0.42, ids, cut)
  E['sensory>adn'](g.sensory, a.adn.fill(0), 1 / 180)
  E['central>adn'](g.central, a.adn, 0.25 / 180)
  E['eye>adn'](m.eye, a.adn, 1 / 180)
  advance('adn', m.adn, a.adn, 0.37, ids, cut, cut.aDN || cut.groom)
  E['eye>sweep'](m.eye, a.sweep.fill(0), 1 / 73)
  E['relay>sweep'](m.relay, a.sweep, 1 / 73)
  E['sensory>sweep'](g.sensory, a.sweep, 1 / 73)
  E['central>sweep'](g.central, a.sweep, 0.25 / 73)
  E['adn>sweep'](m.adn, a.sweep, 1 / 73)
  advance('sweep', m.sweep, a.sweep, 0.37, ids, cut, cut.DNg12 || cut.groom)
  E['dn>vpre'](g.dn, a.vpre.fill(0), 1 / 19)
  E['adn>vpre'](m.adn, a.vpre, 1 / 19)
  E['sweep>vpre'](m.sweep, a.vpre, 1 / 19)
  if (m.songIN) a.vpre[m.songIN.index] += m.songIN.current
  advance('vpre', m.vpre, a.vpre, 0.49, ids, cut, false, 0, true)
  if (m.songIN?.blocked) m.vpre[m.songIN.index]=0
  if (cut.hemi13) for (const [i, k] of groups.vpre.entries()) if (cells[k][1]?.startsWith('IN13')) m.vpre[i] = 0
  E['vpre>vint'](m.vpre, a.vint.fill(0), 1 / 24)
  E['vint>vint'](m.vint, a.vint, 1 / 220)
  advance('vint', m.vint, a.vint, 0.51, ids, cut, cut.hemi13, 0, true)
  E['adn>frontMN'](m.adn, b.motor.fill(0), 1 / 30)
  E['sweep>frontMN'](m.sweep, b.motor, 1 / 30)
  E['vpre>frontMN'](m.vpre, b.motor, 1 / 30)
  E['vint>frontMN'](m.vint, b.motor, 1 / 30)
  // The shared leg motor pool integrates these synaptic currents once.

}
function notum(clean, s, c, m, cut, ids) {
  const g = clean.care,
    n = clean.back,
    b = n.buf
  for (let j = 0; j < n.notum.length; j++) {
    const side = notumSide[j]
    n.notum[j] =
      cut.groom || cut.notum || ids?.has(cells[groups.notum[j]][0])
        ? 0
        : n.load[side] * clean.sensitivity[1 + side]
  }
  for (let j = 0; j < n.wing.length; j++)
    n.wing[j] = cut.UMGT || ids?.has(cells[groups.wing[j]][0]) ? 0 : clip(max(s.stroke, s.wingDeflection ?? 0))
  B['wing>inh'](n.wing, b.inh.fill(0), 1 / 160)
  advance('inh', n.inh, b.inh, 0.33, ids, cut, cut.UMGT)
  // Candidate inhibitory DNg98/DNge142 branch. BRK feedback has a one-tick delay.
  E['adn>compete'](m.adn, m.sum.compete.fill(0), 1 / 73)
  E['sweep>compete'](m.sweep, m.sum.compete, 1 / 73)
  E['brk>compete'](m.brk, m.sum.compete, 1 / 73)
  for (const [slot, i] of restraintCompete) {
    c.restraintInput[i] = cut.crossGroom ? 0 : m.sum.compete[slot]
    m.compete[slot] = cut.crossGroom || cut.DSOG1 || cut.DNg98 || ids?.has(c.g.nodes[i].bodyId) ? 0 : c.v[i]
  }
  advance('compete', m.compete, m.sum.compete, 0.37, ids, cut, cut.crossGroom)
  B['notum>mgt'](n.notum, b.mgt.fill(0), 1 / 90)
  B['inh>mgt'](n.inh, b.mgt, 1 / 25)
  E['compete>mgt'](m.compete, b.mgt, 1 / 90)
  n.inhibition = mean(m.compete)
  advance('mgt', n.mgt, b.mgt, 0.35, ids, cut, cut.MGT, 0.15)
  B['mgt>one'](n.mgt, b.one.fill(0), 1 / 105)
  B['inh>one'](n.inh, b.one, 1 / 22)
  B['two>one'](n.two, b.one, 1 / 50)
  B['three>one'](n.three, b.one, 1 / 50)
  advance('one', n.one, b.one, 0.5, ids, cut, cut.DMGT)
  B['one>two'](n.one, b.two.fill(0), 1 / 130)
  advance('two', n.two, b.two, 0.35, ids, cut)
  B['one>three'](n.one, b.three.fill(0), 1 / 110)
  B['two>three'](n.two, b.three, 1 / 200)
  advance('three', n.three, b.three, 0.3, ids, cut)
  B['one>motor'](n.one, b.motor.fill(0), 1 / 36)
  B['two>motor'](n.two, b.motor, 1 / 90)
  B['three>motor'](n.three, b.motor, 1 / 160)
  n.stimulus = max(...n.mgt)
}

function support(clean, m, cut, ids, c) {
  const g = clean.care,
    n = clean.back,
    b = m.sum
  b.brk.fill(0)
  if (clean.active) {
    for (const name of ['adn', 'sweep', 'vpre', 'vint', 'inh', 'mgt', 'one', 'two', 'three']) {
      const source = m[name] ?? g[name] ?? n[name]
      E[name + '>brk'](source, b.brk, 1 / 105)
    }
  }
  tasteToSupport(c, b.brk, 1 / 105, cut)
  advance('brk', m.brk, b.brk, 0.4, ids, cut, cut.BRK)
  E['brk>off'](m.brk, b.off.fill(0), 1 / 180)
  advance('off', m.off, b.off, 0.4, ids, cut, cut.brkRelay)
  E['off>walk'](m.off, m.walk.fill(0))
  E['brk>walk'](m.brk, m.walk)
  m.segments.fill(0)
  for (let j = 0; j < m.brk.length; j++) m.segments[seg[j]] += 0.5 * m.brk[j]
  // Approximate stance impedance. A BRK segment excites support in the other
  // two pairs of legs; airborne feet cannot exert a ground force.
  const total = m.segments[0] + m.segments[1] + m.segments[2]
  m.support = cut.brkStance ? 0 : (2 * total) / 3
}

export function attachMaintenance(a, c) {
  const clean = a.clean
  if (!clean) return
  const m = (c.maintenance ??= fresh())
  const g = clean.care,
    n = clean.back
  // The union of the three descending pools replaces the earlier, smaller set.
  g.premotor = m.vpre
  g.inter = m.vint
  g.buf.premotor = m.sum.vpre
  g.buf.inter = m.sum.vint
  clean.sense = (s, cut, dt) => {
    const ids = cut.bodyIds instanceof Set ? cut.bodyIds : cut.bodyIds ? new Set(cut.bodyIds) : null
    for (const [, i] of restraintCompete) c.restraintInput[i] = 0
    if (!clean.active) {
      // The segmental cells and their synapses persist on a clean cuticle.
      support(clean, m, cut, ids, c)
      if(g.launch)for(const [,slot]of cleanCopies)g.launch.scrub[slot]=0
      // A shared IN06B047 can still receive VNC input on clean cuticle.
      if (m.songIN) {
        const {index:j,current,blocked}=m.songIN
        const cell=cells[groups.vpre[j]]
        const silent=blocked || cut[cell[1]] || ids?.has(cell[0])
        m.vpre[j]=silent?0:m.vpre[j]+.49*(tanh(current)-m.vpre[j])
      }
      return
    }
    // Same head occlusion, adapting mechanoreceptors and proprioception as Cleaning.
    clean.gain = 1 - 0.7 * clean.head
    for (const k of ['left', 'right', 'dm5L', 'dm5R']) s[k] *= clean.gain
    for (const x of [s.odorL, s.odorR]) for (let i = 0; i < x.length; i++) x[i] *= clean.gain
    for (let i = 0; i < 3; i++) {
      const load = i ? n.load[i - 1] : clean.head
      clean.exposure[i] = load ? clean.exposure[i] + dt : clean.exposure[i] * exp(-dt / 0.4)
      const rate = 52.16 * max(0.04, min(100, clean.exposure[i])) ** -0.51
      clean.sensitivity[i] = cut.noAdapt ? 1 : clip(rate / 40)
    }
    s.bristleSensitivity = clean.sensitivity
    s.dust = clean.head * clean.sensitivity[0]
    head(clean, s, c, m, cut, ids)
    notum(clean, s, c, m, cut, ids)
    support(clean, m, cut, ids, c)
    // Aggregate for observation only. The anterior and posterior effectors below
    // never read this scalar, the food signal, or the current goal.
    clean.drive = max(g.strength, ...n.efferent)
  }
  clean.motor = (brain) => {
    readSweep(clean)
    // Copy out the shared cells after this step's thermal integration.
    for (const [j, ni] of shared) g.central[j] = c.v[ni]
    brain.grooming = clean.drive
  }
  g.update = (_brain, s) => {
    g.adaptation += 0.008 * (g.level - g.adaptation)
    g.level += 0.34 * (clip(g.strength * 1.8) * s.wake - g.level)
    g.fast = (g.fast + 2 * PI * 0.061 * (s.tempo || 1)) % (2 * PI)
    g.slow = (g.slow + 2 * PI * 0.0044 * (s.tempo || 1)) % (2 * PI)
  }
  n.update = (_brain, s) => {
    for (let j = 0; j < 2; j++) n.level[j] += 0.22 * (clip(1.8 * n.efferent[j]) * s.wake - n.level[j])
    n.phase = (n.phase + 2 * PI * 0.01 * 5 * (s.tempo ?? 1)) % (2 * PI)
  }
}

export function detachMaintenance(a) {
  if (!a.clean) return
  delete a.clean.sense
  delete a.clean.motor
  delete a.clean.care.update
  delete a.clean.back.update
}

export function maintenanceDots(a, emit) {
  const m = a.thirstCandidate?.circuit?.maintenance
  if (!m) return
  for (const key of auxiliary) {
    const list = groups[key]
    for (let j = 0; j < list.length; j++) {
      if (!a.clean?.active && key !== 'brk' && key !== 'off' && !(key === 'vpre' && sharedFlightCell(j))) continue
      const value = m[key][j]
      if (value > 0.02) emit(list[j], value, key === 'eye', key === 'brk' || key === 'adn' || key === 'sweep')
    }
  }
}
