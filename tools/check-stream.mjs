// Simulate a very slow renderer. Hold acknowledgement, give stale
// acknowledgements, step and reset. No browser or actual timers needed.
import assert from 'node:assert/strict'
const inbox = []
let clock
globalThis.self = globalThis
globalThis.postMessage = (m) => inbox.push(structuredClone(m))
globalThis.setInterval = (callback) => {
  clock = callback
  return 1
}
globalThis.clearInterval = () => {
  clock = undefined
}
for (const name of ['adult', 'pair']) {
  await import('../observe/' + name + '/worker.mjs')
  inbox.length = 0
  const send = (q) => self.onmessage({ data: { epoch: 1, ...q } })
  const init =
    name === 'adult'
      ? { reset: '3-01-noFood' }
      : { reset: true, name: 'probeLaying', arm: 'intact', seed: 53417 }
  send({ ...init, rate: 0 })
  assert.equal(inbox.at(-1).frame.tick, 0)
  send({ run: true })
  const opening = inbox.at(-1)
  assert.ok(opening.ticket)
  const first = inbox.length
  for (let i = 0; i < 300; i++) clock()
  assert.equal(inbox.length, first)
  send({ consumed: opening.ticket, epoch: 0 })
  clock()
  assert.equal(inbox.length, first)
  send({ consumed: opening.ticket })
  clock()
  const step = inbox.at(-1)
  assert.ok(step.frame.tick > 0 && step.ticket > opening.ticket)
  send({ consumed: opening.ticket })
  clock()
  assert.equal(inbox.length, first + 1)
  send({ step: -1 })
  assert.equal(inbox.at(-1).frame.tick, step.frame.tick - 1)
  assert.equal(clock, undefined)
  send({ step: 1 })
  assert.deepEqual(inbox.at(-1).frame, step.frame)
  send({ run: true, visible: false })
  assert.equal(clock, undefined)
  send({ visible: true })
  const late = inbox.at(-1)
  send({ ...init, epoch: 2 })
  send({ epoch: 1, consumed: late.ticket })
  assert.equal(inbox.at(-1).frame.tick, 0)
  assert.equal(clock, undefined)
  console.log(name, 'verified backpressure, hidden-tab suspension, stale acknowledgements, replay and reset')
}
