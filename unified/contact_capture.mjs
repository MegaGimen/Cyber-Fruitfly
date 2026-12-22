import { sustainedCurrent, uncouple } from './archive_skin.mjs'
// Current changes are collected before each 10-ms window, including photo
// initialization. A replay is not allowed to affect the recorded body.
import { pool, real, variants, keys } from './contact_replica.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from './nerve_readout.mjs'
import body from '../fly-brain/public/data/bodymap.json' with { type: 'json' }
import assert from 'node:assert/strict'
const watch = ['ORN_VA1v', 'VA1v_adPN', 'ORN_DA1', 'DA1_lPN', 'LgLG1a', 'LgLG1b', 'pC1_1a', 'pC1_2a', ...keys]
const round = (x) => +x.toFixed(6)
const fresh = ([mask = 0, cut = '', load = 2000, dep = 0.15]) => {
  const c = new NerveCord(variants[mask].g, 0.275, load, dep)
  if (cut) for (const i of cut.split('+').flatMap((k) => pool[k])) c.silent[i] = 1
  return c
}
function observe(id, { proximal = false, measured = false } = {}) {
  const w = new Community(setup(id))
  for (const a of w.flies) {
    uncouple(a)
    a.rival.skin.proximal = proximal
    if (!measured) sustainedCurrent(a)
  }
  const records = []
  for (const [index, a] of w.flies.entries())
    if (a.sex === 'M') {
      const n = (a.rival.core = fresh([]))
      a.rival.photo = new Float32Array(body.eyes.reduce((s, t) => s + t.idx.length, 0))
      const f = { id, index, frames: [], contacts: [], initial: null }
      const input = n.inject.bind(n),
        run = n.advance.bind(n)
      let cells = [],
        values = []
      n.inject = (i, x) => {
        const value = Math.fround(x)
        if (n.current[i] !== value) {
          assert.ok(real.sensory[i] && !real.motor[i])
          cells.push(i)
          values.push(value)
        }
        return input(i, value)
      }
      n.advance = (steps) => {
        if (!f.initial) f.initial = n.v.slice()
        f.frames.push([Uint32Array.from(cells), Float32Array.from(values)])
        cells = []
        values = []
        for (const s of a.stimulus.sites) f.contacts.push([w.ms, s.leg, s.donor, round(s.seven), round(s.hd)])
        return run(steps)
      }
      records.push(f)
    }
  for (let j = 0; j < 300; j++) w.step()
  for (const f of records) f.counts = w.flies[f.index].rival.sum
  return records
}
const vKeys = [
  'AN05B023a',
  'PPN1',
  'AN09B017e',
  'AN09B017f',
  'AN09B017g',
  'mAL',
  'pC1_1a',
  'pC1_2a',
  'pC1_3c',
  'pC1_4a',
  'pC1_4b',
  'pC1cluster',
  'Tk',
  'AIP',
]
const cells = new Map()
for (const k of watch)
  for (const i of pool[k]) {
    const list = cells.get(i) ?? []
    list.push(k)
    cells.set(i, list)
  }
function replay(f, arm, configure = null) {
  const n = fresh(arm)
  if (configure) configure(n)
  n.v.set(f.initial)
  let all = 0,
    motor = 0
  const counts = Object.fromEntries(watch.map((k) => [k, 0])),
    first = {}
  const voltage = Object.fromEntries(vKeys.map((k) => [k, [-52, -52]]))
  for (const [ids, values] of f.frames) {
    for (let j = 0; j < ids.length; j++) n.inject(ids[j], values[j])
    n.advance()
    all += n.fired
    motor += n.efferent
    for (let j = 0; j < n.nEmitted; j++) {
      const i = n.emitted[j]
      const keys = cells.get(i)
      if (!keys) continue
      for (const k of keys) {
        counts[k] += n.spikes[i]
        first[k] ??= n.clock / 10
      }
    }
    for (const k of vKeys) {
      const v = voltage[k]
      for (const i of pool[k]) {
        const x = membrane(n, i)
        v[0] = Math.min(v[0], x)
        v[1] = Math.max(v[1], x)
      }
    }
  }
  for (const k of vKeys) voltage[k] = voltage[k].map(round)
  return { all, motor, voltage, counts, first }
}
export { observe, replay }
