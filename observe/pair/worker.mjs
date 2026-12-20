import { Record } from './engine.mjs'
let session,
  run = false,
  visible = true,
  rate = 1,
  epoch = 0,
  timer,
  stamp,
  debt = 0
// A slow renderer may otherwise queue a long series of obsolete poses.
// Limit outstanding playback frames. A direct pause or seek always wins.
let serial = 0,
  waiting = 0
function emit() {
  waiting = run && visible ? ++serial : 0
  postMessage({ epoch, run, ticket: waiting, ...session.read() })
}
function fail(e) {
  run = false
  clearInterval(timer)
  postMessage({ epoch, error: e.message })
}
function pump() {
  clearInterval(timer)
  if (!run || !visible) return
  stamp = performance.now()
  timer = setInterval(() => {
    try {
      if (waiting) return
      const t = performance.now(),
        fast = rate === 0
      debt = fast ? 0 : Math.min(0.4, debt + Math.min(0.15, (t - stamp) / 1000) * rate)
      stamp = t
      let count = 0
      while ((fast || debt >= 0.01) && performance.now() - t < 18 && count < 40) {
        session.advance()
        count++
        if (!fast) debt -= 0.01
      }
      if (count) emit()
    } catch (e) {
      fail(e)
    }
  }, 25)
}
self.onmessage = ({ data: q }) => {
  try {
    if (q.reset) {
      epoch = q.epoch
      run = false
      debt = 0
      clearInterval(timer)
      session = new Record(q.name, q.seed, q.arm)
    }
    if (q.epoch !== epoch || !session) return
    if (q.consumed !== undefined) {
      if (q.consumed === waiting) waiting = 0
      return
    }
    if (q.visible !== undefined) visible = q.visible
    if (q.rate !== undefined) rate = q.rate
    if (q.run !== undefined) {
      run = q.run
      debt = 0
    }
    if (q.step || q.seek !== undefined) {
      run = false
      debt = 0
      if (q.step === 1) session.advance()
      else session.seek(q.step === -1 ? session.current - 1 : q.seek)
    }
    emit()
    pump()
  } catch (e) {
    fail(e)
  }
}
