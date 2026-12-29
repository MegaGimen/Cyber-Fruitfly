// Candidate-specific thoracic convergence (Cheong et al., Figs 19–20).
// Do not put a second premotor network downstream of the TTMn spikes.
import { collateralCurrent, blockedIntermediate } from './psi_inputs.mjs'
import { localInhibition, jointCurrent } from './ttm_inputs.mjs'
import jump from '../motor/jump-map.json' with { type: 'json' }
import thorax from '../motor/projections.json' with { type: 'json' }
import init from '../motor/initiation.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { pools, settle, side } from '../motor/connect.mjs'
const { P, vec, groups, cells } = projectors(jump)

function match(name, group, other = thorax) {
  return groups[name].map((id) => {
    const idx = other.groups[group].indexOf(id)
    if (idx < 0 || !cells[id].slice(0, 4).every((x, i) => x === other.cells[id][i]))
      throw Error('Takeoff cell mismatch ' + name + ' ' + id)
    return idx
  })
}
const upper = match('upper', 'upper', init)
const raise = match('upper', 'raise')
const foot = match('tarsal', 'contact').map((i) => pools.contact[i])
const strain = match('legSense', 'legCS').map((i) => pools.legCS[i])
const rotator = match('rotator', 'legMN')
for (const name of ['gfc', 'jump', 'wingCS']) {
  if (!match(name, name).every((v, i) => v === i) || groups[name].length !== thorax.groups[name].length)
    throw Error('Takeoff order ' + name)
}
if (side.gf.some((x, i) => x !== side.jump[i])) throw Error('GF to TTMn electrical pairing')
function records(db, name) {
  const [a, b] = name.split('>'),
    e = db.edges[name],
    rows = []
  for (let i = 0; i < e.length; i += 3)
    rows.push([db.groups[a][e[i + 1]], db.groups[b][e[i]], e[i + 2]].join('/'))
  return rows.sort().join(';')
}
if (records(thorax, 'gfc>jump') !== records(jump, 'gfc>jump')) throw Error('TTMn synapse identities')
const load = (db, key) => db.edges[key].reduce((n, x, i) => (i % 3 === 2 ? n + x : n), 0)
// The failed AX experiment normalized by the small active subset.
// Reproduce only under axLocalLoad. Normal runs use each full load.
export const gfcLoad =
  (load(thorax, 'gf>gfc') +
    load(thorax, 'long>gfc') +
    load(jump, 'upper>gfc') +
    load(jump, 'tarsal>gfc') +
    load(jump, 'legSense>gfc')) /
  groups.gfc.length
export function takeoffState() {
  return {
    interneuron: localInhibition(),
    tarsal: vec('tarsal'),
    legSense: vec('legSense'),
    upper: vec('upper'),
    descending: vec('gfc'),
    elevator: vec('gfc'),
    touch: vec('gfc'),
    proprioception: vec('gfc'),
    atLeg: vec('upper'),
    rotator: vec('rotator'),
    steps: 0,
  }
}
function blocked(k, i, ids) {
  return !!ids?.has(cells[groups[k][i]][0])
}
export function bodyMask(cut) {
  return !cut.bodyIds ? null : cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)
}
export const maskTTM = (i, ids) => blocked('jump', i, ids)
// Advance each GFC2 once. Flight.afferents has already collected this
// interval's touch and descending inputs. The upper and leg states are
// from the preceding interval, never a prediction of the current action.
export function gfcPool(a, f, legs, cut, ids) {
  const q = a.thirstCandidate.wingPower.takeoff
  const u = a.brain.environment.flight.upper
  const input = f.buf.gfc
  q.descending.set(input)
  for (let j = 0; j < upper.length; j++)
    q.upper[j] = cut.upperGFC || cut.AN19B001 || blocked('upper', j, ids) ? 0 : u[upper[j]]
  for (let j = 0; j < foot.length; j++)
    q.tarsal[j] = cut.tdtFoot || cut.tarsalGFC || blocked('tarsal', j, ids) ? 0 : f.contact[foot[j]]
  for (let j = 0; j < strain.length; j++)
    q.legSense[j] =
      cut.tdtFoot || cut.legSenseGFC || cut.proprioception || blocked('legSense', j, ids)
        ? 0
        : legs.sense[strain[j]]
  const gain = cut.axLocalLoad ? 1 / gfcLoad : 1
  P['upper>gfc'](q.upper, q.elevator.fill(0), gain)
  P['tarsal>gfc'](q.tarsal, q.touch.fill(0), gain)
  P['legSense>gfc'](q.legSense, q.proprioception.fill(0), gain)
  if (!cut.axLocalLoad) jointCurrent(a, f, legs, q, cut, ids)
  else if (!cut.tdtRelay)
    for (let j = 0; j < input.length; j++) input[j] += q.elevator[j] + q.touch[j] + q.proprioception[j]
  settle(f.gfc, input, 0.86)
  for (let j = 0; j < input.length; j++) if (cut.GFC2 || cut.flight || blocked('gfc', j, ids)) f.gfc[j] = 0
  q.steps++
}
// AN19B001 is integrated by liftPool after the network has sampled the
// remaining afferents. The 8 non-overlapping units retain their time course.
export function collectRaise(a, f, buf, cut, gain, ids) {
  for (let i = 0; i < f.raise.length; i++) {
    const j = raise.indexOf(i)
    if (j >= 0) f.raise[i] = a.brain.environment.flight.upper[upper[j]]
    else {
      const u = collateralCurrent(a.thirstCandidate.wingPower.collaterals, i + 2, buf.raise[i])
      if (blockedIntermediate(i + 2, cut, ids)) {
        f.raise[i] = 0
        continue
      }
      const x = u * (cut.raise ? 0 : 1) * gain[i]
      f.raise[i] += 0.62 * ((x > 0 ? Math.tanh(x) : 0) - f.raise[i])
    }
  }
}
// Mid-leg rotators receive spike-rate currents in the same units as
// pre>legMN. Both 5 ms steps read the same completed 10 ms interval.
export function rotatorInput(a, cut, current, scale=1) {
  if (cut.twoJumpPools || cut.jumpRotators) return
  const q = a.thirstCandidate.wingPower?.takeoff
  if (!q) return
  const u = a.brain.environment.flight.upper
  // Scratch space separate from the source vector used by GFC2 above.
  for (let j = 0; j < upper.length; j++) q.atLeg[j] = u[upper[j]]
  q.rotator.fill(0)
  if (!cut.upperRotators) P['upper>rotator'](q.atLeg, q.rotator)
  if (!cut.gfcRotators) P['gfc>rotator'](a.brain.wings.gfc, q.rotator)
  for (let j = 0; j < rotator.length; j++) current[rotator[j]] += q.rotator[j]*scale
}
