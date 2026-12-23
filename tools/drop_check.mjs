// Execute the actual worker bundled for publication and compare with a second
// unbundled body. No precomputed behavior or identity reaches the controller.
import assert from 'node:assert/strict'
import { runInThisContext } from 'node:vm'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { Observation } from '../meniscus/record.mjs'
import { presets, prepare, additional } from '../meniscus/scenes.mjs'
import { DropRoom } from '../meniscus/room.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import { placeMouth, build } from '../labella/placement.mjs'
import { contacts } from '../labella/wet.mjs'
import { shape } from '../meniscus/cap.mjs'
const all = process.argv.includes('--all'),
  mini = process.argv.includes('--brief'),
  deep = process.argv.includes('--ring')
const check = process.argv.includes('--check')
const uid = process.argv.includes('--primary') ? 'index' : 'droplet'
const bundle = new URL('../docs/' + uid + '.html', import.meta.url)
const folder = new URL('../results/unified/meniscus/', import.meta.url).pathname
const dst = folder + (all ? 'hall' : 'reader') + '.json'
const tmp = process.env.CYBER_VIEW_DROP ?? dst + '.partial'
const digest = (v) =>
  createHash('sha256')
    .update(typeof v === 'string' ? v : JSON.stringify(v))
    .digest('hex')
const prior = check
  ? JSON.parse(readFileSync(dst))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
function load() {
  const page = readFileSync(bundle, 'utf8')
  const y = JSON.parse(page.split('<script>window.assets=')[1].split('</script>', 1)[0])
  assert.equal(y.drops, true)
  const js = gunzipSync(Buffer.from(y.worker, 'base64')).toString()
  for (const issue of [
    'requestAnimationFrame',
    'results/unified',
    'ablation_new',
    'approach.json',
    'sweetOnly',
    'Math.random()',
    'XMLHttpRequest',
    'fetch(',
  ])
    assert.ok(!js.includes(issue), issue)
  return js
}
const snapshot = (x) => digest(x)
const store = (f) => {
  writeFileSync(f + '.tmp', JSON.stringify(prior) + '\n')
  renameSync(f + '.tmp', f)
}
const head = build()
const keys = all ? presets : additional
assert.equal(presets.length, 49)
assert.equal(new Set(presets.map((x) => x[0])).size, 49)
for (const [key, _, options] of presets) {
  const release = prepare(key)
  assert.ok(
    Object.keys(release).every((k) =>
      ['flies', 'food', 'brood', 'substrates', 'seed', 'initialMs', 'rails', 'boxes', 'disks'].includes(k),
    ),
  )
  assert.deepEqual(release, options)
  assert.notEqual(release, options)
  assert.ok(!('id' in release) && !('actions' in release))
}
const sealed = prepare('dropFruit')
const one = new DropRoom(sealed)
const two = new DropRoom({ ...sealed, id: 'thirst', action: 'feed', scene: 'screen' })
for (let i = 0; i < 45; i++) {
  one.step()
  two.step()
  assert.equal(one.flies[0].x, two.flies[0].x)
  assert.equal(one.flies[0].stats.foodNL, two.flies[0].stats.foodNL)
  assert.deepEqual(one.flies[0].palate.primary.spikes, two.flies[0].palate.primary.spikes)
}
let last,
  epoch = 0
globalThis.self = globalThis
globalThis.setInterval = () => {}
globalThis.postMessage = (q) => (last = q)
const js = load()
const version = digest(js)
runInThisContext(js)
function send(q) {
  last = null
  self.onmessage({ data: { epoch, ...q } })
  assert.ok(last && !last.error, last?.error)
  return last.frame
}
if (all) {
  const { graph } = await import('../unified/native_node.mjs')
  self.onmessage({ data: { graph } })
}
const summary = []
for (const [position, [name]] of keys.entries()) {
  if (prior[position] && !check) {
    assert.equal(prior[position].name, name)
    assert.equal(prior[position].version, version)
    continue
  }
  const control = new Observation(name)
  epoch++
  let frame = send({ reset: name })
  assert.deepEqual(frame, control.frame)
  const hasDrop = frame.food.some((f) => f.cap)
  const amount = mini
    ? ['dropFruit', 'dropHalf', 'dropTaste', 'dropSip'].includes(name)
      ? 80
      : 24
    : hasDrop
      ? deep && position === 0
        ? 1250
        : 450
      : frame.live
        ? 120
        : 310
  const logs = new Map()
  const first = {}
  let flux = 0,
    poor = 0,
    mn = 0,
    foot = 0,
    contact = 0,
    peak = 0
  let balance = frame.live ? new IntakeLedger(control.w) : null
  for (let step = 1; step <= amount && !frame.done; step++) {
    const old = frame
    frame = send({ step: 1 })
    control.next()
    assert.deepEqual(frame, control.frame, [name, step])
    assert.deepEqual(last.log, control.log)
    if (balance && frame.flies.length === old.flies.length) balance.tick(control.w)
    else balance = null
    assert.ok(frame.error < 1e-5)
    const drop = frame.food[0]
    if (hasDrop) {
      const before = old.food[0]
      assert.deepEqual(drop.prior, before.cap)
      assert.ok(Math.abs(drop.cap.volume - drop.stock * 0.001) < 1e-10)
      assert.ok(drop.cap.h <= before.cap.h + 1e-11)
      const { feedback: q } = frame.flies[0]
      assert.ok(q.taste && q.meal)
      const cue = q.jaw
      if (cue) {
        const record = control.w.food[0]
        const actual = record.amount * 150
        const x = { ...record, amount: before.stock / 150 }
        assert.ok(Math.abs(actual - drop.stock) < 1e-7)
        assert.ok(Math.abs(before.stock - actual - cue.amount) < 1e-7)
        const p = placeMouth(cue.pose, head)
        assert.deepEqual(contacts(p, [x]), cue.hit)
        assert.equal(p.low, cue.low)
        if (cue.amount > 0) {
          assert.ok(cue.valve && cue.source === 0)
          const valve = placeMouth(cue.valve.pose, head)
          assert.deepEqual(contacts(valve, [x]), cue.valve.hit)
          assert.ok(
            cue.hit.some(
              (j, k) =>
                j === 0 && cue.valve.hit[k] === j && (k ? cue.valve.pose.labR : cue.valve.pose.labL) > 0,
            ),
          )
        }
      }
      const mark = (k, v) => {
        if (v && !first[k]) first[k] = step
      }
      mark('foot', q.taste.foot.some(Boolean) || q.foot)
      mark('lip', cue?.source === 0)
      mark('mn', q.taste.count.MN9)
      mark('flow', cue?.amount > 0)
      mark('swallowed', q.meal.food + q.meal.water > 0)
      mark('overlap', q.taste.gap < 0)
      flux += cue?.amount ?? 0
      poor += +(q.taste.gap < 0)
      mn += q.taste.count.MN9
      foot += +!!(q.foot || q.taste.foot.some(Boolean))
      contact += +(cue?.source === 0)
      peak = Math.max(peak, ...q.taste.drive)
      assert.ok(Math.abs(flux - frame.flies[0].food - frame.flies[0].water - q.meal.volume) < 1e-6)
    }
    if ([1, 22, 27, 38, 90, 100, 300, 550, 1200, 1250].includes(step) || Object.values(first).includes(step))
      logs.set(step, snapshot(frame))
  }
  const ending = snapshot(frame),
    log = snapshot(last.log),
    final = last.end
  for (const [k, sig] of logs)
    if (k >= last.first) {
      assert.equal(snapshot(send({ seek: k })), sig)
      assert.equal(snapshot(last.log), log)
      assert.equal(last.end, final)
    }
  assert.equal(snapshot(send({ seek: final })), ending)
  const a = frame.flies[0]
  if (hasDrop && !mini && ['dropHalf', 'dropTaste', 'dropSip'].includes(name)) {
    assert.equal(poor, 0)
    assert.ok(first.lip <= first.flow && flux > 0)
    if (name === 'dropTaste')
      assert.ok(!first.swallowed && a.food === 0 && a.water === 0 && a.feedback.meal.volume > 0)
    if (name === 'dropHalf')
      assert.ok(
        first.lip < first.mn &&
          first.mn <= first.flow &&
          first.flow < first.swallowed &&
          a.food > 0 &&
          a.water === 0,
      )
    if (name === 'dropSip') assert.ok(first.flow < first.swallowed && a.water > 0 && a.food === 0 && !mn)
  }
  if (hasDrop && !mini && name === 'dropFruit')
    assert.ok(first.lip < first.mn && first.mn <= first.flow && first.flow < first.swallowed && a.food > 0)
  if (hasDrop && !mini && name === 'dropWater')
    assert.ok(first.lip <= first.flow && first.flow < first.swallowed && a.water > 0 && a.food === 0 && !mn)
  const r = {
    name,
    version,
    final,
    ending,
    log,
    bodyCount: frame.flies.length,
    first,
    contact,
    foot,
    mn,
    peak,
    poor,
    flux,
    food: a?.food ?? 0,
    pure: a?.water ?? 0,
    flights: a?.air ?? 0,
    balance: balance?.finish() ?? null,
  }
  console.log(
    position,
    name,
    final,
    JSON.stringify(first),
    mn,
    flux.toFixed(5),
    r.food.toFixed(5),
    r.pure.toFixed(5),
    poor,
  )
  if (check && !deep) assert.deepEqual(r, prior[position])
  else if (!mini && !deep) {
    assert.equal(prior.length, position)
    prior.push(r)
    store(tmp)
  }
  summary.push(r)
}
if (!mini && !deep && !check) {
  assert.equal(prior.length, keys.length)
  store(dst)
}
console.log('worker', version, keys.length)
