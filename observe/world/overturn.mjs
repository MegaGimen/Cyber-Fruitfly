// Initial-condition experiment. qpos is set before the first tick only.
// Thereafter the feet, wings, gravity, drag and contacts do all the work.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { loadRuntime, createPhysical } from './node.mjs'

const development = [110, 120, 130, 140, 150, 160, 165, 170, 175, 180, 185, 190, 200, 210, 220, 230, 240, 250]
const probe = [
  97, 108, 124, 132, 142, 153, 159, 161, 163, 167, 172, 179, 188, 194, 199, 207, 218, 231, 255, 261,
]
const blind = [107, 126, 138, 149, 158, 168, 182, 193, 203, 217, 232, 248]
const protocol = [
  ...development.map((angle) => ({ angle, seed: 381, series: 'calibration' })),
  ...probe.map((angle) => ({ angle, seed: 592, series: 'probe' })),
  ...blind.map((angle) => ({ angle, seed: 12013, series: 'whole' })),
  ...['righting', 'noRightingWing', 'legMN'].flatMap((cut) =>
    [120, 180, 230].map((angle) => ({ angle, seed: 381, series: 'control', cut })),
  ),
]
const basic = process.argv.includes('--basic')
const path = new URL('../../results/world/' + (basic ? 'baseline/' : '') + 'overturn.json', import.meta.url)
const maxSteps = 145
async function run() {
  const engine = await loadRuntime()
  const out = []
  for (const spec of protocol) {
    const { angle, cut, seed, series } = spec
    const runtime = series === 'whole' ? engine : { ...engine, graph: null }
    const w = createPhysical(runtime, 4, seed, { cut, grip: basic ? false : 'feedback' })
    const S = w.rig.solver,
      { G, mj } = engine
    const half = (angle * Math.PI) / 360
    S.d.qpos[2] = 0.111
    S.d.qpos[3] = Math.cos(half)
    S.d.qpos[4] = Math.sin(half)
    for (const k of G.idx) S.d.qpos[k] = G.override.qpos_spring[k]
    mj.mj_forward(S.m, S.d)
    w.rig.bind()
    const a = w.flies[0],
      p = a.physical
    let upright = 0,
      first = null,
      dorsalTicks = 0,
      peak = 0,
      high = 0
    try {
      for (let j = 1; j <= maxSteps; j++) {
        w.step()
        high = Math.max(high, p.thZ)
        peak = Math.max(peak, a.recovery.tone)
        if (p.dorsal[0] || p.dorsal[1]) dorsalTicks++
        upright = p.up > 0.78 && p.support ? upright + 1 : 0
        if (upright >= 8) {
          first = j - 7
          break
        }
      }
      out.push({
        ...spec,
        first,
        dorsalTicks,
        peak: +peak.toFixed(4),
        height: +high.toFixed(4),
        endCos: +p.up.toFixed(5),
        wingContacts: p.wingHits,
      })
      console.log(series, angle, cut || 'intact', first ?? 'no recovery')
    } finally {
      w.rig.dispose()
    }
  }
  await writeFile(path, JSON.stringify(out, null, 2) + '\n')
}
if (!process.argv.includes('--check')) await run()
const records = JSON.parse(await readFile(path))
assert.equal(records.length, protocol.length)
for (let i = 0; i < protocol.length; i++) {
  const expected = protocol[i],
    result = records[i]
  for (const k in expected) assert.equal(expected[k], result[k])
  assert.ok(result.first === null || (result.first > 0 && result.endCos > 0.78))
  if (result.cut === 'righting') assert.equal(result.peak, 0)
}
for (const label of ['calibration', 'probe', 'whole', 'righting', 'noRightingWing', 'legMN']) {
  const subset = records.filter((t) => t.series === label || t.cut === label)
  console.log('Upright for ≥80 ms', label, subset.filter((t) => t.first).length, '/', subset.length)
}
