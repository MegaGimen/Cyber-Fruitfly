// Node trial runner. The model module also runs in the live browser worker.
import { fileURLToPath } from 'node:url'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { mean } from '../motor/connect.mjs'
const { max } = Math
import { PressureRoute, JO, dng } from './model/strain.mjs'
export { PressureRoute, JO, dng }
export function responses() {
  const rows = []
  for (const arm of ['intact', 'directPower', 'powerRelay', 'GNG126', 'GNG544', 'wingPower', 'joPower']) {
    for (const [name, air, l, r] of [
      ['zero', 0, 0.5, 0.5],
      ['loss', 0, 0.32, 0.32],
      ['increase', 0, 0.68, 0.68],
      ['loadLeft', 0, 0.68, 0.32],
      ['loadRight', 0, 0.32, 0.68],
      ['JO-C', -0.25, 0.5, 0.5],
      ['JO-E', 0.25, 0.5, 0.5],
      ['mixed', -0.25, 0.32, 0.32],
    ]) {
      const q = new PressureRoute()
      const j = JO.map((v) => max(0, (v[1].startsWith('JO-E') ? 1 : -1) * air))
      for (let k = 0; k < 50; k++) q.run(j, l, r, { [arm]: true })
      const drive = Array.from(q.drive)
      const n = mean(drive.filter((x, i) => dng[i]))
      const b = mean(q.boost)
      if (arm === 'intact' || name === 'loss') console.log(name, arm, +n.toFixed(4), +b.toFixed(4))
      if (name === 'zero') {
        assert.equal(n, 0)
        assert.equal(b, 0)
      }
      rows.push({ name, arm, air, l, r, drive, boost: [...q.boost], n, b })
    }
  }
  return rows
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const f = new URL('../results/night/pressure.json', import.meta.url)
  const rows = responses()
  if (process.argv.includes('--check')) assert.deepEqual(rows, JSON.parse(await readFile(f)))
  else await writeFile(f, JSON.stringify(rows) + '\n')
}
