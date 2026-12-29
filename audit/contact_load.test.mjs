import test from 'node:test'
import assert from 'node:assert/strict'
import { UNIFIED_G as graph, UnifiedLocalCircuit } from '../thirst_circuit/candidate.mjs'
import { currentLoad, tasteFeedbackBase, tasteFeedbackEnd } from '../thirst_circuit/taste_feedback.mjs'
import state from '../thirst_circuit/state_relays.json' with { type: 'json' }
import { contactDrive } from '../thirst_circuit/contact_load.mjs'
import db from '../thirst_circuit/mouth_touch.json' with { type: 'json' }
import returns from '../thirst_circuit/oral_returns.json' with { type: 'json' }
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-11, x + ' vs ' + y)
const extra = new Set(state.edges.filter(([, j]) => j < state.base).map(([k, j]) => graph.n * k + j))
test('Every measured input into a common target is counted at a single scale including returns and isolated controls', () => {
  const c = new UnifiedLocalCircuit(),
    g = c.g
  for (const [i, body, load] of db.loads) {
    assert.equal(g.nodes[i].bodyId, body)
    const direct = g.inSum[i]
    const add = g.touchSynapses.reduce(
      (n, t) => n + t.w.reduce((s, x, k) => s + (i === t.to[k] ? x : 0), 0),
      0,
    )
    const m = (g.motifRows[i] ?? []).reduce((s, [k, w]) => s + w / g.nodes[k].sign, 0)
    const inner = (g.returnRows[i] ?? []).reduce((s, [k, w]) => s + w / g.nodes[k].sign, 0)
    const outer = returns.registeredElsewhere
      .flatMap((z) => z.outgoing)
      .reduce((s, [j, w]) => s + (j === i ? w : 0), 0)
    close(direct + add + m + inner + outer, g.touchLocal[i])
    assert.ok(g.touchLocal[i] <= load)
    assert.ok(!g.extensionRows[i])
  }
})
test('Independent charge and conductance sums match at 92 recipients in dense and disconnected preparations', () => {
  const c = new UnifiedLocalCircuit()
  for (const reduced of [false, true]) {
    const g = (c.g = reduced
      ? { ...graph, incoming: graph.incoming.map((row) => row.filter((_, j) => j % 3 !== 2).reverse()) }
      : graph)
    for (let j = 0; j < g.n; j++) c.v[j] = ((29 * j) % 71) / 71
    for (const [i, , total] of db.loads) {
      const v = c.v,
        touch = (c.mouthContact[i] = 1 + (i % 27))
      const r = g.recipientLoads[i]
      let raw = 0,
        open = touch
      for (const [k, w] of g.incoming[i]) {
        raw += w * v[k]
        if (r && ((k >= tasteFeedbackBase && k < tasteFeedbackEnd) || extra.has(g.n * k + i)))
          open += Math.abs(w * v[k])
      }
      const den = currentLoad(g, i, v, !reduced)
      for (const cut of [
        {},
        { noMotifOutput: true },
        { noOralReturn: true },
        { fullConductance: true },
        { localConductance: true },
      ]) {
        let net = raw + touch,
          add = open
        if (!cut.noMotifOutput)
          for (const [k, w] of g.motifRows[i] ?? []) {
            net += v[k] * w
            add += Math.abs(v[k] * w)
          }
        if (g.returnRows[i]) {
          c.oralReturns.extra[i] = -2
          c.oralReturns.load[i] = 4
          if (!cut.noOralReturn) {
            net -= 2
            add += 4
            for (const [k, w] of g.returnRows[i]) {
              net += v[k] * w
              add += Math.abs(v[k] * w)
            }
          }
        }
        const fixed = cut.fullConductance
          ? total
          : cut.localConductance
            ? g.touchLocal[i]
            : g.dendriticLoad[i]
        const estimated = fixed || (r?.core ?? g.inSum[i]) + add
        close(contactDrive(c, v, i, raw, den, !reduced, cut), net / estimated)
      }
    }
  }
})
