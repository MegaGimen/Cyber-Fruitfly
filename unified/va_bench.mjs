// Focal edge removal on the expanded read-only CSR. All changes are
// isolated to copies of affected rows. No behavioral outputs enter.
import { pool, real, row } from './contact_replica.mjs'
import { Peripheral } from './tarsal_input.mjs'
import { Antennae } from './antenna.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from './nerve_readout.mjs'
import va from './va_ids.json' with { type: 'json' }
import assert from 'node:assert/strict'
const sets = { ...pool, ...va.indices }
const candidate = sets.v2LN36
for (const [j, i] of candidate.entries()) {
  assert.equal(real.ids[i], va.ids.v2LN36[j])
  assert.equal(real.sign[i], -1)
}
const names = [
  'ORN_DA1',
  'ORN_VA1v',
  'DA1_lPN',
  'VA1v_adPN',
  'v2LN36',
  'pC1cluster',
  'Tk',
  'AIP',
  'left',
  'right',
]
const shut = {
  incoming: ['ORN_DA1', 'v2LN36'],
  outgoing: ['v2LN36', 'VA1v_adPN'],
  presyn: ['v2LN36', 'ORN_VA1v'],
  recurrent: ['ORN_VA1v', 'v2LN36'],
  direct: ['ORN_VA1v', 'VA1v_adPN'],
}
const variants = {}
for (const [k, [pre, post]] of Object.entries(shut)) {
  const target = new Set(sets[post])
  const g = { ...real, arbors: real.arbors.slice() }
  let count = 0
  for (const i of sets[pre]) {
    const src = row(i)
    const dst = src.filter((e) => {
      if (!target.has(e & 262143)) return true
      count += e >>> 18
      return false
    })
    if (dst.length !== src.length) g.arbors[i] = dst
  }
  variants[k] = { g, count }
}
const counts = Object.fromEntries(Object.entries(variants).map(([k, v]) => [k, v.count]))
assert.deepEqual(counts, { incoming: 4243, outgoing: 761, presyn: 282, recurrent: 2642, direct: 12002 })
export function cord(arm = 'intact') {
  const n = new NerveCord(variants[arm]?.g ?? real, 0.275, 2000, 0.15)
  if (arm === 'silence') for (const i of candidate) n.silent[i] = 1
  if (arm === 'cutCVA') for (const i of sets.ORN_DA1) n.silent[i] = 1
  return n
}
const owner = new Map()
for (const key of names) for (const i of sets[key]) owner.set(i, key)
const round = (v) => +v.toFixed(6)
export function read(n, step, frames) {
  const result = Object.fromEntries(names.map((k) => [k, 0]))
  const each = new Uint16Array(8)
  let min = -52,
    max = -52,
    mean = 0,
    early = 0,
    late = 0
  for (let j = 0; j < frames; j++) {
    step(j, n)
    n.advance()
    for (let k = 0; k < n.nEmitted; k++) {
      const i = n.emitted[k],
        name = owner.get(i)
      if (name) result[name] += n.spikes[i]
    }
    for (const [k, i] of sets.VA1v_adPN.entries()) {
      const x = membrane(n, i)
      each[k] += n.spikes[i]
      min = Math.min(min, x)
      max = Math.max(max, x)
      mean += x
      if (j < 50) early += n.spikes[i]
      if (j >= frames - 50) late += n.spikes[i]
    }
  }
  assert.equal(
    result.VA1v_adPN,
    each.reduce((s, v) => s + v, 0),
  )
  return {
    counts: result,
    early,
    late,
    min: round(min),
    max: round(max),
    mean: round(mean / (frames * 8)),
    each: Array.from(each),
  }
}
export function isolated(pa, cva, arm = 'intact', days = 4, offset = 0) {
  const n = cord(arm)
  const nose = new Antennae(offset),
    taste = new Peripheral(),
    s = {}
  nose.left = nose.right = cva
  taste.reset(s)
  s.paL = s.paR = pa
  const animal = { age: days * 86400 }
  return read(
    n,
    () => {
      nose.drive(n, 0.01, {})
      taste.drive(n, s, animal, { taste: true }, 0.01)
    },
    300,
  )
}
export { counts, sets }
