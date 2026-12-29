import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { maskPreviousFlightInputs } from '../thirst_circuit/flight_feedback.mjs'
import { diskLab } from '../radial/disk.mjs'
import p from '../thirst_circuit/landing_inputs.json' with { type: 'json' }
const sites = (k) => p.groups.local.flatMap((i, j) => (p.cells[i][1] === k ? [j] : []))
const ix = sites('IN06B019')
const ids = ix.map((j) => p.cells[p.groups.local[j]][0])
test('A selective acute disconnection must suppress the first outgoing sample without touching other cells', () => {
  const state = () => ({
    feedback: { cells: new Float64Array(p.groups.local.length).fill(0.47) },
    relay: new Float64Array(p.groups.relay.length).fill(0.31),
  })
  assert.deepEqual(ids, [801459, 801684])
  for (let k = 0; k < ids.length; k++) {
    const x = state()
    maskPreviousFlightInputs(x, {}, new Set([ids[k]]))
    for (let j = 0; j < x.feedback.cells.length; j++)
      assert.equal(x.feedback.cells[j], j === ix[k] ? 0 : 0.47)
    assert.ok(x.relay.every((t) => t === 0.31))
  }
})
test('After airborne activity, the first interval is identical with type and body-ID silencing of IN06B019', () => {
  const init = () => ({ w: new CandidateRoom(diskLab({ rv: 20 })) })
  const trial = init()
  for (let n = 0; n < 110; n++) trial.w.step()
  const fly = trial.w.flies[0]
  assert.ok(fly.stats.flights > 0 && ix.some((i) => fly.thirstCandidate.wingPower.feedback.cells[i] > 0))
  const checkpoint = saveCandidate(trial, 'presynaptic')
  function branch(cut) {
    const { w } = restoreCandidate(checkpoint, init, 'presynaptic')
    Object.assign(w.cut, cut)
    const a = w.flies[0],
      f = a.brain.wings,
      m = a.thirstCandidate.wingPower
    const history = []
    for (let k = 0; k < 24; k++) {
      w.step()
      history.push([
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.body.stroke,
        ...f.drive,
        ...f.ifm,
        ...m.feedback.cells,
        ...m.hinge.rate.iii1,
        ...m.hinge.rate.iii3,
      ])
    }
    return history
  }
  const type = branch({ IN06B019: true })
  assert.deepEqual(branch({ bodyIds: ids }), type)
  assert.deepEqual(branch({ bodyIds: new Set(ids) }), type)
  assert.notDeepEqual(branch({}), type)
})
