import { Pharynx, compile } from './path.mjs'
import male from './male.json' with { type: 'json' }
import female from './female.json' with { type: 'json' }
import { writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const output = new URL('../results/unified/visceral/pulse.json', import.meta.url)
const table = []
const round = (v) => +v.toFixed(10) + 0
const cuts = ['intact', 'PhG3', 'PhG4', 'phGwater', 'phRelay', 'phIN1', 'phCEM', 'restore']
// A slow reference implementation works directly from the original
// contact arrays. Avoid checking a compiled matrix against itself.
function check(graph, amount, cut, glu, values) {
  const { source, cells, groups } = graph
  const { IN1, CEM } = groups
  const response = (i) => (cut.phGwater || (groups.PhG3.includes(i) ? cut.PhG3 : cut.PhG4) ? 0 : amount)
  for (const [ix, target] of [...IN1, ...CEM].entries()) {
    let a = 0
    for (const [i, j, w] of graph.direct) if (j === target) a += response(i) * w
    for (const [i, j, w] of [...graph.toIN1, ...graph.toCEM]) {
      if (j !== target || cut.phRelay) continue
      let up = 0
      for (const [x, y, n] of graph.input) if (y === i) up += response(x) * n
      const sign = { glutamate: glu, gaba: -1, acetylcholine: 1 }[cells[i][2]] ?? 0
      a += w * sign * Math.tanh(up / cells[i][3])
    }
    const v = (IN1.includes(target) ? cut.phIN1 : cut.phCEM) ? 0 : a / cells[target][3]
    assert.ok(Math.abs(v - values[ix]) < 1e-12)
  }
}
for (const [specimen, d] of Object.entries({ female, male })) {
  for (const glutamate of [-1, 0, 1]) {
    const probe = new Pharynx(glutamate, compile(d))
    for (const amount of [0, 0.1, 0.25, 0.5, 1]) {
      let base
      for (const label of cuts) {
        const cut = { [label]: true }
        const response = Array.from(probe.signal(amount, cut))
        check(d, amount, cut, glutamate, response)
        if (label === 'intact') base = response
        if (label === 'restore') assert.deepEqual(response, base)
        if (label === 'phGwater') assert.ok(response.every((v) => v === 0))
        const left = response.slice(0, 4),
          right = response.slice(4)
        table.push({ specimen, glutamate, amount, label, IN1: left.map(round), CEM: right.map(round) })
        if (label === 'intact' && amount === 1)
          console.log(specimen, glutamate, left.map(round), right.map(round))
      }
    }
  }
}
assert.equal(table.length, 240)
if (process.argv.includes('--check')) assert.deepEqual(table, JSON.parse(readFileSync(output)))
else writeFileSync(output, JSON.stringify(table) + '\n')
