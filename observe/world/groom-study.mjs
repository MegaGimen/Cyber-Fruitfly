// No programmed sweep. Wing/haltere sensory stimulation is external.
import { loadRuntime, createPhysical } from './node.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const engine = await loadRuntime(false),
  rows = []
const presets = {
  head: [0.95, 0, 0],
  left: [0, 0.95, 0],
  right: [0, 0, 0.95],
  mixed: [0.95, 0.95, 0.95],
  clean: [0, 0, 0],
}
function trial(seed, preset, cut = 'intact', interrupt = false) {
  const [head, ...back] = presets[preset]
  const w = createPhysical(engine, 4, seed, { cut, tdt: true, frontAdapt: true, regional: { head, back } })
  const a = w.flies[0],
    n = a.notum
  const result = {
    seed,
    preset,
    cut,
    interrupt,
    initial: [a.dust, ...n.load],
    minGap: [2, 2],
    headWipes: 0,
    backWipes: [0, 0],
    first: [null, null, null],
    intervals: [],
    trace: [],
  }
  const stages = Array.from({ length: 3 }, () => ({ n: 0, drive: 0, friction: 0, input: 0 }))
  try {
    for (let k = 1; k <= 300; k++) {
      const step = k <= 100 ? 0 : k <= 180 ? 1 : 2
      const before = [a.dust, ...n.load]
      w.wingDeflection = +(interrupt && step === 1)
      w.step()
      const s = a.physical.stimulus
      const ph = a.physical
      const g = stages[step]
      g.n++
      g.input += Math.max(...n.inh)
      g.drive += Math.max(...n.level)
      g.friction += Math.max(...n.friction)
      if (ph.cleaning > 0) {
        result.headWipes++
        result.first[0] ??= k
        assert.ok(Math.max(...ph.brush) > 0)
      } else assert.ok(a.dust >= before[0] - 1e-9)
      for (let i = 0; i < 2; i++) {
        result.minGap[i] = Math.min(result.minGap[i], n.dist[i])
        if (n.friction[i] > 0) {
          result.backWipes[i]++
          result.first[i + 1] ??= k
          assert.ok(n.dist[i] < 0.275)
        } else assert.equal(n.load[i], before[i + 1])
      }
      if (k % 10 === 0)
        result.trace.push(
          [k, a.dust, ...n.load, s.odorAccess, ...n.mgt, ...n.level, ...n.friction, a.z].map(
            (x) => +x.toFixed(6),
          ),
        )
    }
    result.end = [a.dust, ...n.load]
    result.intervals = stages.map((x) => [x.input / x.n, x.drive / x.n, x.friction / x.n])
    console.log(
      seed,
      preset,
      cut,
      interrupt,
      result.end.map((x) => +x.toFixed(3)),
      result.first,
      result.intervals.map((x) => +x[1].toFixed(2)),
    )
    rows.push(result)
  } finally {
    w.rig.dispose()
  }
}
for (const seed of [61317, 81951, 17743]) {
  for (const preset of Object.keys(presets)) trial(seed, preset)
  trial(seed, 'left', 'MGT')
  trial(seed, 'right', 'DMGT')
  trial(seed, 'mixed', 'noWipe')
  trial(seed, 'right', 'shortBristle')
  trial(seed, 'left', 'intact', true)
  trial(seed, 'left', 'UMGT', true)
  await writeFile(
    new URL('../../results/life/grooming.json', import.meta.url),
    JSON.stringify(
      {
        steps: 300,
        dt: 0.01,
        columns: [
          'step',
          'head',
          'left',
          'right',
          'odorAccess',
          'mgtRL',
          'mgtLR',
          'reachL',
          'reachR',
          'wipeL',
          'wipeR',
          'z',
        ],
        intervals: ['inhibitory', 'reach', 'wipe'],
        rows,
      },
      null,
      2,
    ) + '\n',
  )
}
