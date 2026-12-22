import { archiveSkin } from '../unified/archive_skin.mjs'
import { signals } from '../unified/nerve_readout.mjs'
import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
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
const archive = process.argv.includes('--archive')
const collect = process.argv.includes('--collect')
const doc = await get(archive ? 'docs/antenna.html' : 'docs/contact.html')
if (!archive)
  assert.equal(
    createHash('sha256').update(doc).digest('hex'),
    'd6b15e67fefd3cb02862efeacf01a36d2fea3cae49b4515e68f60690bce4a79e',
  )
if (archive)
  assert.equal(
    createHash('sha256').update(doc).digest('hex'),
    '6891be1fc5f9906c78b0cb1874d3df39c958f74b709f9f521881d1d513aa6d82',
  )
// Compare every field of the 8dfe757 worker to the original inputs using
// today's source, projecting the response to its original public schema.
const initialIndex = signals.findIndex((q) => q[0] === 'DA1_lPN')
function format(frame) {
  if (!archive) return frame
  return {
    ...frame,
    flies: frame.flies.map((f) => {
      const { surface, relay, tc, ...v } = f
      v.body = v.body.slice(0, 11)
      v.neural = v.neural.slice(0, 14).concat(v.neural.slice(14 + initialIndex))
      if (v.voltage) v.voltage = v.voltage.slice(initialIndex)
      v.sites = v.sites.map(({ segment, ...q }) => q)
      return v
    }),
  }
}
const assets = JSON.parse(doc.split('<script>window.assets=')[1].split('</script>', 1)[0])
const js = gunzipSync(Buffer.from(assets.worker, 'base64')).toString()
for (const forbidden of [
  'competition.json',
  'ArchivedAntennae',
  'archiveOdor',
  'terminal_assay',
  'archiveSkin',
  'contact_replica',
  'results/unified',
  'setTimeout(',
  'fetch(',
  'XMLHttpRequest',
  'Math.random()',
])
  assert.ok(!js.includes(forbidden), forbidden)
const read = async (file) => JSON.parse(await get('results/unified/' + file + '.json'))
const reference = (await read('social/competition')).rows
const standard = (await read('contact/va_body')).rows.filter((r) => r.arm === 'reference')
const liveSites = archive || collect ? [] : await read('contact/scenes')
const scenes = []
const conditions = { scentMM: 'intact', scentBare: 'noCVA', scentMF: 'pair', scentAdded: 'pairCVA' }
const retest = await read('contact/validation')
const reproduction = (await read('contact/life')).eggs[0]
const view = archive
  ? presets.filter(([k]) => !(k in conditions) && !['deposited', 'openFed'].includes(k))
  : presets
assert.equal(view.length, archive ? 21 : 27)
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
  } else if (id in conditions) {
    const arm = conditions[id]
    const treatment = retest.plan.find((r) => r.arm === arm && r.seed === seed)
    const model = setup('rivals')
    model.flies.forEach((a, i) => {
      a.x = ((i ? 1 : -1) * treatment.d) / 2
      a.yaw += treatment.yaw
      if (arm.startsWith('pair') && i) a.sex = 'F'
      a.surfaceCVA = arm === 'noCVA' || (arm === 'pair' && i) ? 0 : 90
    })
    assert.deepEqual(model, physical)
    assert.equal(initialMs, undefined)
  } else if (id === 'deposited') {
    assert.equal(seed, 340171)
    assert.equal(initialMs, Math.round(reproduction.at * 1000))
    const { x, y, mother, elapsed, span } = reproduction.egg
    assert.deepEqual(physical.brood, [
      { x, y, mother, elapsed, fertilized: reproduction.egg.stage === 0, span },
    ])
    assert.deepEqual(physical.flies, [])
  } else if (id === 'openFed') {
    const base = setup('open')
    base.flies[0].energy = setup('orchard').flies[0].energy
    assert.deepEqual(base, physical)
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
for (const [id] of view) {
  epoch++
  let f = send({ reset: id })
  assert.equal(f.ms, setup(id).initialMs ?? 0)
  assert.equal(message.active, false)
  assert.equal(message.end, 0)
  const model = new Record(id)
  if (archive) archiveSkin(model.w)
  const observed = standard.find((q) => q.name === id)
  const sumTC = Array.from(f.flies, () => 0)
  const contact = id.startsWith('contact')
  const treatment =
    id in conditions
      ? retest.rows[retest.plan.findIndex((r) => r.arm === conditions[id] && r.seed === setup(id).seed)]
      : null
  const song = Array.from(f.flies, () => 0)
  let capturedLog
  const train = []
  const steps =
    !archive && !live && (observed || treatment)
      ? 450
      : ['nursery', 'founders', 'deposited'].includes(id)
        ? 305
        : live
          ? 1200
          : ({
              contactA: 300,
              contactB: 300,
              contactC: 300,
              contactD: 300,
              rivals: 220,
              familiar: archive ? 220 : 300,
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
              openFed: 450,
            }[id] ?? 12)
  for (let j = 1; j <= steps && !f.done; j++) {
    f = send({ step: 1 })
    model.next()
    if (!archive) {
      for (const [i, a] of f.flies.entries()) {
        if (!sumTC[i]) sumTC[i] = 0
        sumTC[i] += a.tc
        if (treatment && j <= 450 && i < treatment.state.length) {
          const r = treatment.state[i]
          if (a.pose.song > 0.2) song[i]++
          if (j % 50 === 0) {
            const t = r.frames[j / 50 - 1]
            assert.deepEqual(
              [a.pose.x, a.pose.y, a.pose.z, a.motion, a.neural[6], a.pose.song, a.nativeSpikes.VA1v_adPN],
              t,
            )
          }
          if (j === 450) {
            assert.equal(song[i], r.song)
            assert.equal(sumTC[i], r.tc)
            assert.deepEqual(a.nativeSpikes, r.spikes)
          }
        }
        assert.ok(a.surface.every((x) => Number.isFinite(x) && x >= 0))
        if (a.pose.sex === 'M') {
          assert.ok(Number.isFinite(a.relay.input) && Number.isFinite(a.relay.mean))
          assert.equal(a.tc, a.neural[14 + signals.findIndex((q) => q[0] === 'v2LN36')])
        }
        for (const p of a.sites) {
          assert.ok(p.donor !== a.id && f.flies.some((b) => b.id === p.donor))
          assert.ok(p.segment >= 1 && p.segment <= 5)
          if (p.segment < 4) assert.ok(p.leg < 2)
          assert.ok(p.seven > 0 || p.hd > 0)
        }
      }
      if (observed && j % 25 === 0 && j <= 450)
        for (const [i, r] of observed.stats.entries()) {
          const a = f.flies[i]
          assert.deepEqual(
            [
              a.pose.x,
              a.pose.y,
              a.pose.z,
              a.neural[6],
              a.pose.song,
              a.relay.input,
              a.nativeSpikes.VA1v_adPN,
              sumTC[i],
            ],
            r.trace[j / 25 - 1],
            id + ' ' + j,
          )
          if (j === 450) {
            assert.deepEqual(a.nativeSpikes, r.spikes)
            assert.equal(a.food, r.food)
            assert.equal(a.water, r.water)
          }
        }
      if (contact && j <= 300) {
        for (const [i, a] of f.flies.entries())
          for (const p of a.sites)
            train.push([f.ms, i, p.leg, p.segment, p.donor, +p.seven.toFixed(6), +p.hd.toFixed(6)])
        if (j === 300) capturedLog = message.log.slice()
      }
    }
    if (j % 23 === 0 || j === steps || j === 1) {
      assert.deepEqual(f, format(model.frame), id + ' ' + j)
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
    if (archive && f.ms % 1000 === 0 && ['orchard', 'hungry', 'thirst'].includes(id)) {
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
  if (id === 'founders' || id === 'deposited') {
    const egg = setup(id).brood[0]
    assert.equal(model.frames[0].brood[0].span, egg.span)
    assert.ok(f.brood.every((q) => q.stage >= 5) || f.live)
    const birth = model.frames.find((q) => q?.live)
    if (birth) assert.ok(birth.ms > 18 * 3600 * 1000)
    if (id === 'deposited') {
      assert.equal(birth.ms, Math.round(reproduction.birthTime * 1000))
      assert.equal(birth.flies[0].pose.sex, reproduction.child.sex)
      assert.deepEqual(model.w.brood[0].history, reproduction.transitions)
    }
  }
  if (['rivals', 'familiar', 'trio'].includes(id) || id.startsWith('contact')) {
    if (!archive) {
      const sample = model.frames[300]
      for (const [idx, a] of sample.flies.entries()) {
        if (a.pose.sex === 'F') continue
        for (const k of ['ORN_DA1', 'ORN_VA1v', 'DA1_lPN', 'il3LN6_L', 'il3LN6_R'])
          assert.ok(a.nativeSpikes[k] > 0, id + ' ' + idx + ' ' + k)
        assert.ok(model.frames.slice(1, 300).some((t) => t.flies[idx].body[8] !== t.flies[idx].body[9]))
        assert.ok(!('strikes' in a) && !('thrust' in a.pose))
      }
    } else {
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
  }
  if (archive && ['rivals', 'familiar', 'trio'].includes(id)) {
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
    if (!archive) {
      const rows = sample.flies.map((q, i) => ({
        p: [q.pose.x, q.pose.y, q.pose.z],
        c: q.nativeSpikes,
        first: capturedLog
          .filter((r) => r.subject === i && r.label.includes('首次'))
          .map((r) => [r.ms, r.label]),
      }))
      const chemicals = model.frames
        .slice(1, 301)
        .map((t) => t.flies.slice(0, 2).flatMap((q) => q.body.slice(8, 12).map((v) => +v.toFixed(6))))
      const data = { id, rows, train, chemicals }
      if (!collect)
        assert.deepEqual(
          data,
          liveSites.find((q) => q.id === id),
        )
      scenes.push(data)
      assert.ok(train.length > 0)
      assert.ok(capturedLog.some((q) => q.label.includes('接触')))
      assert.ok(capturedLog.some((q) => q.label.includes('v2LN36')))
      const history = message.log.slice()
      const stamped = history.find((q) => q.index < model.current && q.index >= model.first)
      assert.ok(stamped)
      assert.deepEqual(send({ seek: stamped.index }), model.frames[stamped.index])
      assert.deepEqual(message.log, history)
      for (const j of new Set(train.map((q) => q[0] / 10)))
        assert.deepEqual(send({ seek: j }), model.frames[j])
      send({ seek: model.current })
    } else {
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
          assert.deepEqual(send({ seek: ix }), format(model.frames[ix]))
          assert.ok(message.log.some((event) => event.subject === row.index && event.label.includes('7-T')))
          send({ seek: model.current })
        }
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
if (!archive) {
  assert.equal(scenes.length, 4)
  if (collect)
    await writeFile(
      new URL('../results/unified/contact/scenes.json', import.meta.url),
      JSON.stringify(scenes) + '\n',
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
console.log('One engine verified for all', view.length, 'scenes, worker replay, births and suspended ticks')
