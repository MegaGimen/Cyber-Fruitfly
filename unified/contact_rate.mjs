// Static rate-transfer checks and replay of the body under distinct
// receptor transducers. Keep all failures at the one-second and body scales.
import { observe, replay } from './contact_capture.mjs'
import { Peripheral, contactRates } from './tarsal_input.mjs'
import { sustainedCurrent } from './archive_skin.mjs'
import { pool, real, variants } from './contact_replica.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import size from '../results/unified/contact/sensitivity.json' with { type: 'json' }
import initial from '../results/unified/contact/replay.json' with { type: 'json' }
import assert from 'node:assert/strict'
const dest = new URL('../results/unified/contact/rates.json', import.meta.url)
const check = process.argv.includes('--check')
const path = process.env.CYBER_RATE_PROGRESS
const fine = (n) => {
  for (const r of size.rows) n.efficacy[r.index] = r.coeff.fine
}
const observed = [
  'F',
  'M',
  'FB',
  'MA',
  'AN09B017e',
  'AN09B017f',
  'AN09B017g',
  'PPN1',
  'mAL',
  'pC1_3c',
  'pC1cluster',
  'Tk',
  'AIP',
  'left',
  'right',
]
const group = new Map()
for (const k of observed)
  for (const i of pool[k]) {
    const a = group.get(i) ?? []
    a.push(k)
    group.set(i, a)
  }
function capture(days, cue, mode) {
  const a = { age: days * 86400, rival: { skin: new Peripheral() } }
  const skin = a.rival.skin
  if (mode === 'constant') sustainedCurrent(a)
  const n = new NerveCord(mode === 'anatomy' ? variants[7].g : real, 0.275, 2000, 0.15)
  if (mode === 'anatomy') fine(n)
  const s = {}
  skin.reset(s)
  const v = cue === 'F' ? s.hd : s.ppkSeven
  v[0] = v[1] = 1
  const counts = Object.fromEntries(observed.map((k) => [k, 0]))
  for (let j = 0; j < 100; j++) {
    skin.drive(n, s, a, {}, 0.01)
    n.advance()
    for (let h = 0; h < n.nEmitted; h++) {
      const i = n.emitted[h]
      for (const k of group.get(i) ?? []) counts[k] += n.spikes[i]
    }
  }
  const expected = contactRates(a.age)[cue === 'F' ? 0 : 1]
  return { days, cue, mode, counts, expected, perCell: counts[cue] / pool[cue].length }
}
const benchmark = []
for (const days of [2, 4, 7])
  for (const cue of ['F', 'M'])
    for (const mode of ['constant', 'measured', 'anatomy']) {
      const t = capture(days, cue, mode)
      benchmark.push(t)
      console.log(days, cue, mode, t.expected, t.perCell.toFixed(2), t.counts.pC1cluster)
    }
const modes = [
  [false, true],
  [true, true],
  [true, false],
]
const arms = [[0], [7], [7, 'F'], [7, 'mAL']]
const result = check
  ? JSON.parse(await readFile(dest))
  : process.argv.includes('--resume')
    ? JSON.parse(await readFile(path))
    : { modes, arms, benchmark, rows: [] }
assert.deepEqual(benchmark, result.benchmark)
assert.deepEqual(modes, result.modes)
assert.deepEqual(arms, result.arms)
for (const id of initial.plan)
  for (const [proximal, measured] of modes) {
    if (check && id !== 'orchard') continue
    const matches = (f) => f.id === id && f.proximal === proximal && f.measured === measured
    if (!check && result.rows.some(matches)) continue
    const list = observe(id, { proximal, measured })
    for (const f of list) {
      const old = initial.rows.find((r) => r.id === id && r.index === f.index)
      if (!proximal) assert.deepEqual(f.contacts, old.contacts)
      const trials = arms.map((arm) => replay(f, arm, arm[0] ? fine : null))
      for (const k of observed) {
        const key = k === 'PPN1' ? 'AN05B102a' : k
        assert.equal(trials[0].counts[k], f.counts[key])
      }
      const t = { id, proximal, measured, index: f.index, contacts: f.contacts, trials }
      if (check)
        assert.deepEqual(
          t,
          result.rows.find((row) => matches(row) && row.index === f.index),
        )
      else result.rows.push(t)
      console.log(
        id,
        f.index,
        +proximal,
        +measured,
        f.contacts.length,
        ...trials.map((t) =>
          ['F', 'M', 'AN09B017f', 'PPN1', 'mAL', 'pC1cluster', 'Tk', 'AIP', 'left', 'right']
            .map((k) => t.counts[k])
            .join('/'),
        ),
      )
    }
    if (!check && path) {
      await writeFile(path + '.next', JSON.stringify(result))
      await rename(path + '.next', path)
    }
  }
assert.equal(result.rows.length, initial.rows.length * modes.length)
if (!check) await writeFile(dest, JSON.stringify(result) + '\n')
