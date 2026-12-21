import { AdultRecord, configurations, fate } from './engine.mjs'
import { rooms, spanning, paired } from './pressure.mjs'
import { flights } from './lighting.mjs'
let series,
  epoch = 0,
  run = false,
  visible = true,
  rate = 1,
  timer,
  debt = 0,
  stamp = 0
// A slow renderer may otherwise queue a long series of obsolete poses.
// Limit outstanding playback frames. A direct pause or seek always wins.
let serial = 0,
  waiting = 0
function emit() {
  waiting = run && visible ? ++serial : 0
  postMessage({ epoch, run, ticket: waiting, ...series.read() })
}
function failure(e) {
  run = false
  clearInterval(timer)
  postMessage({ epoch, error: e.message })
}
function pump() {
  clearInterval(timer)
  if (!visible || !run) return
  stamp = performance.now()
  timer = setInterval(() => {
    try {
      if (waiting) return
      const t = performance.now()
      debt = rate === 0 ? 0 : Math.min(1000 + rate * 250, debt + rate * Math.min(200, t - stamp))
      stamp = t
      let k = 0
      while ((rate === 0 || debt > 0) && k < 600 && performance.now() - t < 15) {
        if (!series.advance() || series.view.done) {
          run = false
          clearInterval(timer)
          break
        }
        if (rate) debt -= series.view.dt
        k++
      }
      if (k || !run) emit()
    } catch (e) {
      failure(e)
    }
  }, 27)
}
self.onmessage = ({ data: m }) => {
  try {
    if (m.reset) {
      run = false
      clearInterval(timer)
      epoch = m.epoch
      debt = 0
      series = new AdultRecord(m.reset)
    }
    if (!series || epoch !== m.epoch) return
    if (m.consumed !== undefined) {
      if (m.consumed === waiting) waiting = 0
      return
    }
    if (m.rate !== undefined) rate = m.rate
    if (m.visible !== undefined) visible = m.visible
    if (m.run !== undefined) {
      run = m.run && !series.view.done
      debt = 0
    }
    if (m.seek !== undefined || m.step) {
      run = false
      debt = 0
      if (m.step === 1) series.advance()
      else series.seek(m.step === -1 ? series.current - 1 : m.seek)
    }
    emit()
    pump()
  } catch (e) {
    failure(e)
  }
}
postMessage({ configurations, fate, flights, rooms, spanning, paired })
