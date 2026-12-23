import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import { IrRoom } from '../unified/ir52_room.mjs'
import { treatments } from '../unified/ir52_conditions.mjs'
import { release } from '../radial/scenes.mjs'
import { readout } from '../unified/rivals.mjs'
import { organs, verifyInput } from '../unified/ir52_receptor.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const dir = new URL('../results/unified/', import.meta.url).pathname
const out = dir + 'perception/timing.json'
const g = withCompartments(graph)
const labels = new Map(
  readFileSync(new URL('../native_fly/graph/nodes.csv', import.meta.url), 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((k) => {
      const x = k.trim().split(',')
      return [+x[1], x.slice(3).join(',') || '?']
    }),
)
const info = (i) => ({ body: g.ids[i], idx: i, type: labels.get(g.ids[i]) })
const endings = new Set(organs.flat())
verifyInput(g)
const stop = 1220
const effect = JSON.parse(readFileSync(dir + 'central/effects.json')).find(
  (q) => q.id === 'contactC' && q.arm === 'full' && !q.block,
)
assert.equal(effect.rows[0].diff.chem.first[0], stop)
const stamp = () => createHash('sha256')
function record(condition) {
  const w = new IrRoom(release('contactC'), treatments[condition])
  const a = w.flies[0],
    skin = a.rival.skin,
    drive = skin.drive.bind(skin)
  const times = Array(g.n),
    frames = new Uint16Array(g.n),
    order = new Uint32Array(g.n)
  const neural = stamp(),
    motor = stamp()
  let all = 0,
    setup = false
  skin.drive = (n, ...args) => {
    drive(n, ...args)
    if (setup) return
    setup = true
    assert.ok(n.clock === 0 && n.graph.n === g.n && n.gain === 0.275 && n.depression === 0.15)
    const fn = n.advance.bind(n)
    n.advance = (steps) => {
      let seen = 0,
        fired = 0,
        afferents = 0,
        efferent = 0,
        visited = 0
      for (let j = 0; j < steps; j++) {
        const tick = n.clock
        fired += fn(1)
        afferents += n.afferents
        efferent += n.efferent
        visited += n.visited
        for (let t = 0; t < n.nEmitted; t++) {
          const i = n.emitted[t]
          if (!frames[i]) order[seen++] = i
          frames[i]++
          ;(times[i] ??= []).push(tick)
        }
      }
      n.nEmitted = seen
      for (let j = 0; j < seen; j++) {
        const i = order[j]
        n.emitted[j] = i
        n.spikes[i] = frames[i]
        frames[i] = 0
      }
      all += fired
      n.fired = fired
      n.efferent = efferent
      n.afferents = afferents
      n.visited = visited
      return fired
    }
  }
  const trace = []
  while (w.ms < stop) {
    w.step()
    if (w.ms < stop)
      motor.update(
        JSON.stringify(
          w.flies.map((a) => [
            a.x,
            a.y,
            a.z,
            a.yaw,
            a.speed,
            a.brain.chem,
            a.brain.P1,
            a.muscle.song,
            a.body.left,
            a.body.right,
          ]),
        ),
      )
    trace.push([w.ms, a.rival.sum.VA1v_adPN, a.brain.chem, a.brain.P1])
  }
  assert.ok(setup)
  assert.equal(trace.at(-1)[2], effect.rows[0].diff.chem.first[condition === 'off' ? 1 : 2])
  let sum = 0
  for (let i = 0; i < times.length; i++)
    if (times[i]) {
      sum += times[i].length
      neural.update(JSON.stringify([i, ...times[i]]))
    }
  assert.equal(sum, all)
  return {
    times,
    summary: { condition, all, motor: motor.digest('hex'), neural: neural.digest('hex'), trace },
  }
}
const off = record('off'),
  full = record('full')
assert.equal(off.summary.motor, full.summary.motor)
const diffs = new Map()
for (let i = 0; i < g.n; i++) {
  const x = off.times[i] ?? [],
    y = full.times[i] ?? []
  let j = 0
  while (j < x.length && j < y.length && x[j] === y[j]) j++
  if (j === x.length && j === y.length) continue
  const old = x[j] ?? Infinity,
    novel = y[j] ?? Infinity
  diffs.set(i, {
    ...info(i),
    first: Math.min(old, novel),
    sign: novel < old ? 1 : -1,
    last: x[j - 1] ?? null,
    off: x.length,
    full: y.length,
    receptor: endings.has(i),
  })
}
console.log('whole', off.summary.all, full.summary.all, 'differences', diffs.size)
const changed = [...diffs.values()].sort((a, b) => a.first - b.first || a.idx - b.idx)
const affected = readout.VA1v_adPN.flatMap((i) => (diffs.has(i) ? [diffs.get(i)] : [])).sort(
  (a, b) => a.first - b.first,
)
console.log('VA1v', affected)
const delay = 18
const edges = new Map()
for (const q of changed) edges.set(q.idx, [])
for (const x of changed) {
  const i = x.idx,
    local = g.arbors[i],
    row = local ?? g.links,
    start = local ? 0 : g.ptr[i]
  for (let k = start; k < (local ? local.length : g.ptr[i + 1]); k++) {
    const j = row[k] & 262143,
      t = diffs.get(j)
    if (!t || x.first + delay >= t.first) continue
    const s = g.sign[i] * (g.terminalPolarity?.[i]?.[k - start] ?? 1),
      n = row[k] >>> 18
    edges.get(j).push([i, n, s])
  }
}
const response = (events, t, last) => {
  let used = 0,
    emitted = 0,
    v = 0
  for (const f of events ?? []) {
    const now = f + delay,
      d = t - now
    if (d <= 0) break
    const release = 1 - used * Math.exp(-(now - emitted) / 1400)
    used = Math.fround(1 - release * 0.85)
    emitted = now
    if (last !== null && now < last + 22) continue
    v += (release * (Math.exp(-d * 0.005) - Math.exp(-d * 0.02))) / 3
  }
  return v
}
const abs = Math.abs,
  round = (x) => +x.toFixed(12) + 0
const ways = []
for (const t of changed) {
  const input = edges.get(t.idx),
    gain = 0.275 * Math.fround(2000 / (2000 + g.fanIn[t.idx]))
  const contributors = []
  for (const [i, n, s] of input) {
    const a = response(off.times[i], t.first, t.last),
      b = response(full.times[i], t.first, t.last)
    const dv = (b - a) * s * n * gain
    if (dv === 0) continue
    contributors.push({ idx: i, n, s, dv: round(dv) })
  }
  contributors.sort((a, b) => abs(b.dv) - abs(a.dv) || a.idx - b.idx)
  t.parents = contributors
  t.differential = round(contributors.reduce((x, y) => x + y.dv, 0))
  t.fromIr = t.receptor || contributors.some((c) => diffs.get(c.idx).fromIr)
  t.naturalSign = Math.sign(t.differential) === t.sign
}
function path(t, positive) {
  const result = []
  while (t) {
    const source = t.receptor ? null : t.parents.find((k) => !positive || Math.sign(k.dv) === t.sign)
    result.push({
      index: t.idx,
      tick: t.first,
      type: t.type,
      body: t.body,
      contact: source ?? null,
      differential: t.differential,
    })
    t = source ? diffs.get(source.idx) : null
  }
  return result.reverse()
}
for (const j of affected) {
  const major = path(j, false),
    aligned = path(j, true)
  console.log(
    'path',
    major.map((x) => x.type + '@' + x.tick).join(' '),
    aligned.map((x) => x.type + '@' + x.tick).join(' '),
  )
  ways.push({ target: j.idx, major, aligned })
}
assert.ok(affected.length > 0)
const unresolved = changed.filter((x) => !x.receptor && !x.fromIr).map((t) => t.idx)
const mismatch = changed.filter((x) => !x.receptor && !x.naturalSign).map((t) => t.idx)
const result = { stop, summary: [off.summary, full.summary], changes: changed, ways, unresolved, mismatch }
const data = JSON.stringify(result) + '\n'
console.log('without root', unresolved.length, 'sign mismatch', mismatch.length, 'size', data.length)
if (process.argv.includes('--check')) assert.equal(data, readFileSync(out, 'utf8'))
else writeFileSync(out, data)
