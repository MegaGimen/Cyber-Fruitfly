import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { diskLab } from '../radial/disk.mjs'
import {
  ascenderIds,
  contactInterneurons,
  excludeContact,
  maskMoon,
  maskContactIN,
} from '../thirst_circuit/leg_contact.mjs'
import { project, pools, vector } from '../motor/connect.mjs'
import data from '../motor/projections.json' with { type: 'json' }
const leg = data.groups.contact.map((k) => data.cells[k])
test('Single body-ID cuts at a shared tarsal bin remove exactly that bristle or load cell, without renormalizing its neighbors', () => {
  const f = {
    contact: Float64Array.from({ length: 12 }, (_, k) => (k + 1) / 13),
    buf: { contactIN: vector('contactIN'), moon: vector('moon') },
  }
  const ids = leg.map((x) => x[0])
  assert.equal(new Set(ids).size, 367)
  for (const [group, den] of [
    ['contactIN', 170],
    ['moon', 390],
  ]) {
    const row = data.edges['contact>' + group],
      dst = f.buf[group]
    project['contact>' + group](f.contact, dst.fill(0), 1 / den)
    const previous = dst.slice()
    for (const id of [...ids, -9]) {
      dst.set(previous)
      excludeContact(f, group, new Set([id]), 1 / den)
      const reference = new Float64Array(dst.length)
      for (let j = 0; j < row.length; j += 3) {
        const src = row[j + 1]
        if (leg[src][0] !== id)
          reference[row[j]] += (leg[src][3] * row[j + 2] * f.contact[pools.contact[src]]) / den
      }
      for (let i = 0; i < dst.length; i++) assert.ok(Math.abs(dst[i] - reference[i]) < 1e-12)
    }
    excludeContact(f, group, new Set(ids), 1 / den)
    assert.ok(dst.every((v) => v === 0))
  }
})
test('A single Moonlander disconnection affects only its own membrane slot', () => {
  const n = { moon: vector('moon'), contactIN: vector('contactIN') }
  assert.deepEqual(ascenderIds, [19175, 20010, 25153, 19457, 24357])
  for (const [i, id] of ascenderIds.entries()) {
    n.moon.fill(0.4)
    maskMoon(n, {}, new Set([id]))
    assert.ok(n.moon.every((x, k) => x === (i === k ? 0 : 0.4)))
  }
  for (const [i, id] of contactInterneurons.entries()) {
    n.contactIN.fill(0.2)
    maskContactIN(n, {}, new Set([id]))
    assert.ok(n.contactIN.every((x, k) => x === (i === k ? 0 : 0.2)))
  }
})
test('All five blocked ascenders agree by group, annotated name, array of IDs or ID set in the living network', () => {
  function start(cut) {
    const w = new CandidateRoom(diskLab({ rv: 20 }), { cut }),
      f = w.flies[0].brain.wings
    const x = []
    for (let j = 0; j < 28; j++) {
      w.step()
      x.push([...f.moon, ...f.land, ...f.contactIN, ...f.raise, ...f.ifm])
    }
    return x
  }
  const sham = start({}),
    silent = start({ moon: true })
  assert.ok(sham.some((x) => x.slice(0, 5).some((q) => q > 0)))
  assert.ok(silent.every((x) => x.slice(0, 5).every((q) => q === 0)))
  assert.deepEqual(silent, start({ AN06B002: true }))
  assert.deepEqual(silent, start({ bodyIds: ascenderIds }))
  assert.deepEqual(silent, start({ bodyIds: new Set(ascenderIds) }))
})
