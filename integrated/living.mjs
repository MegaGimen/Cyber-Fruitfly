// Longer mixed exposures without the UI ring. Keep all failures and compare
// the prefix with the exact same initial body in the live chamber.
import '../unified/native_node.mjs'
import { IntegratedRoom } from './room.mjs'
import { prepare } from './scenes.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import expected from '../results/integrated/initial.json' with { type: 'json' }
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const dest = new URL('../results/integrated/living.json', import.meta.url)
const check = process.argv.includes('--check')
const saved = check ? JSON.parse(readFileSync(dest)) : []
const trials = [
  ['screenPair', 30],
  ['court', 10],
  ['rivals', 10],
  ['screen', 30],
  ['pool', 30],
  ['open', 30],
  ['fruit', 30],
  ['thirst', 20],
]
for (const [key, seconds] of trials) {
  const ref = expected.find((q) => q.key === key)
  const w = new IntegratedRoom(prepare(key)),
    ledger = new IntakeLedger(w)
  const stream = createHash('sha256'),
    series = []
  let social = w.flies.map(() => ({ song: 0, contact: 0, grip: 0, joined: 0 }))
  for (let i = 1; i <= seconds * 100; i++) {
    w.step()
    ledger.tick(w)
    const rows = w.flies.map((a, j) => {
      const s = a.stats,
        t = a.thorax,
        q = a.integration
      if (i === ref.ticks)
        assert.deepEqual(
          [s.foodNL, s.waterNL, s.flights],
          [ref.rows[j].food, ref.rows[j].water, ref.rows[j].air],
        )
      assert.equal(q.samples, a.palate.primary.steps)
      const contact = social[j]
      contact.song += +(a.muscle.song > 0.2)
      contact.contact += +(a.socialPressure > 0)
      contact.grip += +(a.command.grip > 0)
      contact.joined += +!!a.pair
      const values = [
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.e,
        a.thermal.water,
        s.foodNL,
        s.waterNL,
        s.flights,
        t.landed,
        t.repeat,
        a.memory.writes,
        a.memory.changed,
        a.mech.wallHits,
        q.vision.slowing,
        q.vision.observation,
      ]
      assert.ok(values.every(Number.isFinite))
      return values
    })
    if (i % 100 === 0) series.push(rows)
    stream.update(JSON.stringify(rows))
    if (i % 500 === 0)
      console.log(
        key,
        i,
        rows.map((x) => x.slice(6, 12)),
      )
  }
  const record = {
    key,
    seconds,
    series,
    social,
    account: ledger.finish(),
    digest: stream.digest('hex'),
    maxError: w.maxError,
  }
  assert.ok(w.maxError < 1e-5)
  if (check)
    assert.deepEqual(
      record,
      saved.find((x) => x.key === key),
    )
  else saved.push(record)
  console.log('complete', key, social)
  globalThis.gc?.()
}
assert.equal(saved.length, trials.length)
if (!check) writeFileSync(dest, JSON.stringify(saved) + '\n')
