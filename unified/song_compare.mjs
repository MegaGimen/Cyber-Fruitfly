// Replay each recorded presynaptic stream through the same three projections.
// These response comparisons are open-loop; changes must later be tested
// with new trajectories before interpreting them as behavioural effects.
import { Axons, SharedInput, sourceTypes } from './song_current.mjs'
import { referenceHz } from './va_input.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const folder = new URL('../results/unified/central/', import.meta.url).pathname
const tmp = process.env.CYBER_CENTRAL
const pilot = process.argv.includes('--pilot')
const source = JSON.parse(readFileSync(pilot ? tmp : folder + 'sources.json'))
const out = folder + 'comparison.json'
const arms = {
  base: { base: true },
  LH007: { only: ['LH007m'] },
  LH008: { only: ['LH008m'] },
  pair: { only: ['LH007m', 'LH008m'] },
  suppress: { only: ['LH007m'], oneStage: 2 },
  pairTerminal: { only: ['LH007m', 'LH008m'], oneStage: 2 },
  pairMiddle: { only: ['LH007m', 'LH008m'], oneStage: 1 },
  pairFirst: { only: ['LH007m', 'LH008m'], oneStage: 0 },
  pairLater: { only: ['LH007m', 'LH008m'], noStage: 0 },
  odor: { olfOnly: true },
  direct: {},
  diff: { linear: true },
  postOnly: { noStage: 0 },
  noC: { noStage: 1 },
  noOut: { noStage: 2 },
  noL: { LH007m: true, LH008m: true },
  noI: { LH007m: true },
  noE: { LH008m: true },
  noPipe: { noPair: ['LH007m', 2] },
  noVP: { VA1v_vPN: true },
  noPN: { VA1v_adPN: true },
  restore: {},
}
const round = (x) => +x.toFixed(9) + 0
function trial(key, item, rate = referenceHz) {
  const src = new Axons(rate),
    gate = new SharedInput()
  const hit = {}
  const storage = Object.fromEntries(
    Object.keys(arms).map((k) => [
      k,
      { c: 0, z: 0, max: 0, zero: 0, sat: 0, positive: [0, 0, 0], negative: [0, 0, 0], difference: 0 },
    ]),
  )
  let deviation = 0
  for (const [v, chem, score] of item.signals) {
    src.step(v)
    for (let i = 0; i < v.length; i += 2) {
      const type = sourceTypes[v[i]]
      hit[type] = (hit[type] ?? 0) + v[i + 1]
    }
    for (const [k, a] of Object.entries(arms)) {
      gate.read(src, a)
      const r = storage[k]
      if (k === 'base' && rate === referenceHz)
        deviation = Math.max(deviation, Math.abs(gate.output - score), Math.abs(gate.chem - chem))
      r.c += gate.chem
      r.z += gate.output
      r.max = Math.max(r.max, gate.output)
      r.difference += Math.abs(gate.output - score)
      r.zero += +(gate.output <= 0)
      r.sat += +(gate.output > 1.7)
      for (let j = 0; j < 3; j++) {
        r.positive[j] += gate.excitatory[j]
        r.negative[j] += gate.inhibitory[j]
      }
    }
  }
  assert.ok(deviation <= 5.1e-9)
  for (const r of Object.values(storage)) {
    for (const k of ['c', 'z', 'difference']) r[k] = round(r[k] * 0.01)
    r.max = round(r.max)
    for (const k of ['positive', 'negative']) r[k] = r[k].map((z) => round(z * 0.01))
  }
  assert.deepEqual(storage.direct, storage.restore)
  return { key, actor: item.j, ms: 10 * item.signals.length, rate, hit, deviation, storage }
}
const output = []
for (const q of source)
  for (const a of q.actors) {
    const v = trial(q.key, a)
    output.push(v)
    for (const scale of [0.5, 2]) output.push(trial(q.key, a, referenceHz * scale))
    console.log(
      q.key,
      a.j,
      ...[
        'base',
        'suppress',
        'LH007',
        'LH008',
        'pair',
        'pairLater',
        'odor',
        'direct',
        'postOnly',
        'noPipe',
        'noPN',
      ].map((k) => +v.storage[k].z.toFixed(4)),
      v.hit.LH007m,
      v.hit.LH008m,
    )
  }
if (!pilot) {
  assert.equal(source.length, 13)
  assert.equal(output.length, 60)
  if (process.argv.includes('--check')) assert.deepEqual(output, JSON.parse(readFileSync(out)))
  else writeFileSync(out, JSON.stringify(output) + '\n')
}
