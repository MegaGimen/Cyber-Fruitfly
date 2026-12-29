// Passive snapshot, all values are owned by the selected animal. Only
// fixed-size numeric arrays cross the worker/replay boundary.
import { mealNL } from '../endocrine/hydration.mjs'
import { mean, types } from '../motor/connect.mjs'
import table from './wing_inhibition.json' with { type: 'json' }
import wing from './wing_afferents.json' with { type: 'json' }
const left = table.terminals.flatMap(([, , slot], j) => (wing.cells[slot][3] === 0 ? [j] : []))
const right = table.terminals.flatMap(([, , slot], j) => (wing.cells[slot][3] === 1 ? [j] : []))
const pool = (values, ids) => ids.reduce((s, j) => s + values[j], 0) / ids.length
const dorsal = types.ifm.map((name) => name.startsWith('DLMn'))
export function tractReadout(a) {
  const d = a.digest,
    c = d.cavity,
    t = c?.tract
  if (!t) return null
  const p = a.brain.feeding,
    b = a.thermal.fluid
  return [
    t.takenNL,
    d.volume * mealNL,
    c.totalTransferredNL,
    t.enteredNL,
    t.directNL,
    t.emptiedNL,
    t.cropNL,
    t.cropWaterNL,
    b.gut - t.cropWaterNL,
    b.absorbed,
    b.overflow,
    t.ingestedNMol,
    t.absorbedNMol,
    t.p5Rate,
    mean(p.stn6),
    mean(p.in1),
    mean(p.cem),
    p.entry,
  ]
}
export function feedbackReadout(a) {
  const f = a.brain.wings,
    q = a.thirstCandidate.wingPower,
    r = q.wingInhibition,
    s = q.landingState
  let dlm = 0,
    dvm = 0
  if (a.thorax.pulses)
    for (const word of f.power.spikes) {
      if (!word) continue
      for (let j = 0; j < dorsal.length; j++)
        if ((word >>> j) & 1) {
          if (dorsal[j]) dlm++
          else dvm++
        }
    }
  return [
    mean(a.thorax.pads),
    mean(f.moon),
    ...r.v,
    pool(r.incoming, left),
    pool(r.incoming, right),
    pool(r.outgoing, left),
    pool(r.outgoing, right),
    mean(a.brain.environment.flight.upper),
    mean(f.drive),
    (s.exposure[0] + s.exposure[1]) / 2,
    (s.baseline[2] + s.baseline[3]) / 2,
    (s.gain[0] + s.gain[1]) / 2,
    (s.gain[2] + s.gain[3]) / 2,
    dlm,
    dvm,
    a.body.stroke,
    a.thorax.force,
  ]
}
