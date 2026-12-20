// Sensory transfer tests in the live articulated model. External displacement
// and occlusion only. No position is passed through to a motor pathway.
import assert from 'node:assert/strict'
import { loadRuntime, createPhysical } from './node.mjs'
import { Volatiles } from './volatiles.mjs'
import { ambient, weather } from './weather.mjs'
import { writeFile } from 'node:fs/promises'
const runtime = await loadRuntime(false)
const rows = []
for (const seed of [49229, 77333, 73693, 69619, 80231, 15607]) {
  for (const side of [-1, 1]) {
    for (const cut of ['intact', 'thermo']) {
      const w = createPhysical(runtime, 16, seed, {
        cut,
        tdt: true,
        frontAdapt: true,
        env: { temperature: 26, gradient: side * 14 },
      })
      try {
        const a = w.flies[0],
          r = { seed, side, cut, series: [] }
        for (let k = 1; k <= 100; k++) {
          w.step()
          const s = a.physical.stimulus
          if (k % 5 === 0)
            r.series.push(
              [k, a.x, a.y, a.z, ...s.temperature, a.brain.environment.turn, a.brain.steer].map(
                (v) => +v.toFixed(6),
              ),
            )
        }
        r.early = r.series[7][2]
        r.end = a.y
        rows.push(r)
        console.log('gradient', seed, side, cut, r.early, r.end)
      } finally {
        w.rig.dispose()
      }
    }
  }
}
const probes = []
for (const side of [-1, 1]) {
  const w = createPhysical(runtime, 4, 377, { tdt: true, frontAdapt: true, env: { windY: side * 65 } })
  try {
    const a = w.flies[0]
    w.loom(-8, 0)
    const r = { side, series: [] }
    for (let k = 1; k <= 60; k++) {
      if (k === 21) w.rig.change(ambient({ windY: -side * 65 }))
      if (k === 41) w.rig.change(ambient())
      w.step()
      const s = a.physical.stimulus
      r.series.push([k, s.driftL ?? 0, s.driftR ?? 0, ...a.windSense.deflection, s.expansion, a.brain.alarm])
    }
    probes.push(r)
  } finally {
    w.rig.dispose()
  }
}
const f = { amount: 1, x: -20, y: 3, r: 5.8 }
const air = weather(ambient(), 0)
const field = new Volatiles([f], [], air)
const sample = () => [-20, 20].map((x) => field.sample(f, [x, 3, 1]))
const initial = sample()
f.x = 20
field.advance(air)
const moved = sample()
for (let k = 0; k < 150; k++) field.advance(air)
const delayed = sample()
f.emit = false
for (let k = 0; k < 300; k++) field.advance(air)
const removed = sample()
assert.ok(
  initial[0] > initial[1] && moved[0] > moved[1] && delayed[1] > delayed[0] && removed[1] < delayed[1],
)
f.emit = true
const left = [13, 3, 1],
  wall = { left: 15, right: 17, top: 32, bottom: -32, height: 40 }
const free = new Volatiles([f], [], air),
  screened = new Volatiles([f], [wall], air)
const freeC = free.sample(f, left),
  screenedC = screened.sample(f, left)
assert.ok(freeC > screenedC)
const vision = []
for (const cut of ['intact', 'blind']) {
  const w = createPhysical(runtime, 0, 317, { cut, tdt: true, frontAdapt: true })
  try {
    const a = w.flies[0],
      out = []
    for (const y of [8, -8, 0]) {
      w.lure = y ? { x: -2, y, z: 1.6 } : null
      w.step()
      const s = a.physical.stimulus
      out.push({ y, retina: s.pixels, signal: a.brain.retina })
    }
    vision.push({ cut, out })
  } finally {
    w.rig.dispose()
  }
}
console.log('plume', initial, moved, delayed, removed, freeC, screenedC)
console.log(
  'retina',
  vision.map((r) => r.out.map((o) => [o.retina.length, o.signal])),
)
await writeFile(
  new URL('../../results/life/sensory.json', import.meta.url),
  JSON.stringify(
    {
      development: [49229, 77333, 73693],
      holdout: [69619, 80231, 15607],
      dt: 0.01,
      rows,
      probes,
      initial,
      moved,
      delayed,
      removed,
      freeC,
      screenedC,
      vision,
    },
    null,
    2,
  ) + '\n',
)
