// Use existing neurons at their last completed integration, with a distinct
// postsynaptic visual sensitivity at each of the four DN membranes.
import graph from './landing_state.json' with { type: 'json' }
import reference from './landing_reference.json' with { type: 'json' }
import thorax from '../motor/projections.json' with { type: 'json' }
import initiation from '../motor/initiation.json' with { type: 'json' }
import launch from './recruitment.json' with { type: 'json' }
import { project as P, vector } from '../motor/connect.mjs'
const { min, max, tanh } = Math
const unit = (x) => max(0, min(1, x))
const n = graph.targets.length
const contacts = new Float64Array(n)
const isOA = graph.targets.map(([, , k]) => k === 'DNp07')
if (
  !graph.targets.every(
    ([j, id, label], i) =>
      thorax.groups.land[i] === j && thorax.cells[j][0] === id && thorax.cells[j][1] === label,
  )
)
  throw Error('Wrong landing recipients')
const seen = new Set()
for (const [bank, i, j, w, idx, post, body, label] of graph.input.concat(graph.crossed)) {
  const pool = bank === 'oct' ? initiation : thorax
  const meta = pool.cells[idx]
  const key = idx + '/' + post
  if (
    !meta ||
    pool.groups[bank][i] !== idx ||
    meta[0] !== body ||
    meta[1] !== label ||
    w <= 0 ||
    post !== graph.targets[j][0] ||
    seen.has(key) ||
    (bank === 'oct' && launch.local[launch.maps.oct[i]] !== idx)
  )
    throw Error('Invalid flight-state projection')
  seen.add(key)
}
for (const [bank, i, j, w] of graph.input) {
  if ((bank === 'oct') !== isOA[j]) throw Error('Pharmacological assignment')
  contacts[j] += w
}
if (contacts.some((x) => x === 0)) throw Error('Empty projection')
function relative(r, y) {
  return (r.zeroY - y) / (r.zeroY - r.flightY)
}
const d = reference.depolarization
export const flightMV = (10 * (d.zeroY - d.flightY)) / (d.zeroY - d.y10mV)
export const rest07 = relative(reference.DNp07, reference.DNp07.restY)
export const bath07 = relative(reference.DNp07, reference.DNp07.bathY)
export const rest10 = relative(reference.DNp10, reference.DNp10.restY)
const vec = () => new Float64Array(n)
export function landingSignals() {
  return {
    exposure: vec(),
    baseline: vec(),
    gain: vec(),
    raw: vec(),
    adjusted: vec(),
    bypass: true,
    steps: 0,
  }
}
// The identified subset is normalized once per target. A cut never
// redistributes synaptic weight. The extent of release, physiological site
// of OA action and mapping between activity and voltage are hypotheses.
export function landingModulation(q, oct, drive, boost, cut = {}) {
  const ids = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  const x = q.exposure
  x.fill(0)
  for (const [bank, i, j, w, , , body, label] of graph.input) {
    if (ids?.has(body) || cut[label] || cut[bank === 'oct' ? 'noLandingOA' : 'noLandingCopy']) continue
    const src = bank === 'oct' ? oct : bank === 'drive' ? drive : boost
    x[j] += w * unit(src[i])
  }
  for (let j = 0; j < n; j++) {
    const r = unit(x[j] / contacts[j])
    if (isOA[j]) {
      x[j] = cut.noLandingOA ? 0 : cut.landingBath ? 1 : cut.OA ? 0 : r
      q.baseline[j] = 0
      q.gain[j] = rest07 + x[j] * (bath07 - rest07)
    } else {
      x[j] = cut.noLandingCopy ? 0 : r
      q.baseline[j] = flightMV * x[j]
      // A population signal is interpolated between the measured responses.
      // No estimate of voltage is added to the spike readout a second time.
      const base = cut.silentDNp10 ? 0 : rest10
      q.gain[j] = base + (1 - base) * (q.baseline[j] / flightMV)
    }
  }
  q.steps++
}
export function landingVision(a, f, s, cut) {
  const q = a.thirstCandidate.wingPower.landingState
  q.bypass = !!cut.strokeLanding
  if (q.bypass) return false
  landingModulation(q, a.brain.environment.flight.oct, f.drive, f.boost, cut)
  P['loom>land'](f.expanding, q.raw.fill(0), 1 / 850)
  if (s.lower && !cut.blind && !cut.padImage) {
    // Angular expansion of the textured lower-field disk. Neither body
    // altitude nor wing motion determines gain in this visual projection.
    const lower = (f.lowerLoom ??= vector('loom'))
    lower.fill(tanh(2.7 * s.lower))
    P['loom>land'](lower, q.raw, 1 / 850)
  }
  for (let j = 0; j < n; j++) f.buf.land[j] = q.adjusted[j] = q.gain[j] * q.raw[j]
  return true
}
