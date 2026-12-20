// Run the distributed bundle, with local copies of the exact deployment
// resources. The test substitutes the HTTP transport and message mailbox.
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { runInThisContext } from 'node:vm'
import assert from 'node:assert/strict'
import initPhysics from '../docs/lab/mujoco.js'
const read = (name) => readFile(new URL('../docs/' + name, import.meta.url))
const page = (await read('obstacle.html')).toString()
const worker = (await read('lab/obstacle.js')).toString()
const hash = createHash('sha256').update(worker).digest('hex').slice(0, 12)
assert.ok(page.includes('obstacle.js?v=' + hash))
assert.match(worker, /^import initPhysics from '.\/mujoco.js';/)
const files = []
const prefix = 'http://127.0.0.1:8866/lab/'
globalThis.self = globalThis
globalThis.location = { href: prefix + 'obstacle.js' }
globalThis.fetch = async (url) => {
  const link = new URL(url)
  const file = link.pathname.slice(5)
  assert.ok(['body.gz', 'engine.gz'].includes(file))
  files.push(file)
  return new Response(await read('lab/' + file))
}
const inbox = []
globalThis.initPhysics = initPhysics
globalThis.postMessage = (x) => {
  inbox.push(structuredClone(x))
  if (x.error) throw Error(x.error)
}
let schedule,
  stamp = 0
const timeout = globalThis.setTimeout
const cancel = globalThis.clearTimeout
runInThisContext(worker.slice(worker.indexOf('\n') + 1), { filename: 'obstacle.js' })
let epoch = 1
const send = (x) => self.onmessage({ data: { epoch, ...x } })
await send({
  reset: { seed: 95387, form: 'moving', side: 1, arm: 'intact', phase: 0 },
  active: true,
  speed: 1,
})
assert.deepEqual(files.sort(), ['body.gz', 'engine.gz'])
const start = inbox.at(-1)
assert.equal(start.position, 0)
assert.equal(start.frame.boxes.length, 1)
assert.equal(start.frame.flies[0].pose.qpos.length, start.poseBytes / 4)
assert.equal(start.body.swallowed, 0)
assert.equal(start.body.touch, false)
assert.equal(start.body.insulin >= 0, true)
await send({ step: 1 })
const fraction = inbox.at(-1)
assert.equal(fraction.position, 1)
assert.equal(fraction.end, 20)
assert.equal(fraction.neuralTime, 0)
assert.deepEqual(fraction.body, start.body)
assert.notEqual(fraction.frame.boxes[0].bottom, start.frame.boxes[0].bottom)
await send({ step: -1 })
assert.deepEqual(inbox.at(-1).frame, start.frame)
await send({ seek: 20 })
assert.equal(inbox.at(-1).neuralTime, 0.01)
await send({ seek: 1 })
assert.deepEqual(inbox.at(-1), fraction)
globalThis.setTimeout = (callback) => {
  schedule = callback
  return ++stamp
}
globalThis.clearTimeout = () => {
  schedule = null
}
try {
  await send({ play: true })
  const message = inbox.at(-1)
  assert.ok(message.waiting)
  await send({ ack: message.waiting + 1 })
  assert.ok(!schedule)
  await send({ ack: message.waiting })
  assert.ok(schedule)
  await send({ active: false })
  assert.equal(schedule, null)
  await send({ active: true })
  assert.ok(inbox.at(-1).waiting > message.waiting)
  await send({ play: false })
  const paused = inbox.at(-1)
  assert.equal(paused.playing, false)
  epoch++
  await send({ reset: { arm: 'prior', phase: 2, side: -1 }, active: true, speed: 1 })
  assert.equal(inbox.at(-1).body.lplc, null)
  await send({ step: 20 })
  assert.equal(inbox.at(-1).position, 20)
  const n = inbox.length
  await send({ epoch: 1, step: 20 })
  assert.equal(inbox.length, n)
  epoch++
  await send({ reset: { form: 'empty', phase: 0 }, active: true, speed: 0.5 })
  assert.equal(inbox.at(-1).frame.boxes.length, 0)
  assert.equal(files.length, 2)
} finally {
  globalThis.setTimeout = timeout
  globalThis.clearTimeout = cancel
}
console.log(
  'Packed worker',
  hash,
  'verified resets, clipping, clock, obstacle coordinates, playback and suspension',
)
