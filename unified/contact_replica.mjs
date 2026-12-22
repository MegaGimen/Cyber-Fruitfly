import { graph } from './native_node.mjs'
import { groups } from './rivals.mjs'
import { channel, checkSensory, vAB, malTypes, P1Types } from './contact_atlas.mjs'
import { withCompartments } from './arbors.mjs'
import assert from 'node:assert/strict'
const real = withCompartments(graph)
checkSensory(real)
const pool = { ...groups, ...channel }
pool.LgLG1b = Object.entries(groups)
  .filter(([k]) => k.startsWith('LgLG1b_'))
  .flatMap(([k, v]) => v)
pool.LgLG1a = Object.entries(groups)
  .filter(([k]) => k.startsWith('LgLG1a_'))
  .flatMap(([k, v]) => v)
pool.Fall = [...pool.F, ...pool.FB]
pool.Mall = [...pool.M, ...pool.MA]
pool.both = [...pool.Fall, ...pool.Mall]
pool.FM = [...pool.F, ...pool.M]
assert.equal(pool.mAL.length, 98)
assert.equal(pool.F.length, 27)
assert.equal(pool.M.length, 37)
const keys = [
  'F',
  'M',
  'FB',
  'MA',
  'LgAG1',
  'AN05B023a',
  'PPN1',
  ...vAB,
  'mAL',
  'mAL_m1',
  'mAL_m8',
  'pC1_3c',
  'pC1_4a',
  'pC1_4b',
  'pC1cluster',
  'SS59911',
  'SS86900',
  'Tk',
  'AIP',
  'pIP10',
  'dPR1',
  'DNp06',
  'DNpe050',
  'left',
  'right',
]
const projections = [
  ['F', 'vAB3'],
  ['vAB3', 'mAL'],
  ['vAB3', 'pC1cluster'],
  ['LgLG1b', 'PPN1'],
]
const row = (i) => real.arbors[i] ?? real.links.subarray(real.ptr[i], real.ptr[i + 1])
function variant(mask) {
  const extra = []
  const changes = []
  for (const [k, [source, dest]] of projections.entries()) {
    if (!(mask & (1 << k))) continue
    const targets = new Set(pool[dest])
    let contacts = 0,
      shifted = 0
    for (const i of pool[source]) {
      const r = row(i)
      for (let j = 0; j < r.length; j++)
        if (targets.has(r[j] & 262143)) {
          contacts += r[j] >>> 18
          if (real.sign[i] >= 0) continue
          const list = (extra[i] ??= new Int8Array(r.length).fill(1))
          assert.equal(list[j], 1)
          list[j] = -1
          shifted += r[j] >>> 18
        }
    }
    changes.push({ source, dest, contacts, shifted })
  }
  return { g: mask ? { ...real, terminalPolarity: extra } : real, changes }
}
const variants = Array.from({ length: 16 }, (_, i) => variant(i))
export { pool, real, variants, keys, row }

import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from './nerve_readout.mjs'
const round = (x) => +x.toFixed(6)
const measure = keys.flatMap((k) => pool[k].map((i) => [k, i]))
const map = new Map([...P1Types, ...malTypes].flatMap((k) => pool[k].map((i) => [i, k])))
export function stimulate({ strength, target, mask, off, duration = 200 }, configure = null) {
  const n = new NerveCord(variants[mask].g, 0.275, 2000, 0.15)
  if (configure) configure(n)
  if (off) for (const i of pool[off]) n.silent[i] = 1
  for (const i of pool[target]) {
    assert.ok(!real.motor[i])
    n.inject(i, strength)
  }
  const v = Object.fromEntries(keys.map((k) => [k, { min: -52, peak: -52, first: null, spikes: 0 }]))
  const subtypes = {}
  let effectors = 0,
    all = 0
  for (let j = 0; j < 300; j++) {
    if (j === duration) for (const i of pool[target]) n.inject(i, 0)
    n.advance(10)
    all += n.fired
    effectors += n.efferent
    for (let h = 0; h < n.nEmitted; h++) {
      const i = n.emitted[h]
      const name = map.get(i)
      if (name) subtypes[name] = (subtypes[name] ?? 0) + n.spikes[i]
    }
    for (const [key, i] of measure) {
      const vm = membrane(n, i)
      const r = v[key]
      r.min = Math.min(r.min, vm)
      r.peak = Math.max(r.peak, vm)
      if (n.spikes[i]) {
        r.first ??= j + 1
        r.spikes += n.spikes[i]
      }
    }
  }
  for (const k of keys) {
    v[k].min = round(v[k].min)
    v[k].peak = round(v[k].peak)
  }
  return { all, effectors, v, subtypes }
}
