// Mirrored approaches in a fixed physical chamber. All aroma changes in
// this file are external source changes. Approach and swallowing are separate.
import { loadRuntime, createPhysical } from './node.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const engine = await loadRuntime(false)
const rows = []
const track = process.argv.includes('--trace'),
  quick = process.argv.includes('--dev')
const development = track ? [41217, 18761, 77329] : [41217, 18761, 77329]
const holdout = track ? [80857, 33739, 98227] : [86537, 63793, 73499]
const groups = ['intact', 'odorless', 'smell', 'JO', 'pulse', 'loss', 'shift', 'detour']
if (track) groups.push('noTrace', 'gapMove', 'plain')
const run = async (seed, side, kind) => {
  const wind = -side * 5
  const scene = kind === 'detour' ? 6 : 1
  const w = createPhysical(engine, scene, seed, {
    tdt: true,
    history: track,
    frontAdapt: true,
    initialEnergy: 0.32,
    initialWater: 0.94,
    env: { windY: wind, windX: -7 },
    cut:
      kind === 'noTrace'
        ? 'odorHistory'
        : kind === 'plain'
          ? 'noContrast'
          : kind === 'smell'
            ? 'smell'
            : kind === 'JO'
              ? 'JOwind'
              : 'intact',
    customize(w) {
      Object.assign(w.food[0], { x: kind === 'detour' ? 5 : -2, y: side * 6, emit: kind !== 'odorless' })
      if (kind === 'detour')
        w.boxes.splice(0, w.boxes.length, { left: -5, right: -4, bottom: -2, top: 2, height: 39.9 })
    },
  })
  const a = w.flies[0],
    f = w.food[0]
  const air = w.rig.volatiles
  const detect = air.sample.bind(air)
  let clean = false
  // A clean-air stream at the antennae interrupts access without
  // annihilating residual vapor in the rest of the chamber.
  if (['loss', 'noTrace', 'gapMove', 'plain'].includes(kind))
    air.sample = (...args) => (clean ? 0 : detect(...args))
  const r = {
    kind,
    seed,
    side,
    wind,
    steps: ['detour', 'gapMove', 'plain'].includes(kind) ? 500 : 280,
    firstApproach: null,
    firstLip: null,
    firstSip: null,
    closest: Infinity,
    peak: 0,
    collisions: 0,
    series: [],
  }
  try {
    for (let k = 1; k <= r.steps; k++) {
      clean = k >= 31 && k < 111
      if (['gapMove', 'plain'].includes(kind) && k === 31) {
        f.x = 6
        f.y = -f.y
      }
      if (kind === 'pulse') {
        if (k === 31) f.emit = false
        if (k === 111) f.emit = true
      }
      if (kind === 'shift' && k === 31) {
        f.y = -f.y
        w.rig.change({ ...w.rig.env, windY: -wind })
      }
      w.step()
      const s = a.physical.stimulus
      const dist = Math.hypot(a.x - f.x, a.y - f.y, a.z)
      r.closest = Math.min(r.closest, dist)
      r.peak = Math.max(r.peak, a.brain.pn)
      if (kind === 'detour' && a.x >= -5 && a.x <= -4) {
        const lateral = Math.abs(a.y) - 2
        r.clearance = Math.min(r.clearance ?? Infinity, lateral)
        assert.ok(lateral > 0)
      }
      if (dist < f.r) r.firstApproach ??= k
      if (a.physical.mouth) r.firstLip ??= k
      if (a.intake > 0) r.firstSip ??= k
      if (k % 5 === 0)
        r.series.push(
          [
            k,
            a.x,
            a.y,
            a.z,
            s.left,
            s.right,
            s.driftL,
            s.driftR,
            a.brain.pn,
            a.brain.steer,
            a.thermal.fluid.swallowed,
            a.brain.environment.flight.history?.on ?? 0,
            a.brain.environment.flight.evidence,
          ].map((x) => +x.toFixed(6)),
        )
    }
    r.intake = a.thermal.fluid.swallowed
    r.collisions = w.stats?.[0]?.collisions || 0
    if (kind === 'detour') r.around = w.stats[0].around
    if (['loss', 'noTrace', 'gapMove', 'plain'].includes(kind)) {
      const gap = r.series.filter((x) => x[0] > 30 && x[0] <= 110)
      assert.ok(gap.every((x) => x[4] === 0 && x[5] === 0))
      r.recovered = r.series.find((x) => x[0] > 110 && x[4] + x[5] > 0)?.[0] ?? null
    }
    if (r.firstSip) assert.ok(r.firstLip <= r.firstSip && r.firstLip !== null)
    if (kind === 'odorless' || kind === 'smell') assert.equal(r.peak, 0)
    console.log(
      kind,
      seed,
      side,
      r.firstApproach,
      r.firstLip,
      r.firstSip,
      r.closest.toFixed(2),
      r.intake.toFixed(1),
      r.collisions,
    )
    rows.push(r)
  } finally {
    w.rig.dispose()
  }
}
for (const seed of quick ? [41217] : [...development, ...holdout]) {
  for (const side of [1, -1])
    for (const kind of quick ? ['gapMove', 'loss', 'intact'] : groups) await run(seed, side, kind)
  await writeFile(
    new URL(
      '../../results/life/wind' + (quick ? '-pilot' : track ? '-trace' : '') + '.json',
      import.meta.url,
    ),
    JSON.stringify(
      {
        development,
        track,
        holdout,
        dt: 0.01,
        columns: [
          'step',
          'x',
          'y',
          'z',
          'left',
          'right',
          'windL',
          'windR',
          'PN',
          'steer',
          'intakeNL',
          'on',
          'evidence',
        ],
        rows,
      },
      null,
      2,
    ) + '\n',
  )
}
