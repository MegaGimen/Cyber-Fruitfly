// Search, contact, extraction and consumption have independent timestamps.
import { DropRoom, configuration, gap } from './room.mjs'
import { shape } from './cap.mjs'
import { Surfaces } from './clearance.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import { contacts } from '../labella/wet.mjs'
import { build, placeMouth } from '../labella/placement.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
export function assay(
  params,
  { pilot = false, steps = 450, setup = null, observer = null, settings = {} } = {},
) {
  const { seed, distance, kind, volume, offset, yaw, cut } = params
  const cfg = configuration(
    kind,
    volume,
    distance,
    seed,
    cut === 'pinned' ? 'pinned' : 'similar',
    offset,
    yaw,
  )
  if (params.sucroseMM !== undefined) {
    assert.ok(kind === 'sugar' && params.sucroseMM > 0 && params.sucroseMM <= 1000)
    cfg.food[0].molarity = params.sucroseMM / 1000
  }
  if (cut === 'flat') delete cfg.food[0].profile
  const w = new DropRoom(cfg, {
    map: seed % 8,
    phase: seed / 2 ** 32,
    cuts: cut === 'foot' ? [['LgAG2'], ['LgLG4']] : cut === 'mouth' ? [['LB3b'], ['LB3c']] : [],
    ...settings,
  })
  if (setup) setup(w)
  const [a] = w.flies,
    [f] = w.food
  if (cut === 'MN9') w.cut.MN9 = w.dark.MN9 = true
  if (cut === 'mouth') w.cut.ppk28 = w.dark.ppk28 = true
  const ledger = new IntakeLedger(w)
  const first = {},
    n = {},
    peak = {}
  const tissue = new Surfaces()
  const surfaces = { closest: {}, first: {}, frames: {}, drawDuring: 0, swallowDuring: 0, preBody: 0 }
  const start = skinPose(a)
  const oral = build()
  const before = contacts(placeMouth(start, oral), w.food)
  const h0 = f.drop ? shape(f).h : 0.25
  let closest = 1e6,
    closeAt = null,
    bad = 0,
    length = 0,
    initialDistance = null
  const space = () => Math.hypot(a.x - f.x, a.y - f.y, a.z)
  const origin = space()
  let near = origin
  const series = []
  const hash = createHash('sha256')
  for (let step = 0; step < (pilot ? 130 : steps); step++) {
    const old = a.stats.foodNL + a.stats.waterNL
    const x = a.x,
      y = a.y,
      z = a.z
    const initial = f.amount
    w.step()
    ledger.tick(w)
    if (observer) observer(w)
    assert.ok(a.alive && w.maxError < 1e-5)
    const q = a.jaw.last,
      dt = a.stats.foodNL + a.stats.waterNL - old,
      p = a.palate
    assert.ok(!a.brain.water.afferent.some(Boolean) || a.stimulus.waterLips.some(Boolean))
    const moved = Math.hypot(a.x - x, a.y - y, a.z - z)
    const total = (k) => {
      if (k) first[k] ??= w.ms
    }
    const record = (k, v) => {
      n[k] = (n[k] ?? 0) + v
      if (v > 0) total(k)
    }
    record('foot', +(p.legs.some(Boolean) || a.stimulus.waterFoot > 0))
    record('contact', +(q?.index >= 0))
    record('draw', +(initial > f.amount))
    record('swallow', +(dt > 0))
    record('transfer', +(dt > 0 && initial === f.amount))
    record('open', +(a.brain.mouth.open > 0))
    record('pulse', p.primary.total)
    for (const [k, v] of Object.entries(p.primary.counts)) record(k, v)
    record('pump', +(a.brain.mouth.pump > 0))
    if (q?.index >= 0 && initialDistance === null)
      initialDistance = Math.hypot(x - start.x, y - start.y, z - start.z)
    if (f.drop && q && initial > 0) {
      let overlap = false
      const previous = { ...f, amount: initial }
      const endPose = skinPose(a)
      for (const pose of [q.pose, q.valve?.pose ?? endPose]) {
        const gap = tissue.observe(pose, previous, step === 0 && pilot)
        for (const [g, v] of Object.entries(gap)) {
          surfaces.closest[g] = Math.min(surfaces.closest[g] ?? Infinity, v)
          if (v < 0) surfaces.first[g] ??= w.ms
          if (v < 0 && !g.endsWith('_black')) overlap = true
        }
      }
      if (overlap) {
        surfaces.first.any ??= w.ms
        surfaces.frames.any = (surfaces.frames.any ?? 0) + 1
        surfaces.drawDuring += (initial - f.amount) * 150
        surfaces.swallowDuring += dt
      }
      if (!surfaces.first.any) surfaces.preBody += dt
    }
    if (f.drop && a.pads.body && a.pads.last.depth[0] != null) {
      const item = { ...f, amount: initial }
      let low = 1e6
      for (const s of a.pads.body.surfaces)
        if (s.name === 'head_collision' || s.name.startsWith('thorax_collision'))
          low = Math.min(low, gap(s, item))
      if (low < closest) {
        closest = low
        closeAt = w.ms
      }
      if (low < 0) {
        bad++
        first.capsule ??= w.ms
      }
    }
    for (const k of ['pump', 'hinge', 'open']) peak[k] = Math.max(peak[k] ?? 0, a.brain.mouth[k])
    near = Math.min(near, space())
    length += moved
    const row = [
      w.ms,
      a.x,
      a.y,
      a.z,
      a.e,
      a.thermal.water,
      a.proboscis,
      a.brain.mouth.pump,
      a.brain.mouth.open,
      a.stats.foodNL,
      a.stats.waterNL,
      f.amount,
    ]
    hash.update(JSON.stringify(row))
    if (w.ms % 500 === 0 || [first.contact, first.draw, first.swallow].includes(w.ms)) series.push(row)
  }
  assert.equal(before.includes(0), first.contact === 10)
  if (first.draw) assert.ok(first.contact <= first.draw)
  if (first.swallow) assert.ok(first.draw <= first.swallow)
  if (kind === 'sugar') assert.equal(a.stats.waterNL, 0)
  if (kind === 'water') assert.equal(a.stats.foodNL, 0)
  if (cut === 'mouth' || cut === 'MN9') assert.equal(a.stats.waterNL + a.stats.foodNL, 0)
  const record = {
    params,
    ms: w.ms,
    first,
    n,
    peak,
    h0,
    origin,
    near,
    length,
    initialDistance,
    before,
    surfaces,
    closest: closeAt != null ? closest : null,
    closeAt,
    bad,
    intake: a.stats.foodNL + a.stats.waterNL,
    account: ledger.finish(),
    digest: hash.digest('hex'),
    series,
  }
  return record
}
