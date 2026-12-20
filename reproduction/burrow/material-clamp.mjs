import { sample } from './calibrate.mjs'
import { TravelTip } from './transfer.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const file = new URL('../../results/reproduction/burrow-transfer.json', import.meta.url)
const original = JSON.parse(
  await readFile(new URL('../../results/reproduction/burrow-clamp.json', import.meta.url)),
)
const rows = []
for (const virgin of [false, true]) {
  for (const form of ['soft', 'rim', 'hardBack', 'half', 'rigid', 'air', 'sweet']) {
    for (const arm of [
      'intact',
      ...(form === 'soft' ? ['CMU', 'oviDN', 'ATB', 'premotorBridge', 'rhythm'] : []),
    ]) {
      const base = sample(form, arm, {}, virgin)
      if (!virgin)
        assert.deepEqual(
          base,
          original.rows.find((x) => x.form === form && x.arm === arm),
        )
      const result = sample(form, arm, {}, virgin, 0.01, true, TravelTip)
      const before = Math.min(base.egg ?? Infinity, result.egg ?? Infinity)
      for (let j = 0; j < base.history.length && base.history[j][0] < before; j++) {
        assert.deepEqual(base.history[j].slice(0, 13), result.history[j].slice(0, 13))
      }
      if (
        ['air', 'rim', 'hardBack', 'rigid'].includes(form) ||
        ['oviDN', 'CMU', 'premotorBridge'].includes(arm)
      )
        assert.equal(result.egg, null)
      if (arm === 'intact')
        console.log(
          virgin ? 'virgin' : 'mated',
          form,
          base.egg,
          result.egg,
          base.firstPress,
          result.firstPress,
        )
      rows.push({ base, result })
    }
  }
}
const out = { columns: original.columns, rows }
if (process.argv.includes('--check')) assert.deepEqual(out, JSON.parse(await readFile(file)))
else await writeFile(file, JSON.stringify(out) + '\n')
