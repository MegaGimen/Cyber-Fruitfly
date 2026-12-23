import { installGraph } from '../../unified/rivals.mjs'
export function serve(Observation) {
  let history,
    epoch,
    active = false,
    visible = true,
    rate = 1,
    last = 0,
    credit = 0,
    waiting = false,
    ticket = 0
  const send = () => {
    waiting = active && visible ? ++ticket : 0
    postMessage({ epoch, active, ticket: waiting, ...history.read() })
  }
  const fail = (e) => {
    active = false
    postMessage({ epoch, error: e.message })
  }
  self.onmessage = ({ data: m }) => {
    try {
      if (m.graph) {
        installGraph(m.graph)
        return
      }
      if (m.reset) {
        epoch = m.epoch
        active = false
        waiting = false
        history = new Observation(m.reset)
      }
      if (!history || m.epoch !== epoch) return
      if (m.ack !== undefined) {
        if (waiting === m.ack) waiting = false
        return
      }
      if (m.visible !== undefined) visible = m.visible
      if (m.rate !== undefined) rate = m.rate
      if (m.active !== undefined) active = m.active && !history.frame.done
      if (m.step || m.seek !== undefined) {
        active = false
        if (m.step > 0) history.next()
        else history.seek(m.seek ?? history.current - 1)
      }
      credit = 0
      last = performance.now()
      send()
    } catch (e) {
      fail(e)
    }
  }
  setInterval(() => {
    if (!history || !active || !visible) return
    try {
      const now = performance.now()
      const live = history.frame.live
      credit += Math.min(200, now - last) * (live ? rate : Math.max(rate, 1) * 21600)
      last = now
      let n = 0
      while ((credit > 0 || !rate) && n < 300 && performance.now() - now < 18) {
        history.next()
        n++
        const f = history.frame
        credit -= f.dt
        if (f.done) {
          active = false
          break
        }
        if (live !== f.live || !live) {
          credit = 0
          break
        }
      }
      if (n && (!waiting || !active)) send()
    } catch (e) {
      fail(e)
    }
  }, 22)
}
