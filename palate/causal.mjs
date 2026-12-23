import { g, db, read, groups, cut, measure, byTime, first } from './voltage.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const pick = [
  'LgAG2',
  'LgLG4',
  'AN01B004',
  'AN05B106',
  'GNG159',
  'GNG134',
  'GNG108',
  'DNge173',
  'DNge174',
  'DNg103',
  'MN9',
  'MN4a',
  'MN4b',
  'GNG458',
]
const summary = (x) => ({
  all: x.total,
  after: x.post,
  tail: x.late,
  digest: x.digest,
  hash: x.hash,
  counts: Object.fromEntries(pick.map((k) => [k, x.stats[k].events - x.stats[k].post])),
})
const treatments = {
  intact: [],
  'local>DNg103': [['LgLG4', 'DNg103']],
  'DNg103>ascending': [['DNg103', 'LgAG2']],
  'DNg103>local': [['DNg103', 'LgLG4']],
  'DNg103>AN01B004': [['DNg103', 'AN01B004']],
  'DNg103>both': [
    ['DNg103', 'LgAG2'],
    ['DNg103', 'LgLG4'],
  ],
  'local>AN01B004': [['LgLG4', 'AN01B004']],
  'local>AN05B106': [['LgLG4', 'AN05B106']],
  toBracts: [
    ['AN01B004', 'DNge174'],
    ['AN01B004', 'DNge173'],
  ],
  toCandidate: [
    ['AN01B004', 'GNG159'],
    ['DNge173', 'GNG159'],
  ],
  'GNG159>MN9': [['GNG159', 'MN9']],
  'GNG134>MN9': [['GNG134', 'MN9']],
  'Roundup>MN9': [['GNG108', 'MN9']],
  restore: [],
}
const rows = []
const details = []
const check = process.argv.includes('--check'),
  early = process.argv.includes('--early')
const root = new URL('../results/unified/palate/', import.meta.url).pathname
for (let seed = 0; seed < 8; seed++) {
  const a = measure(g, seed, 'up', true),
    b = measure(g, seed, 'both', true)
  const ext = a.input.map(([t, i]) => [t, i])
  assert.deepEqual(
    ext,
    b.input.filter(([t, i]) => db.cells[i].type === 'LgAG2'),
  )
  const x = byTime(a),
    y = byTime(b)
  const trace = []
  for (const i of [...groups.MN9, ...groups.GNG108, ...groups.GNG159, ...groups.DNg103]) {
    const l = first(i, x, y),
      p = first(i, y, x)
    if (l || p) trace.push({ cell: read(i), up: l, both: p })
  }
  details.push({ seed, trace, up: summary(a), both: summary(b) })
  console.log(
    seed,
    trace
      .filter((t) => t.cell[2] === 'MN9')
      .map((t) => [t.cell[1], t.up?.at, t.up?.crossing.inputs[0].node, t.both?.at]),
    summary(a).counts.MN9,
    summary(b).counts.MN9,
  )
}
function write(k, data) {
  const p = root + k + '.json'
  if (check) assert.deepEqual(JSON.parse(readFileSync(p)), data)
  else {
    writeFileSync(p + '.tmp', JSON.stringify(data) + '\n')
    renameSync(p + '.tmp', p)
  }
}
write('threshold', details)
if (!early) {
  for (const [name, edges] of Object.entries(treatments)) {
    const { brain, signs } = cut(edges)
    const results = []
    for (let seed = 0; seed < 8; seed++) {
      const y = {
        seed,
        up: summary(measure(brain, seed, 'up', false)),
        both: summary(measure(brain, seed, 'both', false)),
      }
      if (!edges.length) {
        const { trace, ...orig } = details[seed]
        assert.deepEqual(y, orig)
      } else {
        assert.equal(y.up.hash, details[seed].up.hash)
        assert.equal(y.both.hash, details[seed].both.hash)
      }
      results.push(y)
    }
    rows.push({ name, edges, signs, results })
    console.log(name, signs.length, ...results.map((z) => z.up.counts.MN9 + '/' + z.both.counts.MN9))
  }
  write('causal', rows)
}
