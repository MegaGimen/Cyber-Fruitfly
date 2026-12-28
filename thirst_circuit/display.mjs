import { peptideDisplay } from './sulfakinin.mjs'
import { restraintDisplay } from './restraint.mjs'
// Candidate threat display. CL062 activity is not a physical attack count.
// Sides and causal paths are fixed by the male specimen, not by the other's
// position, identity, group size, behaviour, or distance to a resource.
import db from './display.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { clip, mean } from '../motor/connect.mjs'
const { P, vec } = projectors(db)
const { groups, cells } = db
const { max, tanh, expm1 } = Math
const active = db.local
const endpoints = [...db.central, ...db.wing, 'tp2', 'pip', 'pmp', 'engage', 'pc']
const to = Object.fromEntries([...active, ...endpoints].map((k) => [k, []]))
const total = {}
for (const [name, e] of Object.entries(db.edges)) {
  const [pre, post] = name.split('>')
  to[post].push([pre, P[name]])
  total[post] ??= 0
  for (let i = 2; i < e.length; i += 3) total[post] += e[i]
}
const divisor = Object.fromEntries(active.map((k) => [k, max(1, total[k] / groups[k].length)]))
const alpha = Object.fromEntries(
  active.map((k) => [k, -expm1(-0.01 / (['AVLP710m', 'CRE021'].includes(k) ? 0.07 : 0.035))]),
)
const info = Object.fromEntries(Object.keys(groups).map((k) => [k, groups[k].map((i) => cells[i])]))
const state = (keys) => Object.fromEntries(keys.map((k) => [k, vec(k)]))
export const displayLocal = active.flatMap((k) => groups[k]).concat(groups.tp2)
export const displaySlots = db.sharedLaunch
const inDisplay = new Set(displaySlots.map(([, , i]) => i))
export const independentOfDisplay = (i) => !inDisplay.has(i)
const blocked = (k, j, cut, ids) => cut[k] || cut[info[k][j][1]] || ids?.has(info[k][j][0])
const paired = ['AVLP491', 'AVLP710m', 'CRE021', 'AIP']
const channels = ['seven', 'tactile', 'MBON11']
export function attachDisplay(a) {
  const t = a.thirstCandidate
  if (!t.court) return
  const x = (t.court.display ??= {
    ...state([...active, ...channels]),
    input: state(active),
    shared: state(paired),
    output: state(endpoints),
    cells: new Float64Array(t.circuit.g.n),
    active: 0,
    step: 0,
    memory: 0,
    angle: new Float64Array(2),
    tp2Off: [false, false],
  })
  t.circuit.displayCurrent = x.cells
}
function sensory(a, x, cut, ids) {
  const n = a.rival.core
  const b = a.brain
  for (const key of ['seven', 'tactile']) {
    const v = x[key],
      group = groups[key]
    // Normalizations of the legacy model's sustained 25 and 16 current unit
    // stimulations, from the same isolated 20-ms/2.2-ms LIF preparation.
    const stimulus = key === 'seven' ? 25 : 16
    const r = 1000 / (2.1 - 20 * Math.log(1 - 7 / stimulus))
    const off = key === 'seven' ? cut.LgAG1 || cut.no7T || cut.taste : cut.bristle
    for (let j = 0; j < v.length; j++) {
      const f = n?.spikes[group[j]] ?? 0
      v[j] = off || blocked(key, j, cut, ids) ? 0 : v[j] + 0.25 * (f / (r * 0.01) - v[j])
    }
  }
  // Read the actual Kenyon-cell input and current KC → MBON efficacies
  // of this fly. The multiplier is the prior paired FI calibration. Its
  // extension to intermediate AKHR is a receptor model, not a food gate.
  const memory = a.memory
  if (memory?.mb && memory.kc && !cut.smell) {
    const { y } = memory.mb.read(memory.kc, cut)
    const sensitivity = 1 + (cut.MBONgain ? 0 : 0.284 * b.akhr)
    for (let i = 0; i < 2; i++) x.MBON11[i] = blocked('MBON11', i, cut, ids) ? 0 : clip(y[i] * sensitivity)
  } else x.MBON11.fill(0)
}
function sum(x, z, a, key, current, cut) {
  current.fill(0)
  for (const [pre, project] of to[key]) {
    if (cut.aipAxons && pre === 'AIP') continue
    if (cut.noMushroomDisplay && pre === 'MBON11') continue
    if (cut.noTkAip && pre === 'Tk' && key === 'AIP') continue
    if (cut.noIN19bRelay && pre === 'IN19B007') continue
    const v = x[pre] ?? z[pre] ?? (pre === 'an' ? a.reproductive.engagement.an : null)
    project(v, current)
  }
}
// The optional current parameter is used by the isolated stimulation test.
// The live world supplies no external commands to this preparation.
export const electrodes = new WeakMap()
export function updateDisplay(a, cut, injected = electrodes.get(a)) {
  const z = a.thirstCandidate.court
  if (!z?.display) return
  const x = z.display
  if (!z.active && !x.active && !injected && !a.rival.core) return
  x.active = 1
  if (injected) z.active = 1
  x.step++
  const ids = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  sensory(a, x, cut, ids)
  // Recurrent excitation and inhibition use the previous frame's states.
  // No timer or synthetic pulse train is used to segment locomotor bouts.
  for (const k of active) sum(x, z, a, k, x.input[k], cut)
  for (const k of active) {
    const v = x[k],
      current = x.input[k],
      norm = divisor[k]
    for (let j = 0; j < v.length; j++) {
      if (k === 'convergence' && j === peptideDisplay && !cut.legacyDsk) {
        // One DNp62 is also MP1B. The anatomical inputs are summed once
        // in stepSulfakinin. Display targets see its previous sample.
        v[j] = blocked(k,j,cut,ids) || cut.DskCells ? 0 : a.thirstCandidate.sulfakinin.v[1]
        continue
      }
      if (k === 'legRelay' && restraintDisplay.has(j)) {
        const c = a.thirstCandidate.circuit, i = restraintDisplay.get(j)
        const off = blocked(k, j, cut, ids) || cut.restraintRelays
        c.restraintInput[i] = off ? 0 : current[j] / norm + (injected?.[k]?.[j] ?? 0)
        v[j] = off ? 0 : c.v[i]
        continue
      }
      const tonic = k === 'CRE021' ? 0.22 : 0
      const activation = current[j] / norm + (x.shared[k]?.[j] ?? 0) + (injected?.[k]?.[j] ?? 0) + tonic
      v[j] = blocked(k, j, cut, ids) ? 0 : v[j] + alpha[k] * (max(0, tanh(activation)) - v[j])
    }
  }
  for (const k of endpoints) sum(x, z, a, k, x.output[k], cut)
  for (const k of db.central) {
    const positions = db.maps[k],
      current = x.output[k]
    for (let j = 0; j < positions.length; j++) x.cells[positions[j]] = cut.noLegDisplay ? 0 : current[j]
  }
  x.angle.fill(0)
  for (let j = 0; j < x.outer.length; j++) x.angle[info.outer[j][2]] += x.outer[j]
  for (let j = 0; j < 2; j++) x.tp2Off[j] = !!(cut.steeringMN || cut.tp2 || blocked('tp2', j, cut, ids))
}
export function writeDisplayMotor(x, f) {
  if (!x?.active) return
  for (let j = 0; j < 2; j++) {
    const i = db.maps.tp2[j]
    const v = f.buf.steerMN[i],
      delta = x.output.tp2[j] / 950
    f.steerMN[i] = x.tp2Off[j] ? 0 : f.steerMN[i] + 0.71 * (max(0, tanh(v + delta)) - max(0, tanh(v)))
    f.buf.steerMN[i] = v + delta
  }
}
export function displayReadout(a) {
  const x = a.thirstCandidate?.court?.display
  if (!x) return null
  return [
    'seven',
    'tactile',
    'MBON11',
    'CRE021',
    'Tk',
    'AIP',
    'AVLP491',
    'AVLP710m',
    'DNpe050',
    'DNp60',
    'IN19B007',
  ]
    .map((k) => mean(x[k]))
    .concat(x.output.DNg100[0], x.output.DNg100[1], ...x.angle)
}
export function displayDots(a, emit) {
  const x = a.thirstCandidate.court?.display
  if (!x?.active) return
  for (const k of active)
    for (let j = 0; j < x[k].length; j++) if (x[k][j] > 0.02 && !(k==='convergence' && j===peptideDisplay && !a.thirstCandidate.sulfakinin?.bypass)) emit(groups[k][j], x[k][j], false, k === 'outer')
}
