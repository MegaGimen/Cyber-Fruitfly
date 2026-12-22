import { graph } from '../unified/native_node.mjs'
// Exercise the exact compressed worker served by Pages. No source records
// are imported into the browser engine.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInThisContext } from 'node:vm'
import { gunzipSync } from 'node:zlib'
import { Community } from '../unified/world.mjs'
import { presets, setup } from '../unified/scenes.mjs'
import { Record } from '../unified/record.mjs'
const get = (p) => readFile(new URL('../' + p, import.meta.url), 'utf8')
const doc = await get('docs/index.html')
const assets = JSON.parse(doc.split('<script>window.assets=')[1].split('</script>', 1)[0])
const js = gunzipSync(Buffer.from(assets.worker, 'base64')).toString()
for (const forbidden of [
  'competition.json',
  'ArchivedAntennae',
  'archiveOdor',
  'terminal_assay',
  'results/unified',
  'setTimeout(',
  'fetch(',
  'XMLHttpRequest',
  'Math.random()',
])
  assert.ok(!js.includes(forbidden), forbidden)
const read = async (file) => JSON.parse(await get('results/unified/' + file + '.json'))
const reference = (await read('social/competition')).rows
const antenna = (await read('antenna/local_room')).rows
const tarsal = await read('identity/tarsal')
const matched = (await read('identity/rivals')).rows
const controls = ['orchard', 'hungry', 'thirst'].map(setup)
for (const q of controls.slice(1)) {
  for (const key of ['boxes', 'food', 'substrates']) assert.deepEqual(q[key], controls[0][key])
  assert.deepEqual(q.flies[1], controls[0].flies[1])
  const diff = Object.keys(q.flies[0]).filter((k) => q.flies[0][k] !== controls[0].flies[0][k])
  assert.deepEqual(diff, [q === controls[1] ? 'energy' : 'water'])
}
const keys = new Set(['flies', 'boxes', 'food', 'substrates', 'brood'])
for (const [id, label, config] of presets) {
  const { seed, initialMs, ...physical } = config
  assert.ok(Object.keys(physical).every((k) => keys.has(k)))
  if (id.startsWith('contact')) {
    const [name, original, d, theta] = tarsal.samples[5 + 'ABCD'.indexOf(id.at(-1))]
    assert.equal(name, 'trio')
    assert.equal(seed, original)
    const base = setup(name)
    base.flies.slice(0, 2).forEach((a, j) => {
      a.x = ((j ? 1 : -1) * d) / 2 - Math.max(0, d / 2 - 2)
      a.yaw += theta
    })
    assert.deepEqual(physical, base)
    assert.equal(initialMs, undefined)
  } else if (seed != null || initialMs != null) {
    const i = Number(id.slice(8) || 1) - 1
    assert.ok(id.startsWith('founders'))
    assert.equal(seed, 340171 + i)
    assert.equal(initialMs, Math.round((await read('lineage')).eggs[i].at * 1000))
    assert.deepEqual(physical.flies, [])
  }
  const x = setup(id),
    y = setup(id)
  x.flies.push({ sex: 'F' })
  assert.deepEqual(y, config)
  assert.equal(label.length > 0, true)
}
const one = new Community(setup('orchard'))
const two = new Community({
  ...setup('orchard'),
  scene: 'thirst',
  id: 'screen',
  preset: 'feed',
  action: 'test',
})
for (let k = 0; k < 130; k++) {
  one.step()
  two.step()
}
for (let i = 0; i < one.flies.length; i++) {
  const a = one.flies[i],
    b = two.flies[i]
  assert.deepEqual(
    [a.x, a.y, a.z, a.e, a.socialPressure, a.brain.P1],
    [b.x, b.y, b.z, b.e, b.socialPressure, b.brain.P1],
  )
  assert.ok(
    a.memory &&
      a.brain.memory &&
      a.brain.searchMap &&
      a.clean &&
      a.demand &&
      a.sleep &&
      a.arousal &&
      a.reproductive &&
      a.thorax.airflow,
  )
  assert.ok(a.brain.environment.flight.constructor.name === 'HalfInput')
}
const rec = new Record('fruit')
for (let j = 0; j < 1250; j++) rec.next()
assert.equal(rec.first, 50)
const saved = rec.frame
rec.seek(0)
assert.equal(rec.frame.ms, 500)
for (let j = 0; j < 1200; j++) rec.next()
assert.deepEqual(rec.frame, saved)
assert.equal(rec.w.ms, 12500)
let message = null,
  epoch = 0,
  pump
globalThis.self = globalThis
globalThis.postMessage = (x) => {
  message = x
}
globalThis.setInterval = (fn) => {
  pump = fn
}
runInThisContext(js)
self.onmessage({ data: { graph } })
const send = (data) => {
  message = null
  self.onmessage({ data: { epoch, ...data } })
  assert.ok(message && !message.error, message?.error)
  return message.frame
}
const live = process.argv.includes('--deep')
for (const [id] of presets) {
  epoch++
  let f = send({ reset: id })
  assert.equal(f.ms, setup(id).initialMs ?? 0)
  assert.equal(message.active, false)
  assert.equal(message.end, 0)
  const model = new Record(id)
  const steps = ['nursery', 'founders'].includes(id)
    ? 305
    : live
      ? 1200
      : ({
          contactA: 300,
          contactB: 300,
          contactC: 300,
          contactD: 300,
          rivals: 220,
          familiar: 220,
          trio: 200,
          youngM: 150,
          youngF: 150,
          orchard: 120,
          hungry: 150,
          thirst: 130,
          fruit: 215,
          pool: 105,
          screen: 210,
          brood: 65,
          lay: 780,
          open: 230,
        }[id] ?? 12)
  for (let j = 1; j <= steps && !f.done; j++) {
    f = send({ step: 1 })
    model.next()
    if (j % 23 === 0 || j === steps || j === 1) {
      assert.deepEqual(f, model.frame)
      for (const a of f.flies)
        assert.ok(
          [
            ...a.body,
            ...a.neural,
            ...(a.voltage ?? []),
            ...a.sites.flatMap((v) => [v.x, v.y, v.z]),
            a.food,
            a.water,
            a.pose.x,
            a.pose.beat,
            ...a.pose.displays,
          ].every(Number.isFinite),
          id,
        )
    }
    if (f.ms % 1000 === 0 && ['orchard', 'hungry', 'thirst'].includes(id)) {
      const archived = reference.find((r) => r.seed === 4119 && r.id === id).history[f.ms / 1000]
      for (const [i, a] of f.flies.entries()) {
        const b = archived.flies[i]
        assert.deepEqual(
          [a.pose.x, a.pose.y, a.pose.z, a.food, a.water, a.neural[6]],
          [b.x, b.y, b.z, b.foodNL, b.waterNL, b.P1],
        )
      }
    }
  }
  if (id === 'founders') {
    const egg = setup(id).brood[0]
    assert.equal(model.frames[0].brood[0].span, egg.span)
    assert.ok(f.brood.every((q) => q.stage >= 5) || f.live)
    const birth = model.frames.find((q) => q?.live)
    if (birth) assert.ok(birth.ms > 18 * 3600 * 1000)
  }
  if (['rivals', 'familiar', 'trio'].includes(id) || id.startsWith('contact')) {
    const entry = antenna.find((r) => r.arm === id)
    assert.ok(entry)
    const last = Math.min(300, f.ms / 10)
    for (const [i, fly] of entry.flies.entries()) {
      let varied = false
      for (let k = 1; k <= last; k++) {
        const sample = model.frames[k].flies[i]
        assert.deepEqual(
          sample.body.slice(8, 10).map((x) => +(x * 50).toFixed(6)),
          fly.trace[k - 1],
        )
        if (sample.body[8] !== sample.body[9]) varied = true
      }
      assert.ok(varied)
      const spikes = model.frames[last].flies[i].nativeSpikes
      if (last === 300) {
        for (const [k, v] of Object.entries(spikes)) assert.equal(v, fly.counts[k], id + ' ' + k)
      }
      for (const key of ['il3LN6_L', 'il3LN6_R']) assert.ok(spikes[key] > 0)
      assert.ok(message.log.some((e) => e.subject === i && e.label.includes('il3LN6')))
    }
  }
  if (['rivals', 'familiar', 'trio'].includes(id)) {
    const test = matched.find((q) => q.arm === id)
    const at = Math.min(3000, f.ms)
    const sample = model.frames[at / 10]
    assert.deepEqual(
      sample.flies.map((a) => [a.pose.x, a.pose.y, a.pose.z, ...a.pose.unfold].map((z) => +z.toFixed(6))),
      test.trace[at / 50 - 1],
    )
    for (const a of sample.flies)
      if (a.pose.sex === 'M') {
        assert.ok(a.nativeSpikes.DA1_lPN > 0)
        assert.ok(!('strikes' in a) && !('thrust' in a.pose))
      }
  }
  if (id.startsWith('contact')) {
    const sample = model.frames[300]
    const rows = tarsal.rows.filter((q) => q.seed === setup(id).seed)
    assert.equal(rows.length, 2)
    const history = message.log.slice()
    const first = history.find((v) => v.label.includes('il3LN6'))
    assert.ok(first)
    send({ seek: first.index })
    assert.deepEqual(message.log, history)
    assert.ok(message.log.some((e) => e.index > first.index))
    send({ seek: model.current })
    for (const row of rows) {
      const spikes = sample.flies[row.index].nativeSpikes
      for (const [key, num] of Object.entries(row.results[0].counts)) assert.equal(spikes[key], num)
      const contacts = model.frames
        .slice(1, 301)
        .flatMap((t) =>
          t.flies[row.index].sites.map((s) => [t.ms, ['1L', '1R', '2L', '2R', '3L', '3R'][s.leg], 1]),
        )
      assert.deepEqual(contacts, row.contacts)
      if (contacts.length) {
        const ix = contacts[0][0] / 10
        assert.deepEqual(send({ seek: ix }), model.frames[ix])
        assert.ok(message.log.some((event) => event.subject === row.index && event.label.includes('7-T')))
        send({ seek: model.current })
      }
    }
  }
  const cur = message.end
  send({ seek: Math.max(0, cur - 2) })
  assert.equal(message.end, cur)
  assert.deepEqual(send({ seek: cur }), f)
  assert.ok(f.error < 1e-5)
  if (id === 'nursery' || id === 'brood') assert.ok(f.flies.length > 0)
  console.log(
    id,
    cur,
    f.ms,
    f.flies.length,
    f.brood.map((a) => a.stage),
  )
}
send({ reset: 'fruit', rate: 0 })
send({ active: true })
self.onmessage({ data: { epoch, ack: message.ticket } })
pump()
assert.ok(message.end > 0)
send({ visible: false })
const at = message.end
pump()
assert.equal(message.end, at)
send({ visible: true, active: false })
pump()
assert.equal(message.end, at)
console.log(
  'One engine verified for all',
  presets.length,
  'scenes, worker replay, births and suspended ticks',
)
