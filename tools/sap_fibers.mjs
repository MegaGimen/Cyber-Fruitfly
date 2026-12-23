import { assignment } from '../palate/rates.mjs'
import { index, type, indices } from '../sap/domain.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const table = Array.from({ length: 8 }, (_, k) =>
  assignment(k, 'base').map((q) => {
    const j = index(q.i)
    assert.ok(indices[j] === q.i && (type('LgAG2').includes(j) || type('LgLG4').includes(j)))
    const rank = Number(q.site[1])
    assert.ok(rank > 0 && rank <= 5 && q.hz > 0)
    return [j, q.side, rank, +q.hz.toFixed(4)]
  }),
)
const file = new URL('../sap/fibers.json', import.meta.url)
const s = JSON.stringify(table) + '\n'
if (process.argv.includes('--check')) assert.equal(s, readFileSync(file, 'utf8'))
else writeFileSync(file, s)
console.log(table.length, table[0].length)
