// Direct feedback and peripheral recurrency controls for every contact-positive
// and contact-negative trajectory, plus a short input-only sufficiency assay.
import { collect, replay, samples } from './tarsal_replica.mjs'
import { groups } from './rivals.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dest = new URL('../results/unified/identity/feedback.json', import.meta.url)
const check = process.argv.includes('--check')
const checkpoint = !check && process.env.CYBER_FEEDBACK_PROGRESS
const rows = checkpoint && process.argv.includes('--resume') ? JSON.parse(await readFile(checkpoint)) : []
assert.ok(rows.length % 2 === 0)
for (const [i, q] of rows.entries()) {
  const [name, seed] = samples[i >> 1]
  assert.ok(q.seed === seed && q.name === name && q.index === i % 2)
}
function compact(row) {
  const { trace, ...rest } = row
  return { ...rest, minPPN1: Math.min(...trace.map((v) => v[7])), maxAN: Math.max(...trace.map((v) => v[4])) }
}
const inputs = new Set(groups.LgAG1)
for (const [name, seed, d, theta] of samples) {
  if ((check && seed !== 487717) || rows.some((q) => q.seed === seed)) continue
  const data = collect([seed, d, theta], name)
  for (const [index, r] of data.entries()) {
    const reduced = {
      frames: r.frames.map(([ids, vs]) => {
        const cells = [],
          values = []
        for (let k = 0; k < ids.length; k++)
          if (inputs.has(ids[k])) {
            cells.push(ids[k])
            values.push(vs[k])
          }
        return [cells, values]
      }),
    }
    const feedback = compact(replay('feedback', r)),
      recurrent = compact(replay('recurrent', r)),
      alone = compact(replay('intact', reduced))
    const intact = compact(replay('intact', r))
    for (const [k, v] of Object.entries(intact.counts)) assert.equal(r.sum[k], v)
    rows.push({ seed, name, index, feedback, recurrent, alone, intact })
    console.log(
      seed,
      index,
      [intact, feedback, recurrent, alone]
        .map((t) => [t.counts.LgAG1, t.counts.AN05B023a].join('/'))
        .join(' '),
    )
  }
  if (checkpoint) {
    await writeFile(checkpoint + '.next', JSON.stringify(rows))
    await rename(checkpoint + '.next', checkpoint)
  }
}
if (check) {
  const archived = JSON.parse(await readFile(dest))
  assert.equal(archived.length, samples.length * 2)
  assert.deepEqual(
    rows,
    archived.filter((r) => r.seed === 487717),
  )
} else await writeFile(dest, JSON.stringify(rows, null, 2) + '\n')
