import { loadRuntime, createPhysical } from './node.mjs'
import { BodyLog } from './log.mjs'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
let rt = await loadRuntime(true),
  rows = []
for (let [id, cut] of [
  [20, 'intact'],
  [20, 'ppk28'],
  [21, 'intact'],
]) {
  const w = createPhysical(rt, id, 495, { cut, tdt: true, trace: true }),
    a = w.flies[0],
    log = new BodyLog(w, 2, 1)
  try {
    let lip = 0,
      foot = 0
    for (let k = 0; k < 80; k++) {
      log.advance()
      let s = a.physical.stimulus
      lip += +s.waterLips.some(Boolean)
      foot += +(s.waterFoot > 0)
    }
    const row = {
      id,
      cut,
      seed: 495,
      steps: 80,
      dt: 0.01,
      tdt: true,
      whole: true,
      lip,
      foot,
      ...a.thermal.fluid,
      sips: a.digest.sips,
      endEnergy: a.e,
    }
    console.log(row)
    rows.push(row)
  } finally {
    w.rig.dispose()
  }
}
await writeFile(
  new URL('../../results/world/water-whole-smoke.json', import.meta.url),
  JSON.stringify(rows, null, 2) + '\n',
)
assert.ok(rows[0].pure > 0 && rows[1].pure === 0 && rows[2].pure === 0)
