import test from 'node:test'
import assert from 'node:assert/strict'
import { UNIFIED_G as g, UnifiedLocalCircuit } from '../thirst_circuit/candidate.mjs'
import { currentLoad, tasteFeedbackBase, tasteFeedbackEnd } from '../thirst_circuit/taste_feedback.mjs'
import { recipientDrive } from '../thirst_circuit/recipient_loads.mjs'
import state from '../thirst_circuit/state_relays.json' with { type: 'json' }
import counts from '../thirst_circuit/recipient_loads.json' with { type: 'json' }
import feedback from '../thirst_circuit/taste_feedback.json' with { type: 'json' }
import partners from '../thirst_circuit/oral_returns.json' with { type: 'json' }

const rows = counts.receiver.filter(([i]) => !g.dendriticLoad[i])
const added = new Set(state.edges.filter(([, j]) => j < state.base).map(([i, j]) => i * g.n + j))
const additional = (i, j) => (i >= tasteFeedbackBase && i < tasteFeedbackEnd) || added.has(i * g.n + j)
const bases = g.inSum.slice()
for (const {edges, base} of [state, feedback]) {
  for (const [pre, post, w] of edges)
    if (post < base && g.recipientLoads[post] && additional(pre, post)) bases[post] -= w
}
function close(a, b) {
  assert.ok(Math.abs(a - b) <= 5e-14 * (1 + Math.abs(b)), a + ' vs ' + b)
}

test('All new postsynaptic scales use the matching body, exclude peripheral terminals and avoid duplicate shunts', () => {
  assert.equal(counts.receiver.length, 155)
  // Both DNg70 cells have acquired their measured complete input as
  // part of the tonic DSOG1 recording set. All original bodies remain.
  const converted = counts.receiver.filter(([i]) => g.dsog[i])
  assert.deepEqual(converted.map(([, id]) => id), [10967, 11131])
  assert.ok(converted.every(([i, , count]) => g.dendriticLoad[i] === count))
  assert.equal(rows.length + converted.length, 150)
  assert.equal(g.recipientLoads.filter(Boolean).length, rows.length)
  const inhibitoryFull = converted.filter(([i]) => feedback.edges.some(([j, k]) => i === k && j >= feedback.base))
  assert.equal(g.recipientLoads.filter((r) => r?.inhibitoryBase).length + inhibitoryFull.length, 108)
  const stateFull = converted.filter(([i]) => state.edges.some(([, k]) => i === k))
  assert.equal(g.recipientLoads.filter((r) => r?.rows.length).length + stateFull.length, 97)
  assert.equal(added.size, 483)
  for (const [i, id, n] of counts.receiver) {
    assert.equal(g.nodes[i].bodyId, id)
    assert.ok(!feedback.terminals.includes(i))
    if (g.dendriticLoad[i]) {
      assert.equal(n, g.dendriticLoad[i])
      assert.equal(g.recipientLoads[i], null)
      continue
    }
    const r = g.recipientLoads[i]
    assert.equal(r.full, n)
    assert.equal(r.core, bases[i])
    const back = partners.edges.filter(([, j]) => j === i).reduce((s, [, , w]) => s + w, 0)
    const cross = partners.registeredElsewhere.flatMap(m => m.outgoing).filter(([j]) => i === j)
      .reduce((s, [, w]) => s + w, 0)
    assert.ok(n >= g.inSum[i] + back + cross)
  }
})
test('Silent registered axons exactly preserve the original input scale up to roundoff', () => {
  const c = new UnifiedLocalCircuit()
  c.v.fill(0)
  for (const [i] of rows)
    for (const q of [-7.8, 0, 2.375, 129])
      close(recipientDrive(c, c.v, i, q, currentLoad(g, i, c.v, true), true, {}), q / bases[i])
})
test('Signed mixed currents and open conductances agree with independent edge sums including shuffled lesions', () => {
  const c = new UnifiedLocalCircuit()
  const v = c.v
  const reference = g.inSum.slice()
  for (let j = 0; j < g.n; ++j) v[j] = (j * 73 % 401) / 400
  for (const cut of [{}, { noOralReturn: true }, { returnTransmitter: 2 }]) {
    for (const [i, , full] of rows) {
      for (const mode of ['csr','reverse','cut']) {
        const fast = mode === 'csr'
        const incoming = fast ? g.incoming[i] :
          [...g.incoming[i]].reverse().filter(([j]) => mode !== 'cut' || j % 3 === 1)
        const graph = fast ? g : { ...g, incoming: g.incoming.slice() }
        if (!fast) graph.incoming[i] = incoming
        let old = 1.75, extra = 0, open = 0, matrix = old
        for (const [j, w] of incoming) {
          const f = v[j] * w
          matrix += f
          if (!additional(j, i)) old += f
          else { extra += f; open += Math.abs(f) }
        }
        if (g.returnRows[i] && !cut.noOralReturn) {
          c.oralReturns.extra[i] = -3
          c.oralReturns.load[i] = 4
          extra -= 3
          open += 4
          for (const [j, w, nt] of g.returnRows[i]) {
            if (cut.returnTransmitter === nt) continue
            extra += v[j] * w
            open += v[j] * Math.abs(w)
          }
        }
        const seen = recipientDrive({g: graph, oralReturns: c.oralReturns}, v, i, matrix,
          currentLoad(graph, i, v, fast), fast, cut)
        close(seen, (old / bases[i] * full + extra) / (full + open))
      }
    }
  }
  assert.deepEqual(g.inSum, reference)
})
