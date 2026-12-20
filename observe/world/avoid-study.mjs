import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createPhysical, loadRuntime } from './node.mjs'
import { prepareScreen } from './screens.mjs'
const rt = await loadRuntime(false),
  rows = []
const { sin, cos, abs, hypot, min, max } = Math
const dev = process.argv.includes('--dev')
const seeds = dev ? [8402] : [68723, 63279, 73501]
const steps = dev ? 440 : 640
const labels = ['intact', 'occluded', 'deafferent', 'absent']
const forms = ['low', 'mid', 'high', 'wide', 'moving']
function assess(seed, side, form, arm) {
  const w = createPhysical(rt, 6, seed, {
    initialWater: 0.94,
    initialEnergy: 0.32,
    tdt: true,
    frontAdapt: true,
    history: true,
    env: { windX: -8, windY: -side * 2.7 },
    measuredBristles: true,
    customize(w) {
      prepareScreen(w, form, side, arm)
    },
  })
  const a = w.flies[0],
    p = a.physical,
    f = w.food[0],
    box = w.boxes[0],
    s = w.rig.solver
  const row = {
    seed,
    side,
    form,
    arm,
    steps,
    hits: 0,
    hitSeconds: 0,
    contactTime: null,
    around: 0,
    over: 0,
    through: 0,
    arrival: null,
    lips: null,
    sip: null,
    minDistance: 1e4,
    peak: 0,
    crossed: null,
    bristle: 0,
    deflection: 0,
    escaped: false,
    clear: null,
    firstTurn: null,
    maxTilt: 0,
    series: [],
  }
  let prior = 0,
    oldX = a.x,
    displaced = false,
    contactSide = 0
  try {
    for (let k = 1; k <= steps; k++) {
      w.step()
      const e = p.stimulus
      const x = a.x,
        y = a.y,
        z = p.thZ
      if (box?.motion) {
        const actual = s.d.geom_xpos[(s.fixed + 1) * 3 + 1] * 10
        assert.ok(abs(actual - (box.top + box.bottom) / 2) < 1e-6)
      }
      const distance = hypot(x - f.x, y - f.y, a.z)
      row.minDistance = min(row.minDistance, distance)
      if (distance < f.r) row.arrival ??= k
      if (p.mouth) row.lips ??= k
      if (a.intake > 0) row.sip ??= k
      const bristle = max(e.bristleL, e.bristleR)
      row.bristle = max(row.bristle, bristle)
      const touch = w.stats[0]?.touch ?? false
      row.peak = max(row.peak, z)
      row.maxTilt = max(row.maxTilt, 1 - p.up)
      if (touch) {
        row.hitSeconds += 0.01
        row.contactTime ??= k
        if (!prior) row.hits++
        contactSide = y
      }
      if (!row.contactTime && x < -5.8) {
        const d = side * y
        row.deflection = max(row.deflection, d)
        if (d > 2) row.firstTurn ??= k
      }
      if (box && x >= box.left && x <= box.right) {
        const inFront = y >= box.bottom && y <= box.top
        if (inFront && z < box.height - 0.25) row.through++
        if (!inFront) displaced = true
      }
      if (oldX < -3 && x >= -3) {
        row.crossed ??= k
        if (displaced) row.around++
        else if (box && z > box.height) row.over++
      }
      if (box && x < box.left) displaced = false
      if (
        row.contactTime &&
        !touch &&
        k > row.contactTime + 10 &&
        p.up > 0.6 &&
        (x > box.right + 1.5 || x < box.left - 3 || abs(y - contactSide) > 3)
      )
        row.escaped = true
      if (row.contactTime && !touch && x > box.right + 1.5 && p.up > 0.6) row.clear ??= k
      if (k % 5 === 0)
        row.series.push(
          [
            k,
            x,
            y,
            z,
            box?.bottom ?? 0,
            box?.top ?? 0,
            +touch,
            bristle,
            e.front,
            a.brain.steer,
            p.up,
            a.thermal.fluid.swallowed,
          ].map((v) => +v.toFixed(4)),
        )
      prior = touch
      oldX = x
    }
    row.overEvents = w.stats[0]?.over ?? 0
    row.sideEvents = w.stats[0]?.around ?? 0
    row.top = w.stats[0]?.top ?? 0
    row.intake = a.thermal.fluid.swallowed
    if (row.sip) assert.ok(row.lips && row.lips <= row.sip)
    if (arm === 'deafferent') assert.equal(row.bristle, 0)
    if (arm === 'absent') assert.equal(row.hits, 0)
    console.log(
      seed,
      side,
      form,
      arm,
      row.hits,
      +row.hitSeconds.toFixed(2),
      row.crossed,
      row.sip,
      row.around,
      row.over,
      row.through,
      +row.deflection.toFixed(2),
      +row.peak.toFixed(1),
      +row.escaped,
    )
    return row
  } finally {
    w.rig.dispose()
  }
}
for (const seed of seeds)
  for (const side of dev ? [1] : [1, -1]) {
    for (const form of forms)
      for (const arm of labels) {
        // The absent screen condition is identical for every geometry.
        if (arm === 'absent' && form !== 'low') continue
        rows.push(assess(seed, side, form, arm))
      }
    await writeFile(
      new URL('../../results/life/obstacles' + (dev ? '-pilot' : '') + '.json', import.meta.url),
      JSON.stringify({
        seeds,
        steps,
        forms,
        labels,
        columns: [
          'step',
          'x',
          'y',
          'z',
          'bottom',
          'top',
          'touch',
          'bristle',
          'front',
          'steer',
          'up',
          'liquidWater',
        ],
        rows,
      }) + '\n',
    )
  }
