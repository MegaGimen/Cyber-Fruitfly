import { transduceWater, waterSlots } from './water_transduction.mjs'
import { lipTransmission, prolegTransmission } from './sulfakinin.mjs'
import sustained from './sustained_taste.json' with { type: 'json' }
import spikeRates from '../sap/rates.json' with { type: 'json' }
import { terminal } from '../sap/terminal.mjs'
// The same sensory surface sampled by the camera and both inlet checks.
// Leg GRNs are indexed by their nerve of entry. A leg contact cannot
// deposit liquid or create a labellar touch. The ppk28-equivalent
// foreleg drive is an unresolved proxy, separately removable from the
// anatomically identified labellar population (cut.waterFootProxy).
import { clip } from '../motor/connect.mjs'
import db from '../motor/projections.json' with { type: 'json' }
import anatomical from './circuit.json' with { type: 'json' }
const { nodes } = anatomical.unified
const { expm1, exp, max } = Math
const side = Uint8Array.from(nodes, (n) => +(n.side === 'R'))
const leg = Int8Array.from(nodes, (n) => n.leg ?? -1)
const laterality = (type) =>
  nodes.flatMap((n, i) => (n.type === type ? [i] : [])).sort((i, j) => side[i] - side[j])
const base = laterality('MN9')
const abductors = ['MN2Da', 'MN2Db', 'MN2V'].map(laterality)
const bb = laterality('DNg60')
export const bluebellContacts = bb.map((i) => [db.groups.touchIN.indexOf(nodes[i].idx), i])
if (
  bluebellContacts.some(([j]) => j < 0) ||
  [base, bb, ...abductors].some((p) => p.length !== 2 || side[p[0]] || !side[p[1]])
)
  throw Error('Missing left/right oral or halt homologue')
if (nodes.some((n, i) => n.type === 'LgAG2' && (leg[i] < 0 || leg[i] >= 6 || leg[i] % 2 !== side[i])))
  throw Error('Leg origin')
export function tasteState() {
  return {
    adapt: new Float64Array(6),
    fourthAdapt: new Float64Array(6),
    segments: new Float64Array(12),
    lipAdapt: new Float64Array(2),
    tarsal: new Float64Array(6),
    water: new Float64Array(2),
    ...waterSlots(),
    sweet: new Float64Array(2),
    force: new Float64Array(2),
    deflection: 0,
  }
}
// Arntsen et al., control peaks and matched InR-DN condition. Curves
// are terminal Ca responses; the interpolation in internal state is a
// model, not a conversion from fluorescence to absolute spike counts.
const sat = terminal('4B-F-starved', 1000)
function response(mm, mod, inrDeficient, exposure, cut) {
  const fed = terminal('4A-F-fed', mm, inrDeficient)
  const starved = terminal(inrDeficient ? 'S6B-F-starved' : '4B-F-starved', mm, inrDeficient)
  const f = inrDeficient ? fed : (fed + terminal('S6C-F-fed', mm)) * 0.5
  const h = inrDeficient ? starved : (starved + terminal('S6B-F-starved', mm)) * 0.5
  // Existing whole-organ fed and starved endpoint measurements include
  // endogenous modulation. Factor the hypothesised peptide contribution
  // OUT of the fed observation first; do not suppress the endpoint twice.
  if (exposure == null) return (f + mod * (h - f)) / sat
  const baseline = f / lipTransmission(0,1,{})
  const tx = lipTransmission(0,exposure,cut)
  return tx * (baseline + mod * (h - baseline)) / sat
}
// Relative spike-frequency adaptation in the paired 100 and 500 mM
// L4 time courses, one-second bins. Use bin centres, no extrapolated
// decay past the final measurement and no behavioral deadline.
// Extension from labellar Gr64f+ neurons to tarsal sweet neurons is
// a hypothesis; test the two organs independently.
const trains = spikeRates.phasic.map((row) => row.map((rate) => rate / row[0]))
const recovery = Math.log(20) / 120
export function adaptationAt(mm, age) {
  const t = clip(age - 0.5, 0, trains[0].length - 1)
  const i = Math.min(trains[0].length - 2, Math.floor(t))
  const f = t - i
  const a = trains[0][i] + f * (trains[0][i + 1] - trains[0][i])
  const b = trains[1][i] + f * (trains[1][i + 1] - trains[1][i])
  const p = clip(Math.log(Math.max(1, mm) / 100) / Math.log(5))
  return a + p * (b - a)
}
// The two preparations have different onset rates. Use the dimensionless
// fraction of each preparation's own first bin. The seven short bins are
// still used exactly, including in the original seven-second control.
const shortEnd = trains[0].length - 0.5
const sustainedAge = sustained.rows.map(row => row.startS + sustained.binSeconds / 2)
const sustainedRatio = sustained.rows.map(row => row.hz / sustained.rows[0].hz)
sustainedAge[0] = shortEnd
sustainedRatio[0] = trains[1].at(-1)
const endAge = sustainedAge.at(-1)
export function sustainedAdaptationAt(mm, age) {
  if (age <= shortEnd || mm <= 100) return adaptationAt(mm, age)
  const t = Math.min(endAge, age)
  let j = 1
  while (j < sustainedAge.length - 1 && t > sustainedAge[j]) j++
  const w = (t - sustainedAge[j - 1]) / (sustainedAge[j] - sustainedAge[j - 1])
  const high = sustainedRatio[j - 1] + w * (sustainedRatio[j] - sustainedRatio[j - 1])
  const low = trains[0].at(-1)
  return low + clip(Math.log(mm / 100) / Math.log(5)) * (high - low)
}
function exposure(bank, j, activity, mm, dt, rest, off, short) {
  if (activity === 0 || off) {
    bank[j] *= rest
    return 1
  }
  const extended = !short && mm > 100
  const response = (extended ? sustainedAdaptationAt : adaptationAt)(mm, bank[j] + 0.5 * dt)
  bank[j] = Math.min(extended ? endAge : trains[0].length, bank[j] + dt)
  return response
}
export function transduce(q, s, cut, gate, dt, dopamine, insulin, dsk) {
  const rest = exp(-dt * recovery)
  const shortLeg = cut.shortL4 || cut.shortTarsal
  const shortLip = cut.shortL4 || cut.shortLabellar
  for (let i = 0; i < 6; i++) {
    // Ling et al. f5v, 100 mM sucrose, 200–700 ms: 91.8 Hz (T1),
    // 49.5 Hz (T2). T3 borrows the T2 recording. Lower doses use the
    // same linear interpolation used by the spiking reconstruction.
    const raw = cut.taste || cut.tarsus ? 0 : clip(s.distalMM ? s.distalMM[i] / 100 : (s.tarsal?.[i] ?? 0))
    const firing = i < 2 ? 0.918 : 0.495
    const fraction = exposure(q.adapt, i, raw, s.distalMM?.[i] ?? 100 * raw, dt, rest, cut.legAdaptation, shortLeg)
    const availability=prolegTransmission(i,dsk,cut)
    q.tarsal[i] = firing * raw * fraction * availability
    // Local taste afferents on tarsomeres 4 and 5 share the same
    // physical sample as the pad ledger. They adapt separately.
    const mm = s.fourthMM?.[i] ?? 0
    const proximal = cut.taste || cut.tarsus ? 0 : clip(mm / 100)
    q.segments[i] = availability * proximal * exposure(q.fourthAdapt, i, proximal, mm, dt, rest, cut.legAdaptation, shortLeg)
    q.segments[i + 6] = raw * fraction * availability
  }
  const mod = dopamine * (1 - insulin)
  const peak = gate * response(1000, mod, cut.InR, dsk, cut)
  for (let i = 0; i < 2; i++) {
    const probe = cut.tarsus || cut.waterFootProxy ? 0 : clip(s.waterPads?.[i] ?? s.waterFoot ?? 0)
    const lip = cut.labellar ? 0 : clip(s.waterLips?.[i] ?? 0)
    transduceWater(q,i,probe,lip,gate,dt,cut)
    const level = cut.taste || cut.labellar ? 0 : clip(s.sweetLips?.[i] ?? s.sweet ?? 0)
    const concentration = Math.min(1000, Math.max(0, s.sweetLipsMM?.[i] ?? 1000))
    const fraction = exposure(q.lipAdapt, i, concentration * level, concentration, dt, rest, cut.lipAdaptation, shortLip)
    q.sweet[i] =
      level *
      fraction *
      (concentration === 1000 ? peak : concentration > 0 ? gate * response(concentration, mod, cut.InR, dsk, cut) : 0)
  }
  return peak
}
export function tasteCurrents(c, out, cut, blocked, real) {
  const q = c.gustation
  for (const i of c.lgag2Idx) {
    const f = leg[i]
    const r = real ? q.tarsal[f] : 0.5 * (q.tarsal[f] + q.tarsal[f ^ 1])
    out[i] = blocked(i) || cut.LgAG2 || cut.atGRN ? 0 : r
  }
  for (const i of c.lb3aIdx)
    out[i] = blocked(i) || cut.LB3a ? 0 : real ? q.waterRelease[side[i]] : 0.5 * (q.waterRelease[0] + q.waterRelease[1])
  for (const id of [c.lb3bIdx, c.lb3cIdx])
    for (const i of id) {
      const r = real ? q.sweet[side[i]] : 0.5 * (q.sweet[0] + q.sweet[1])
      out[i] = blocked(i) || cut[nodes[i].type] ? 0 : r
    }
}
// Schwarz et al. unilateral MN2 induces ipsilateral haustellum movement.
// Shiu et al. describe differential contralateral MN9 recruitment.
// Unit is fraction of the FlyBody joint range, with no access to a
// resource, foot, receptor channels, contact history, or desired heading.
export function shaftForce(q, rates, dt, cut = {}) {
  const a = -expm1(-dt / 0.035)
  for (let j = 0; j < 2; j++) {
    let u = 0
    if (!cut.MN2) for (const pair of abductors) u += rates[pair[j]] / abductors.length
    const baseForce = !cut.MN9 && !cut.mn9Lateral ? rates[base[1 - j]] : 0
    q.force[j] += a * (0.5 * (u + baseForce) - q.force[j])
  }
  q.deflection = q.force[0] - q.force[1]
}

// Frame-local view. A rewind never re-reads the simulation's present state.
export function oralReadout(a) {
  const c = a.thirstCandidate.circuit
  const v = c.v,
    fluid = a.thermal.fluid
  const mn2 = (side) => abductors.reduce((s, pair) => s + v[pair[side]], 0) / abductors.length
  const diff = c.gustation.deflection
  const motor = a.brain.legs.state
  return [
    motor[0],
    motor[1],
    c.gng458,
    c.bluebell,
    c.gustation.tarsal[0],
    c.gustation.tarsal[1],
    ...c.gustation.waterRelease,
    v[base[0]],
    v[base[1]],
    mn2(0),
    mn2(1),
    (diff * 0.0873 * 180) / Math.PI,
    a.brain.mouth.open,
    fluid?.gut ?? 0,
    fluid?.absorbed ?? 0,
    fluid?.evaporated ?? 0,
  ]
}
