import assert from 'node:assert/strict'
import test from 'node:test'
import { RelativeFlow } from '../night/model/wind.mjs'
import {
  bindAirflow,
  unbindAirflow,
  publishAntenna,
  windCurrent,
  windCore,
} from '../thirst_circuit/wind_collaterals.mjs'
import data from '../thirst_circuit/wind_collaterals.json' with { type: 'json' }
import wing from '../thirst_circuit/wing_power.json' with { type: 'json' }
import normal from '../thirst_circuit/circuit.json' with { type: 'json' }
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-12, x + ' differs from ' + y)
function build() {
  const airflow = new RelativeFlow({}),
    s = { dim: 0.4, stroke: 0.3 }
  const m = { relay: new Float64Array(wing.groups.relay.length) }
  const c = { g: normal.unified, v: new Float64Array(normal.unified.nodes.length) }
  const a = {
    body: { vx: 5, vy: 7 },
    vz: 12,
    yaw: 0.2,
    thorax: { airflow },
    thirstCandidate: { wingPower: m, circuit: c },
  }
  bindAirflow(a)
  return { a, m, c, airflow, s }
}
const env = { windX: -300, windY: 15, windZ: 0 }
test('identical relative flow and JO transduction, existing WED and AMMC owners supply all downstream reads', () => {
  const { a, m, c, airflow: r, s } = build(),
    independent = new RelativeFlow({})
  const owners = new Set([...data.shared.relay, ...data.shared.core].map(([j]) => j))
  assert.equal(owners.size, 11)
  assert.equal(data.rows.length, 2336)
  assert.equal(
    data.rows.reduce((v, x) => v + x[3], 0),
    12025,
  )
  for (let i = 0; i < 25; i++) {
    a.yaw += 0.15
    independent.sense(a, env, { ...s }, {})
    r.sense(a, env, s, {})
    for (const k of ['signal', 'deflection', 'jo', 'mid']) assert.deepEqual(r[k], independent[k])
    for (let j = 0; j < r.windIN.length; j++) if (!owners.has(j)) close(r.windIN[j], independent.windIN[j])
    for (const [j, k] of data.shared.relay) close(Math.tanh(m.antenna.atRelay[k]), r.mid[j])
    for (const [j, k] of data.shared.core) close(Math.tanh(windCore(c, k)), r.mid[j])
    c.v.fill(i / 80)
    m.relay.fill(i / 60)
    publishAntenna(a)
    for (const [j, k] of data.shared.relay) assert.equal(r.windIN[j], m.relay[k])
    for (const [j, k] of data.shared.core) assert.equal(r.windIN[j], c.v[k])
  }
  unbindAirflow(a)
  assert.equal(r.sense, independent.sense)
})
test('each new receiving cell sees only its own physically counted currents', () => {
  for (const cut of [{}, { noWindCentral: true }, { noWindPeripheral: true }, { JOwind: true }]) {
    const { a, m, airflow: r, s } = build()
    r.sense(a, env, s, cut)
    const q = m.antenna
    const curr = new Float64Array(data.targets.length),
      load = new Float64Array(data.targets.length)
    for (const [name, i, j, count, polarity] of data.rows) {
      if (name === 'jo' ? cut.noWindPeripheral : cut.noWindCentral) continue
      const x = r[name][i] * count * polarity
      curr[j] += x
      load[j] += Math.abs(x)
    }
    for (const [j, [key, slot, , , full]] of data.targets.entries()) {
      close(q.current[j], curr[j])
      close(q.open[j], load[j])
      close(windCurrent(q, key, slot, 0.25), (0.25 * full + curr[j]) / (full + load[j]))
    }
    if (cut.JOwind) assert.ok(r.jo.every((x) => x === 0))
    else assert.ok(load.some((x) => x > 0))
  }
})
