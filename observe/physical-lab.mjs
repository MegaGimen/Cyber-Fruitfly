// This module creates the full solver only when the user explicitly launches
// a run. It has no dependency on the pre-rendered recordings.
const $ = (id) => document.getElementById(id)
let worker = null
let pending = null

export function stopLab() {
  if (worker) worker.terminate()
  worker = null
  pending = null
  $('compute').disabled = false
  $('abort').hidden = true
  $('inputs').disabled = false
}
export function labParameters() {
  return {
    seed: +$('sample').value,
    axis: $('axis').value,
    cut: $('lesion').value,
    torqueNnm: +$('force').value,
    pulseMs: +$('onset').value,
    durationMs: +$('duration').value,
  }
}
export function labQuery() {
  const p = new URLSearchParams(location.search)
  for (const [key, id] of Object.entries({
    seed: 'sample',
    axis: 'axis',
    cut: 'lesion',
    torqueNnm: 'force',
    pulseMs: 'onset',
    durationMs: 'duration',
  })) {
    if (!p.has(key)) continue
    const el = $(id)
    const old = el.value
    el.value = p.get(key)
    if (!el.value || !el.validity.valid) el.value = old
  }
}
export function bootLab(start, done, failed) {
  $('abort').onclick = () => {
    stopLab()
    failed('已取消。可以更改参数，重新计算。')
  }
  $('lab').onsubmit = (e) => {
    e.preventDefault()
    if (pending) return
    const config = labParameters()
    const query = new URL(location.href)
    for (const [k, v] of Object.entries(config)) query.searchParams.set(k, v)
    history.replaceState(null, '', query)
    pending = config
    start()
    $('compute').disabled = true
    $('inputs').disabled = true
    $('abort').hidden = false
    try {
      if (!worker) worker = new Worker('./lab/worker.js?v=3', { type: 'module' })
      worker.onerror = (e) => {
        stopLab()
        failed('无法加载物理引擎。请检查网络，或改看预先计算的试次。' + e.message)
      }
      worker.onmessage = ({ data }) => {
        if (!pending) return
        if (data.error) {
          stopLab()
          failed(data.error)
          return
        }
        if (data.result) {
          pending = null
          $('compute').disabled = $('inputs').disabled = false
          $('abort').hidden = true
          try {
            done(data.result)
          } catch (err) {
            stopLab()
            failed(err.message)
          }
          return
        }
        $('notice').textContent = data.label + '　' + Math.round(data.fraction * 100) + '%'
      }
      worker.postMessage(config)
    } catch (err) {
      stopLab()
      failed(err.message)
    }
  }
}
