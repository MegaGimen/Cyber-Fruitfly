import test from 'node:test'
import assert from 'node:assert/strict'
import data from '../thirst_circuit/wing_inhibition.json' with { type: 'json' }
import full from '../thirst_circuit/wing_afferents.json' with { type: 'json' }
import { wingTerminals, senseWings } from '../thirst_circuit/wing_afferents.mjs'
import { gateWing, makeWingInhibition, wingTransfer } from '../thirst_circuit/wing_inhibition.mjs'
import wing from '../thirst_circuit/wing_power.json' with { type: 'json' }
import base from '../motor/projections.json' with { type: 'json' }
import feed from '../thirst_circuit/landing_inputs.json' with { type: 'json' }
import { pools } from '../motor/connect.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { diskLab } from '../radial/disk.mjs'
const close = (a, b, t = 1e-10) => assert.ok(Math.abs(a - b) < t, a + ' vs ' + b)
const sum = (vs) => vs.reduce((s, x) => s + x, 0)
const vec = (n) => new Float64Array(n)
const setup = () => {
  const z = makeWingInhibition(),
    t = wingTerminals()
  const q = {
    wingTerminals: t,
    wingInhibition: z,
    relay: vec(wing.groups.relay.length),
    feedback: { cells: vec(feed.groups.local.length) },
    takeoff: { interneuron: { in13: vec(8) } },
  }
  const a = { thirstCandidate: { wingPower: q } },
    f = { contact: vec(12), wingCS: Float64Array.of(0.86, 0.62) },
    l = { sense: vec(18) }
  const tick = (cut = {}, ids = null) => {
    senseWings(t, f, cut, ids)
    gateWing(a, f, l, cut, ids)
  }
  return { q, f, l, z, t, tick }
}
test('All eight active sensors share a single projection across prior and newly restored receptor banks', () => {
  const { terminals, inputs, gaba, inter } = data
  assert.equal(sum(terminals.map((t) => t[3])), 11960)
  assert.equal(sum(inter.map((t) => t[2])), 7325)
  const seen = new Set()
  for (const [rows, goals] of [
    [inputs, inter],
    [gaba, terminals],
  ]) {
    for (const [name, k, j, n, i, body, nt] of rows) {
      assert.ok(n > 0 && body > 0 && name && k >= 0 && Number.isInteger(j))
      const key = i + '/' + goals[j][0]
      assert.ok(!seen.has(key))
      seen.add(key)
      if (goals === terminals) assert.ok(nt < 0)
    }
  }
  assert.equal(sum(gaba.map((r) => r[3])), 3115)
  assert.equal(sum(gaba.filter((r) => r[0] === 'inter').map((r) => r[3])), 411)
  assert.equal(sum(inputs.filter((r) => r[0] === 'legCS').map((r) => r[3])), 245)
  for (const [i, id, j] of terminals) assert.deepEqual(full.cells[j].slice(0, 3), [i, id, 'SNpp30'])
})
test('A limb input must reach IN17 before it can change a wing terminal. No inhibitory arrival supplies activity on its own.', () => {
  const { f, l, z, tick } = setup()
  l.sense.fill(0.8)
  f.contact.fill(0.4)
  tick({ noWingToIN17: true })
  assert.ok(z.v.every((x) => x > 0))
  assert.deepEqual(z.outgoing, z.incoming)
  const prior = Array.from(z.v)
  tick({ noWingToIN17: true })
  for (const [j, r] of data.terminals.entries()) {
    const charge = sum(
      data.gaba.filter((t) => t[0] === 'inter' && t[2] === j).map((x) => -x[6] * x[3] * prior[x[1]]),
    )
    close(z.viaInter[j], charge)
    close(z.outgoing[j], z.incoming[j] / (1 + charge / r[3]))
  }
  assert.ok(sum(z.outgoing) < sum(z.incoming))
  for (const [cut, ids] of [
    [{ IN17B006: true }, null],
    [{ noIN17Axon: true }, null],
    [{}, new Set([800593, 800826])],
  ]) {
    tick(cut, ids)
    close(sum(z.viaInter), 0)
    assert.deepEqual(z.outgoing, z.incoming)
  }
  for (let k = 0; k < 20; k++) tick()
  f.wingCS.fill(0)
  tick()
  assert.ok(sum(z.viaInter) > 0)
  close(sum(z.outgoing), 0)
})
test('All central return branches, postsynaptic current and steering projections agree with independent sums', () => {
  const { q, l, z, t, f, tick } = setup()
  q.relay.fill(0.36)
  q.feedback.cells.fill(0.7)
  q.takeoff.interneuron.in13.fill(0.3)
  l.sense.fill(0.4)
  f.contact.fill(0.26)
  for (const cut of [
    {},
    { noIN17Axon: true },
    { noOtherWingGABA: true },
    { noLegToIN17: true },
    { noWingGABA: true },
    { SNpp30: true },
    { wingCS: true },
    {},
  ]) {
    const pre = {
      inter: z.v.slice(),
      local: q.feedback.cells,
      relay: q.relay,
      in13: q.takeoff.interneuron.in13,
    }
    tick(cut)
    for (const [j, [, , slot, load]] of data.terminals.entries()) {
      const inh = sum(
        data.gaba
          .filter((r) => r[2] === j && !(r[0] === 'inter' ? cut.noIN17Axon : cut.noOtherWingGABA))
          .map((r) => -r[6] * r[3] * pre[r[0]][r[1]]),
      )
      close(z.inhibition[j], inh)
      const expected =
        (cut.SNpp30 || cut.wingCS ? 0 : f.wingCS[full.cells[slot][3]]) /
        (1 + (cut.noWingGABA ? 0 : inh / load))
      close(z.outgoing[j], expected)
      close(slot < 178 ? z.release[slot] : t.release[slot - 178], expected)
    }
    for (const [j, [, , load]] of data.inter.entries()) {
      let u = 0
      for (const [key, k, post, n, , , weight] of data.inputs) {
        if (post !== j || (cut.noLegToIN17 && key !== 'wing')) continue
        const x =
          key === 'wing'
            ? k < 178
              ? z.release[k]
              : t.release[k - 178]
            : key === 'legCS'
              ? l.sense[pools.legCS[k]]
              : f.contact[key === 'contact' ? pools.contact[k] : k]
        u += n * weight * x
      }
      close(z.current[j], u / load)
    }
    for (const target of ['tect', 'restrict', 'chin', 'steerMN']) {
      const key = 'wingCS>' + target,
        x = vec(base.groups[target].length),
        y = x.slice()
      const rows = base.edges[key]
      for (let i = 0; i < rows.length; i += 3)
        y[rows[i]] += z.release[rows[i + 1]] * rows[i + 2] * base.cells[base.groups.wingCS[rows[i + 1]]][3]
      wingTransfer(q, key, cut.wingCS ? [0, 0] : f.wingCS, x, 1)
      for (let i = 0; i < x.length; i++) close(x[i], y[i])
    }
  }
})
test('The integrated wing terminal state is sampled once and restored before the next update', () => {
  const make = () => ({ w: new CandidateRoom(diskLab({ rv: 20 })) })
  const x = make()
  for (let i = 0; i < 77; i++) x.w.step()
  const q = x.w.flies[0].thirstCandidate.wingPower
  assert.equal(q.wingInhibition.steps, 77)
  assert.equal(q.wingInhibition.steps, q.integrations)
  assert.ok(sum(q.wingInhibition.incoming) > sum(q.wingInhibition.outgoing))
  const y = restoreCandidate(saveCandidate(x, 'afferent'), make, 'afferent')
  for (let i = 0; i < 24; i++) {
    x.w.step()
    y.w.step()
    const r = y.w.flies[0].thirstCandidate.wingPower
    assert.deepEqual(q.wingInhibition, r.wingInhibition)
    assert.deepEqual(q.wingCS, r.wingCS)
    assert.deepEqual(q.wingInhibition.release, q.wingCS)
    assert.equal(x.w.flies[0].body.stroke, y.w.flies[0].body.stroke)
  }
})
