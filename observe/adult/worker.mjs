import { AdultRecord, configurations, fate } from './engine.mjs'
let series,
  epoch = 0,
  run = false,
  visible = true,
  rate = 1,
  timer,
  debt = 0,
  stamp = 0
const emit = () => postMessage({ epoch, run, ...series.read() })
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
postMessage({ configurations, fate })
