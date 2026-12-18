// Conditions selected AFTER seeing two long stays by a wall. They are
// diagnostic examples, not additional independent trials. Only the bench
// alters the sensory gains or adds one external shadow at 60 seconds.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { loadRuntime } from './node.mjs'
import { trial } from './study.mjs'
import { meanderRows, silenceMeander } from './whole.mjs'
import { W, H } from '../../endocrine/brain.mjs'
import motion from '../../motor/projections.json' with { type: 'json' }
import navigation from '../../motor/periphery.json' with { type: 'json' }

const folder = new URL('../../results/world/', import.meta.url)
const dest = new URL('edge.json', folder)
const read = async (path) => JSON.parse(await readFile(path))
const digest = () => createHash('sha256')
const seeds = [4064653977, 470086119]
const cases = seeds.flatMap((seed) =>
  ['continue', 'front', 'shadow', 'silence'].map((perturbation) => ({
    seed,
    perturbation,
    steps: perturbation === 'continue' ? 12000 : 7500,
    scene: 4,
    tdt: true,
    grip: 'feedback',
  })),
)
function identify(graph) {
  const cells = meanderRows(graph)
  assert.ok(cells.every((i) => i >= 0))
  const stats = cells.map((i) => ({
    bodyId: graph.ids[i],
    incoming: 0,
    outgoing: 0,
    inputs: 0,
    outputs: 0,
    fromDNg100: 0,
    toDNa02: 0,
  }))
  const from = new Set(navigation.groups.speed),
    to = new Set(navigation.groups.dNa02)
  for (let src = 0; src < graph.n; src++) {
    const current = stats[cells.indexOf(src)]
    for (let i = graph.ptr[src]; i < graph.ptr[src + 1]; i++) {
      const dst = graph.links[i] & 262143,
        strength = graph.links[i] >>> 18
      if (current) {
        current.outgoing += strength
        current.outputs++
        if (to.has(dst)) current.toDNa02 += strength
      }
      if (dst !== cells[0] && dst !== cells[1]) continue
      const post = stats[dst === cells[0] ? 0 : 1]
      post.incoming += strength
      post.inputs++
      if (from.has(src)) post.fromDNg100 += strength
    }
  }
  return { cells, stats }
}
const columns = [
  'xMm',
  'yMm',
  'zMm',
  'up',
  'nearWall',
  'rim',
  'still',
  'front',
  'touch',
  'mdn',
  'reverse',
  'rest',
  'arousal',
  'raise',
  'takeoffs',
  'dpLeft',
  'dpRight',
  'mdnSpikes',
  'speedPoolSpikes',
  'steerSpikes',
  'tangentMm',
  'groundMm',
  'forwardFacing',
  'near',
  'brake',
  'turnDrive',
  'tla',
  'wallLeft',
  'wallRight',
  'advance',
  'evidence',
  'peakRelative',
  'minX',
  'maxX',
  'minY',
  'maxY',
]
// Store rates and fractions over the full second, counts and distances
// as sums, and the final pose. Keep extrema to distinguish travelling
// along a wall from oscillating repeatedly over the same short distance.
const last = new Set(['xMm', 'yMm', 'zMm', 'up', 'takeoffs'])
const total = new Set([
  'dpLeft',
  'dpRight',
  'mdnSpikes',
  'speedPoolSpikes',
  'steerSpikes',
  'tangentMm',
  'groundMm',
])
const minimum = new Set(['minX', 'minY'])
const maximum = new Set(['maxX', 'maxY', 'peakRelative'])
function measure(engine, spec, cells) {
  let before = null,
    through75 = null,
    bin,
    lastX,
    lastY
  const signal = spec.perturbation
  const rows = []
  const h = digest()
  const result = trial(
    engine,
    spec,
    (w, k) => {
      const a = w.flies[0],
        b = a.brain,
        p = a.physical,
        s = p.stimulus
      const net = a.cord.core
      const spikes = (ids) => ids.reduce((x, i) => x + net.spikes[i], 0)
      if (k <= 7500) h.update(Float32Array.from(p.pose))
      if (k === 6000) before = h.copy().digest('hex')
      if (k === 7500) through75 = h.digest('hex')
      const first = k % 100 === 1
      if (first) bin = new Float64Array(columns.length)
      const dx = lastX === undefined ? 0 : a.x - lastX,
        dy = lastY === undefined ? 0 : a.y - lastY
      lastX = a.x
      lastY = a.y
      // Geometry is used only for scoring after movement. A point is classed
      // as being at the edge within 5 mm of the nearest vertical boundary.
      const ex = W - Math.abs(a.x),
        ey = H - Math.abs(a.y)
      const onGround = p.support && p.up > 0.78
      const edge = onGround && Math.min(ex, ey) < 5
      const tangent = ex < ey ? Math.abs(dy) : Math.abs(dx)
      const toward = ex < ey ? Math.sign(a.x) * Math.cos(a.yaw) : Math.sign(a.y) * Math.sin(a.yaw)
      const values = [
        a.x,
        a.y,
        p.thZ,
        p.up,
        +edge,
        +(p.rim > 0),
        +(!p.airborne && p.support && p.travel < 1),
        s.front,
        +!!(s.bristleL || s.bristleR),
        b.legs.mdn.reduce((x, y) => x + y, 0) / b.legs.mdn.length,
        b.legs.rev.reduce((x, y) => x + y, 0) / 6,
        b.rest,
        b.environment.flight.oa,
        b.environment.flight.wingSignal,
        p.flights.total,
        net.spikes[cells[0]],
        net.spikes[cells[1]],
        spikes(motion.groups.mdn),
        spikes(navigation.groups.speed),
        spikes(navigation.groups.dNa02),
        edge ? tangent : 0,
        onGround ? Math.hypot(dx, dy) : 0,
        +!!(edge && toward > Math.SQRT1_2),
        s.near,
        b.brake,
        Math.abs(b.steer),
        b.legs.tla.reduce((x, y) => x + y, 0) / b.legs.tla.length,
        s.wallL,
        s.wallR,
        b.advance,
        b.environment.flight.evidence,
        b.environment.flight.evidence - b.environment.flight.threshold,
        a.x,
        a.x,
        a.y,
        a.y,
      ]
      assert.equal(values.length, columns.length)
      for (let i = 0; i < values.length; i++) {
        const c = columns[i]
        assert.ok(Number.isFinite(values[i]), c)
        if (first || last.has(c)) bin[i] = values[i]
        else if (minimum.has(c)) bin[i] = Math.min(bin[i], values[i])
        else if (maximum.has(c)) bin[i] = Math.max(bin[i], values[i])
        else bin[i] += values[i]
      }
      if (k % 100 === 0)
        rows.push(
          Array.from(bin, (v, i) => {
            const c = columns[i]
            return +(v / (last.has(c) || total.has(c) || minimum.has(c) || maximum.has(c) ? 1 : 100)).toFixed(
              6,
            )
          }),
        )
      if (k === 6000) {
        // Modify exactly one input branch; no target, motor or pose changes.
        if (signal === 'shadow') w.loom(a.x + 2 * Math.cos(a.yaw), a.y + 2 * Math.sin(a.yaw))
        if (signal === 'front') w.cut.frontFlight = true
        if (signal === 'silence') silenceMeander(net)
      }
    },
    { subframes: false },
  )
  if (signal === 'shadow') result.stimulus.push(6000)
  return { ...result, before, through75, perSecond: rows }
}
function checkRun(r, spec) {
  for (const [k, v] of Object.entries(spec)) assert.equal(r[k], v)
  assert.equal(r.perSecond.length * 100, r.steps)
  assert.deepEqual(r.stimulus, spec.perturbation === 'shadow' ? [6000] : [])
  const col = (row, key) => row[columns.indexOf(key)]
  for (const row of r.perSecond) {
    assert.ok(row.length === columns.length && row.every(Number.isFinite))
    for (const axis of ['X', 'Y']) {
      const coord = col(row, axis.toLowerCase() + 'Mm')
      assert.ok(col(row, 'min' + axis) <= coord && coord <= col(row, 'max' + axis))
    }
    assert.ok(col(row, 'nearWall') >= col(row, 'forwardFacing'))
    assert.ok(col(row, 'groundMm') >= col(row, 'tangentMm'))
  }
  if (r.perturbation === 'silence')
    assert.ok(r.perSecond.slice(60).every((row) => col(row, 'dpLeft') === 0 && col(row, 'dpRight') === 0))
  for (const [name, counter] of [
    ['rim', 'rimTicks'],
    ['still', 'stationary'],
  ]) {
    assert.equal(
      Math.round(r.perSecond.reduce((sum, a) => sum + col(a, name) * 100, 0)),
      r.animals[0][counter],
    )
  }
  assert.equal(col(r.perSecond.at(-1), 'takeoffs'), r.animals[0].takeoffs)
  if (spec.steps === 7500) assert.equal(r.through75, r.poseDigest)
}
async function check(data) {
  assert.deepEqual(data.columns, columns)
  assert.deepEqual(
    data.stats.map((row) => row.bodyId),
    [529811, 10898],
  )
  for (const s of data.stats)
    assert.ok(s.inputs > 0 && s.outputs > 0 && s.incoming >= s.inputs && s.outgoing >= s.outputs)
  assert.equal(data.rows.length, cases.length)
  for (const [i, r] of data.rows.entries()) checkRun(r, cases[i])
  for (const seed of seeds) {
    const test = data.rows.filter((r) => r.seed === seed)
    const original = (
      await read(new URL(seed === seeds[0] ? 'validation.json' : 'replication.json', folder))
    ).find((r) => r.scene === 4 && r.seed === seed)
    assert.equal(original.poseDigest, test[0].through75)
    for (const r of test) {
      assert.equal(r.before, test[0].before)
      assert.deepEqual(r.perSecond.slice(0, 60), test[0].perSecond.slice(0, 60))
    }
    for (const r of test) {
      const a = r.animals[0]
      console.log(
        seed,
        r.perturbation,
        a.flights.filter((f) => f.start > 6000).map((f) => f.start / 100),
        a.invertedTicks,
      )
    }
  }
}
if (process.argv.includes('--check')) await check(await read(dest))
else {
  const d = process.env.TRIAL_DIR
  if (d) await mkdir(d, { recursive: true })
  const sub = process.argv.find((arg) => arg.startsWith('--seed='))
  const use = cases.filter((r) => !sub || r.seed === Number(sub.slice(7)))
  assert.ok(use.length && (!sub || d))
  const engine = await loadRuntime(true)
  const { cells, stats } = identify(engine.graph)
  const rows = []
  for (const spec of use) {
    const file = d && resolve(d, spec.seed + '-' + spec.perturbation + '.json')
    let r
    if (file && process.argv.includes('--resume')) {
      try {
        r = await read(file)
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
    }
    if (!r) {
      r = measure(engine, spec, cells)
      if (file) await writeFile(file, JSON.stringify(r, null, 2) + '\n')
    }
    checkRun(r, spec)
    rows.push(r)
    console.log(
      spec.seed,
      spec.perturbation,
      'through75',
      r.through75,
      'takeoffs',
      r.animals[0].takeoffs,
      'ending',
      r.animals[0].endMm,
    )
  }
  if (!sub) {
    const out = { stats, columns, rows }
    await check(out)
    await writeFile(dest, JSON.stringify(out, null, 2) + '\n')
  }
}
