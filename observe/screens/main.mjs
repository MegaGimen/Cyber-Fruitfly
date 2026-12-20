import { viewer } from '../adult/view.mjs'
import { condition, shapes, treatments, trials, horizon, substeps } from './config.mjs'
const $ = (id) => document.getElementById(id)
const put = (id, value) => {
  if ($(id).textContent !== value) $(id).textContent = value
}
const meters = []
function row(section, label, variable, color = null) {
  const div = document.createElement('div'),
    name = document.createElement('span'),
    value = document.createElement('b')
  div.className = color ? 'bar' : 'stat'
  name.textContent = label
  div.append(name)
  let fill = null
  if (color) {
    const track = document.createElement('i')
    fill = document.createElement('em')
    fill.style.setProperty('--tone', color)
    track.append(fill)
    div.append(track)
  }
  value.textContent = '—'
  div.append(value)
  $(section).append(div)
  meters.push({ variable, value, fill })
}
const display = (q, dp = 2) => (q == null ? '—' : q.toFixed(dp))
for (const [name, key] of [
  ['可用能量', 'energy'],
  ['体水', 'water'],
  ['饥饿', 'hunger'],
  ['胰岛素样', 'insulin'],
  ['AKH', 'akh'],
  ['酪胺', 'tyramine'],
])
  row('chemistry', name, (a) => a[key], ['energy', 'water'].includes(key) ? '#228067' : '#b86c2f')
for (const [name, key] of [
  ['LPLC1', 'lplc'],
  ['减速输入', 'slow'],
  ['LC16', 'lc16'],
  ['左 MDN', 'mdnL'],
  ['右 MDN', 'mdnR'],
  ['退行信号', 'rev'],
  ['刚毛触觉', 'bristle'],
])
  row('neurons', name, (a) => a[key], ['mdnL', 'mdnR', 'rev'].includes(key) ? '#765d9f' : '#197e88')
row('motion', '体速', (a) => display(a.speed, 1) + ' mm/s')
row('motion', '胸高', (_, p) => display(p.z + 1.32) + ' mm')
row('motion', '承重', (a, p, time) => (time === 0 ? '—' : a.brace ? '有' : '无'))
row('motion', '碰撞', (a) => a.visits + ' 次')
row('motion', '接触累计', (a) => display(a.hits * 0.01) + ' s')
row('mouth', '伸吻', (a) => a.proboscis, '#197e88')
row('mouth', '咽泵', (a) => a.pump, '#197e88')
row('mouth', '唇瓣触液', (a) => (a.contact ? '是' : '否'))
const search = new URL(location.href)
const param = search.searchParams
const add = (id, k, n) => $(id).append(new Option(n, k))
for (const [code, title] of Object.entries(shapes)) add('form', code, title)
for (const [code, title] of Object.entries(treatments)) add('arm', code, title)
for (const [k, hz] of trials) add('seed', String(k), k + ' · ' + hz.toFixed(2) + ' Hz')
const keys = ['form', 'arm', 'seed', 'side', 'phase']
for (const key of keys) {
  const v = param.get(key)
  if ([...$(key).options].some((x) => x.value === v)) $(key).value = v
}
let epoch = 0,
  client = null,
  stage = null,
  current = null,
  spec = null,
  follow = false,
  drag = null
const actions = ['first', 'clear', 'lips', 'sip']
const send = (cmd) => client?.postMessage({ epoch, ...cmd })
function status(msg, error = false) {
  put('message', msg)
  $('message').dataset.error = error ? '1' : '0'
}
function freeze() {
  for (const id of ['play', 'prev', 'next', 'seek', 'export', ...actions]) $(id).disabled = true
}
function fail(s) {
  current = null
  freeze()
  status(String(s).slice(0, 136), true)
}
function sync() {
  spec = condition({
    form: $('form').value,
    arm: $('arm').value,
    seed: Number($('seed').value),
    side: Number($('side').value),
    phase: Number($('phase').value),
  })
  for (const key of keys) param.set(key, spec[key])
  if (location.protocol !== 'file:') history.replaceState({}, '', search)
  $('phase').disabled = spec.form !== 'moving'
  put(
    'identity',
    '初态 ' +
      spec.seed +
      ' · ' +
      shapes[spec.form] +
      ' · ' +
      treatments[spec.arm] +
      (spec.frequency
        ? ' · ' + spec.frequency.toFixed(2) + ' Hz · 相位 ' + spec.initial.toFixed(3) + ' rad'
        : '') +
      ' · 侧别 ' +
      (spec.side === 1 ? '+1' : '−1'),
  )
}
function reset() {
  if (!stage || !client) return
  if (drag !== null) {
    cancelAnimationFrame(drag)
    drag = null
  }
  epoch++
  current = null
  freeze()
  sync()
  stage.set({ ...spec, boxes: [] })
  for (const m of meters) {
    m.value.textContent = '—'
    if (m.fill) m.fill.style.transform = 'scaleX(0)'
  }
  for (const event of actions) $(event).querySelector('b').textContent = '—'
  put('time', '0.0000 s')
  put('total', '0.00 nL')
  put('play', '启动')
  $('seek').value = 0
  $('seek').max = 0
  status('正在准备关节和气流…')
  send({ reset: spec, active: !document.hidden, speed: Number($('speed').value) })
}
function show(m) {
  current = m
  const a = m.body,
    p = m.frame.flies[0].pose
  stage.draw(m.frame, 0)
  for (const meter of meters) {
    const x = meter.variable(a, p, m.neuralTime)
    const v =
      typeof x === 'string' ? x : x > 0 && x < 0.01 ? (x < 0.001 ? '<.001' : x.toFixed(3)) : display(x)
    if (meter.value.textContent === v) continue
    meter.value.textContent = v
    if (meter.fill) meter.fill.style.transform = 'scaleX(' + Math.min(1, Math.max(0, x ?? 0)) + ')'
  }
  put('time', (m.position / 2000).toFixed(4) + ' s')
  put('total', a.swallowed.toFixed(2) + ' nL')
  for (const e of actions) {
    const val = m.book[e],
      btn = $(e)
    btn.disabled = val == null
    btn.querySelector('b').textContent = val == null ? '—' : (val * 0.01).toFixed(2) + ' s'
    btn.title = val == null ? '当前已计算时段未出现' : '跳到相应的 10 ms 读数'
  }
  put(
    'play',
    m.playing ? '暂停' : m.done ? '重播' : m.position < m.end ? '播放' : m.position ? '继续' : '启动',
  )
  $('play').disabled = $('export').disabled = false
  $('seek').max = m.end
  $('seek').value = m.position
  $('seek').disabled = !m.end
  $('next').disabled = m.done
  $('prev').disabled = !m.position
  const msg =
    m.position === 0
      ? '从初态出发'
      : m.done
        ? '已算完 6.4 秒'
        : m.position < m.end
          ? '回看'
          : m.playing
            ? '实时计算'
            : '暂停'
  const sensor =
    m.neuralTime === 0
      ? '首步前'
      : a.touch
        ? '屏障接触'
        : a.contact
          ? '唇瓣触液'
          : a.brace
            ? '足部承重'
            : '离地'
  const label = m.position % substeps ? ' · 神经 ' + m.neuralTime.toFixed(2) + ' s' : ''
  status((stage.webgl ? '' : '俯视 · ') + spec.seed + ' · ' + msg + ' · ' + sensor + label)
}
function step(d, fine = false) {
  if (!current) return
  send({ step: d * (fine || $('fine').checked ? 1 : substeps) })
}
function toggle() {
  if (current) send({ play: !current.playing })
}
function followFly(b) {
  if (!stage) return
  follow = b
  stage.focus(b)
  put('focus', b ? '全景' : '跟随')
}
function menu(id) {
  if (!spec) return
  send({ play: false })
  if (id === 'configure') for (const k of ['seed', 'phase', 'side']) $(k).value = String(spec[k])
  $(id).showModal()
}
for (const e of actions)
  $(e).onclick = () => {
    if (current?.book[e] != null) send({ seek: current.book[e] * 20 })
  }
$('form').onchange = reset
$('arm').onchange = reset
$('settings').onclick = () => menu('configure')
$('configure').addEventListener('close', () => {
  if ($('configure').returnValue === 'apply') reset()
  else if (spec) for (const k of ['seed', 'phase', 'side']) $(k).value = String(spec[k])
  $('configure').returnValue = ''
})
$('more').onclick = () => menu('guide')
$('close').onclick = () => $('guide').close()
$('play').onclick = toggle
$('prev').onclick = () => step(-1)
$('next').onclick = () => step(1)
$('speed').onchange = () => send({ speed: Number($('speed').value) })
$('reset').onclick = reset
$('focus').onclick = () => followFly(!follow)
$('home').onclick = () => followFly(false)
$('plus').onclick = () => stage?.zoomBy(1.25)
$('minus').onclick = () => stage?.zoomBy(0.8)
$('seek').oninput = () => {
  const to = $('seek').valueAsNumber
  if (drag !== null) cancelAnimationFrame(drag)
  drag = requestAnimationFrame(() => {
    send({ seek: to })
    drag = null
  })
}
document.addEventListener('visibilitychange', () => send({ active: !document.hidden }))
document.addEventListener('keydown', (e) => {
  if (
    !current ||
    e.ctrlKey ||
    (e.shiftKey && e.code === 'Space') ||
    e.metaKey ||
    e.altKey ||
    $('guide').open ||
    $('configure').open ||
    e.target.tagName === 'SELECT'
  )
    return
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    step(e.key === 'ArrowRight' ? 1 : -1, e.shiftKey)
  } else if (e.code === 'Space' && e.target.type !== 'checkbox') {
    e.preventDefault()
    if (!e.repeat) toggle()
  }
})
$('export').onclick = () => {
  if (!current) return
  const f = current.frame
  const doc = {
    condition: spec,
    measurementSeconds: current.neuralTime,
    poseSeconds: current.position / 2000,
    body: current.body,
    eventsIn10msSteps: current.events,
    food: f.food,
    boxes: f.boxes,
    pose: { ...f.flies[0].pose, qpos: [...f.flies[0].pose.qpos] },
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'wall-' + spec.seed + '-' + current.position + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
async function unpack(encoded) {
  const buf = Uint8Array.from(atob(encoded), (x) => x.charCodeAt(0))
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
async function init() {
  freeze()
  sync()
  if (location.protocol === 'file:')
    throw Error('请通过 GitHub Pages 或本地 HTTP 服务打开，页面需要载入物理引擎。')
  const { assets } = window
  const [mesh, lod] = await Promise.all([unpack(assets.mesh), unpack(assets.lod)])
  stage = viewer($('view'), mesh, lod, assets, true)
  client = new Worker('./lab/obstacle.js?v=WORKER_VERSION', { type: 'module' })
  client.onmessage = ({ data: m }) => {
    if (m.epoch !== epoch) return
    if (m.error) {
      fail(m.error)
      return
    }
    show(m)
    if (m.waiting) requestAnimationFrame(() => client.postMessage({ epoch: m.epoch, ack: m.waiting }))
  }
  client.onerror = (e) => fail(e.message || '物理引擎加载失败，请刷新')
  $('reset').disabled = false
  reset()
}
init().catch((e) => fail(e.message))
