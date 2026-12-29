import test from 'node:test'
import assert from 'node:assert/strict'
import { collateralState, sampleCollaterals, collateralCurrent } from '../thirst_circuit/psi_inputs.mjs'
import db from '../thirst_circuit/psi_inputs.json' with { type: 'json' }
import motor from '../motor/projections.json' with { type: 'json' }
import init from '../motor/initiation.json' with { type: 'json' }
import landing from '../thirst_circuit/landing_inputs.json' with { type: 'json' }
import power from '../thirst_circuit/wing_power.json' with { type: 'json' }
import jumping from '../motor/jump-map.json' with { type: 'json' }
import { pools } from '../motor/connect.mjs'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-11, x + ' != ' + y)
const count = (arr) => arr.reduce((x, y) => x + y, 0)
test('additional PSI and elevator inputs are strictly disjoint from every assigned projection', () => {
  const slots = new Set(),
    prev = new Set()
  for (const parent of [motor, init, landing, power, jumping]) {
    for (const [key, rows] of Object.entries(parent.edges)) {
      const [a, b] = key.split('>')
      if (!['upper', 'raise', 'psi'].includes(b)) continue
      for (let j = 0; j < rows.length; j += 3)
        prev.add(parent.groups[a][rows[j + 1]] + '/' + parent.groups[b][rows[j]])
    }
  }
  for (const [key, rows] of Object.entries(db.edges))
    for (const [, k, , , id] of rows) {
      const pair = id + '/' + db.targets[k].idx
      assert.ok(!prev.has(pair) && !slots.has(pair), pair + ' ' + key)
      slots.add(pair)
    }
  assert.equal(prev.size, 1515)
  assert.equal(slots.size, 2320)
  assert.equal(count(db.targets.slice(0, 2).map((x) => x.added)), 6236)
  assert.equal(count(db.targets.slice(2).map((x) => x.added)), 13127)
})
test('transmitter sign, open channels, fixed loads and independent source interruptions', () => {
  const zero = (groups) =>
    Object.fromEntries(Object.entries(groups).map(([k, ids]) => [k, new Float64Array(ids.length)]))
  const wings = zero(motor.groups),
    launch = zero(init.groups),
    local = zero(landing.groups)
  const q = collateralState()
  const t = {
    circuit: { maintenance: { vpre: local.vpre } },
    wingPower: {
      collaterals: q,
      relay: local.relay,
      feedback: { cells: local.local },
      takeoff: { interneuron: { in13: new Float64Array(8) } },
    },
  }
  const actor = { brain: { environment: { flight: launch } }, thirstCandidate: t }
  const legs = {
    posture: wings.posture,
    touchIN: wings.touchIN,
    tactile: new Float64Array(2),
    sense: new Float64Array(18),
  }
  wings.wingCS[0] = 0.6
  wings.wingCS[1] = 0.1
  for (let i = 0; i < local.relay.length; i++) local.relay[i] = (i % 7) / 8
  for (const cut of [
    {},
    { noPSIInputs: true },
    { noAdditionalRaise: true },
    { noAdditionalPSI: true },
    { powerRelay: true },
    { wingPSI: true },
    { noGluPSI: true },
  ]) {
    const omit = new Set([db.edges.relay[3][5]])
    sampleCollaterals(actor, wings, legs, cut, omit)
    for (let j = 0; j < db.targets.length; j++) {
      let signal = 0,
        open = 0
      if (!cut.noPSIInputs && !(j < 2 ? cut.noAdditionalPSI : cut.noAdditionalRaise)) {
        for (const key of ['relay', 'wingCS']) {
          if (key === 'relay' ? cut.powerRelay : cut.wingPSI) continue
          for (const [slot, post, count, sign, , body, code] of db.edges[key]) {
            if (post !== j || omit.has(body) || (cut.noGluPSI && code === 3)) continue
            const rate = key === 'relay' ? local.relay[slot] : wings.wingCS[pools.wingCS[slot]]
            signal += rate * count * sign
            open += rate * count * Math.abs(sign)
          }
        }
      }
      close(q.current[j], signal)
      close(q.open[j], open)
      const load = db.targets[j].total
      close(collateralCurrent(q, j, 0.1), (0.1 * load + signal) / (load + open))
    }
  }
})
