import { viewer } from './view.mjs'
const $ = (id) => document.getElementById(id)
const t = (id, value) => {
  if ($(id).textContent !== value) $(id).textContent = value
}
const unpack = async (str) =>
  new Response(
    new Blob([Uint8Array.from(atob(str), (x) => x.charCodeAt(0))])
      .stream()
      .pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
const link = new URL(location.href)
let stage,
  client,
  epoch = 0,
  series,
  follow = false,
  body = 0,
  spec,
  all,
  revision
const conditions = {
  normal: '正常',
  shared: '双蝇',
  noFood: '无食',
  noWater: '无独立水',
  sweetOnly: '无热量甜液',
}
const loss = { energy: '能量耗尽', water: '失水', heat: '热损伤' }
const events = { shadow: '阴影', move: '移位', dust: '落尘', remove: '撤去食源' }
const meters = { body: [], nerves: [] },
  labels = { body: [], nerves: [] }
function add(id, group, title, names, color, open = true) {
  const d = document.createElement('details'),
    head = document.createElement('summary')
  d.open = open
  head.textContent = title
  d.append(head)
  for (const name of names) {
    const row = document.createElement('div'),
      label = document.createElement('span'),
      meter = document.createElement('div'),
      bar = document.createElement('i'),
      number = document.createElement('b')
    row.className = 'reading'
    label.textContent = name
    meter.className = 'meter'
    bar.style.backgroundColor = color
    meter.append(bar)
    row.append(label, meter, number)
    d.append(row)
    meters[group].push({ number, bar })
    labels[group].push(name)
  }
  $(id).append(d)
}
function keyRows(id, rows) {
  const values = []
  for (const [i, name] of rows.entries()) {
    const q = document.createElement('div'),
      k = document.createElement('span'),
      v = document.createElement('b')
    k.textContent = name
    q.className = 'stat'
    if (id === 'stocks') q.style.setProperty('--drop', ['#c8853e', '#ac5934', '#377eab'][i])
    q.append(k, v)
    $(id).append(q)
    values.push(v)
  }
  return (all) =>
    values.forEach((v, i) => {
      if (v.textContent !== all[i]) v.textContent = all[i]
    })
}
add('tissue', 'body', '身体储备', ['可用能量', '体水'], '#298865')
add('tissue', 'body', '内分泌', ['胰岛素样', 'AKH', '酪胺', 'ITP', 'DH31'], '#af662e')
add('tissue', 'body', '内感受', ['嗉囊负荷', '睡眠压力', '运动能力'], '#5a7f92')
add('currents', 'nerves', '动机与唤醒', ['饥饿', '渴感', 'NPFR', '唤醒'], '#755ba7')
add(
  'currents',
  'nerves',
  '味觉与口器',
  ['足部水感', '甜味', '唇瓣接触', '摄食运动池', '伸吻', '咽泵', '吞咽驱动'],
  '#197d8e',
)
add('currents', 'nerves', '步行与飞行', ['左转驱动', '右转驱动', 'MDN 退行', '飞行持续', '警觉'], '#b36e2f')
add('currents', 'nerves', '着陆与起飞', ['DNa10', '着陆下行', '卸载传入', 'OA 启动池'], '#82528c', false)
const airInputs = keyRows('airInputs', [
  'Tm9 暗响应',
  '触角偏转 · 左右',
  '竖直气动力',
  '竖直速度',
  '足端承重',
  '复飞',
])
const groundInputs = keyRows('groundInputs', ['躯体上托', '最高增力', '尾流相对量'])
const budget = keyRows('costs', ['已耗能', '口腔留存', '总摄入水', '胸部温度'])
const supplies = keyRows('stocks', ['糖液 1', '糖液 2', '独立水'])
const motion = keyRows('motion', ['高度', '地面速度', '翼频', '飞行次数', '碰撞', '休息累计'])
const pad = (n) => String(n).padStart(2, '0')
function clock(ms) {
  const s = Math.floor(ms / 1000)
  return (
    [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(pad).join(':') +
    '.' +
    pad(Math.floor((ms % 1000) / 10))
  )
}
function tiny(n) {
  return n === 0 ? '0' : n < 0.001 ? '<0.001' : n.toFixed(3)
}
function refresh() {
  if (!series) return
  const { frame: f, run, first, end } = series
  const a = f.flies[body]
  stage.draw(f, body)
  for (const [k, widgets] of Object.entries(meters)) {
    for (const [j, { number, bar }] of widgets.entries()) {
      const x = a[k][j],
        value = x == null ? '—' : x.toFixed(2)
      if (number.textContent === value) continue
      number.textContent = value
      bar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, x ?? 0)) + ')'
    }
  }
  budget([
    a.spent.toFixed(3) + ' J',
    tiny(a.mouthNL) + ' nL',
    a.fluidIn.toFixed(2) + ' nL',
    a.temperature.toFixed(1) + ' °C',
  ])
  const flight = a.flight
  if (spec.trial || spec.control === 'pressureLife') {
    airInputs([
      flight.tm9 === null ? '—' : flight.tm9.toFixed(3),
      flight.wind ? flight.wind.map((x) => x.toFixed(2)).join(' / ') : '—',
      flight.force.toFixed(2) + ' µN',
      flight.vz.toFixed(1) + ' mm/s',
      flight.stance ? '有' : '无',
      String(a.repeat),
    ])
    const g = flight.ground
    if (g) groundInputs([g.support.toFixed(3) + ' µN', g.maximum.toFixed(3) + ' µN', g.induced.toFixed(3)])
  }
  if (!spec.trial) supplies(f.food.map((z) => (z.initial ? z.stock.toFixed(1) : '移除')))
  motion([
    a.pose.z.toFixed(2) + ' mm',
    a.speed.toFixed(1) + ' mm/s',
    Math.round(a.wingHz) + ' Hz',
    String(a.flights),
    String(a.collisions),
    (a.asleep / 60).toFixed(1) + ' min',
  ])
  if (spec.trial) {
    t('meal', flight.extension.toFixed(3))
    t('drink', String(flight.contacts))
    t('draw', String(flight.slowed))
    t('swallow', String(flight.both))
  } else {
    t('meal', a.meals + ' 轮 · ' + a.food.toFixed(2) + ' nL')
    t('drink', a.drinks + ' 轮 · ' + a.water.toFixed(2) + ' nL')
    t('draw', tiny(a.draw) + ' nL')
    t('swallow', tiny(a.sipFood + a.sipWater) + ' nL')
  }
  t('clock', clock(f.ms))
  t(
    'sun',
    (f.light > 0.1 ? '光期' : '暗期') +
      ' · ' +
      (spec.trial ? spec.condition.seconds + ' 秒试验' : f.ms < 86400000 ? '第 1 天' : '第 2 天'),
  )
  t('weather', f.temperature.toFixed(1) + ' °C · ' + f.humidity.toFixed(0) + '% RH')
  $('weather').title =
    '空气密度 ' +
    (f.rho ?? 0).toFixed(3) +
    ' kg/m³ · 风速分量 ' +
    f.wind.map((k) => (k ?? 0).toFixed(2)).join(' / ') +
    ' mm/s'
  t('frame', '第 ' + f.tick + ' 步 · ' + f.dt + ' ms')
  const what = spec.events[f.events - 1]
  const info = a.reason
    ? loss[a.reason]
    : f.done
      ? spec.trial
        ? '完成 ' + spec.condition.seconds + ' 秒'
        : '完成 48 小时'
      : f.shadow
        ? '阴影'
        : what && f.ms * 0.001 < what.at + 5
          ? events[what.type]
          : f.tick === 0
            ? spec.trial
              ? spec.family
                ? '近地力 · 复测初态'
                : '明暗试验 · 开发初态'
              : '从登记初态开始'
            : a.draw > 1e-9
              ? '触唇 · 已抽入'
              : a.sipFood + a.sipWater > 1e-9
                ? '口腔液体进入消化道'
                : a.nerves[6] > 0
                  ? '唇瓣触液'
                  : a.nerves[4] > 0
                    ? '足部触水'
                    : a.active
                      ? '飞行中'
                      : a.pose.z > 0.1
                        ? '已离地'
                        : a.speed > 0.5
                          ? '地面移动'
                          : '地面 · 低速'
  $('frameLabel').dataset.state = a.reason || f.shadow ? 'alert' : ''
  t('frameLabel', (stage.webgl ? '' : '俯视 · ') + (f.tick === end ? '' : '回看 · ') + info)
  $('seek').min = first
  $('seek').max = end
  $('seek').value = f.tick
  $('seek').disabled = end === first
  for (const id of ['prev', 'next', 'end', 'start', 'restart', 'export']) $(id).disabled = false
  $('prev').disabled = f.tick === first
  $('next').disabled = f.done
  $('end').disabled = f.tick === end
  $('start').disabled = f.done
  t('start', run ? '暂停' : f.done ? '结束' : f.tick === 0 ? '启动' : end > f.tick ? '播放' : '继续')
}
function send(x) {
  client?.postMessage({ epoch, ...x })
}
function fail(e) {
  series = null
  t('frameLabel', '停止 · ' + String(e).slice(0, 102))
  $('frameLabel').dataset.state = 'alert'
  for (const k of ['start', 'export', 'next', 'end', 'prev', 'seek']) $(k).disabled = true
  $('restart').disabled = !spec
}
function updateLink() {
  link.searchParams.set('run', spec.id)
  link.searchParams.set('fly', body)
  if (location.protocol !== 'file:') history.replaceState({}, '', link)
  t('record', spec.trial || spec.control === 'pressureLife' ? '试验记录 ↗' : '生存记录 ↗')
  $('record').href = spec.batch
    ? 'life.html?run=' + spec.id + '&fly=' + body
    : spec.family
      ? 'https://github.com/MegaGimen/Cyber-Fruitfly/tree/main/results/night/floor1'
      : spec.control === 'pressureLife'
        ? 'https://github.com/MegaGimen/Cyber-Fruitfly/blob/main/night/VALIDATION.md'
        : spec.trial
          ? 'https://github.com/MegaGimen/Cyber-Fruitfly/blob/main/results/night/sensory.md'
          : 'life.html?run=' + spec.id + '&fly=' + body
  t(
    'identity',
    '场次 ' + spec.id + ' · 种子 ' + spec.seed + ' · 模型 ' + (spec.variant ?? revision.slice(0, 12)),
  )
}
function reset(preferred = 0) {
  series = null
  epoch++
  const group = $('scene').value
  spec = all.find((v) => v.id === group)
  if (spec.family) spec = all.find((v) => v.family === group && v.order === Number($('release').value))
  $('pressureChoice').hidden = !spec.family
  $('release').title = '种子 ' + spec.seed
  const pressure = spec.family || spec.control === 'pressureLife'
  $('groundInputs').hidden = !pressure
  $('airPanel').open = !!spec.trial
  if (spec.family) $('pressureChoice').after($('airPanel'))
  else $('stockPanel').before($('airPanel'))
  if (spec.family) $('physiology').scrollTop = 0
  body = spec.flies > 1 && preferred === 1 ? 1 : 0
  $('animal').hidden = spec.flies === 1
  $('animal').value = String(body)
  updateLink()
  for (const k of ['start', 'export', 'next', 'end', 'prev', 'seek']) $(k).disabled = true
  t('frameLabel', '准备中…')
  $('stockPanel').hidden = !!spec.trial
  $('airPanel').hidden = !spec.trial && !pressure
  const lab = spec.trial ? ['伸足', '接地', '减速', '伸足且减速'] : ['取食', '饮水', '本步抽入', '吞咽']
  lab.forEach((s, i) => t('lab' + i, s))
  stage.set(spec)
  send({ reset: spec.id, rate: Number($('speed').value), visible: !document.hidden })
}
function followFly(on) {
  follow = on
  t('track', on ? '全室' : '跟随')
  stage.focus(on)
}
function step(n) {
  if (series) send({ step: n })
}
function toggle() {
  if (series && !series.frame.done) send({ run: !series.run })
}
async function init() {
  const assets = window.assets
  const [mesh, lod, bytes] = await Promise.all([assets.mesh, assets.lod, assets.worker].map(unpack))
  stage = viewer($('view'), mesh, lod, assets)
  const path = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }))
  client = new Worker(path)
  client.onerror = (e) => fail(e.message)
  client.onmessage = ({ data: m }) => {
    if (m.configurations) {
      all = [...m.configurations, ...m.flights, ...m.rooms, ...m.spanning, ...m.paired]
      revision = m.fate
      $('scene').replaceChildren()
      for (const [control, label] of Object.entries(conditions)) {
        const group = document.createElement('optgroup')
        group.label = label
        for (const p of all.filter((v) => v.control === control)) {
          const [i, k] = p.id.split('-')
          group.append(new Option('场地 ' + i + ' · ' + label + ' ' + k, p.id))
        }
        $('scene').append(group)
      }
      const group = document.createElement('optgroup')
      group.label = '明暗飞行 · 75 秒'
      for (const p of m.flights) group.append(new Option(p.label, p.id))
      $('scene').prepend(group)
      for (const [label, items] of [
        ['第三批 · 湿度和咽部水味', m.paired.filter((p) => p.batch === 'third')],
        ['第二批 · 生存与飞行', m.paired.filter((p) => p.batch === 'second')],
        ['起飞处 AKHR 加项减半', m.paired.filter((p) => p.batch === 'probe')],
        ['近地力 · 两昼夜', m.spanning],
        ['近地力 · 飞行复测', m.rooms.filter((v) => v.order === 0)],
      ]) {
        const g = document.createElement('optgroup')
        g.label = label
        for (const p of items) g.append(new Option(p.label, p.id))
        $('scene').prepend(g)
      }
      for (let k = 0; k < 12; k++)
        $('release').append(
          new Option('初态 ' + (1 + Math.floor(k / 2)) + (k % 2 ? ' · 阵风' : ' · 静风'), String(k)),
        )
      const id = link.searchParams.get('run')
      const option = all.find((x) => x.id === id)
      $('release').value = String(option?.order ?? 0)
      $('scene').value = option?.family ?? option?.id ?? '1-01-normal'
      $('scene').disabled = false
      reset(Number(link.searchParams.get('fly')))
      URL.revokeObjectURL(path)
      return
    }
    if (m.epoch !== epoch) return
    if (m.error) {
      fail(m.error)
      return
    }
    series = m
    refresh()
    if (m.ticket) requestAnimationFrame(() => client.postMessage({ epoch: m.epoch, consumed: m.ticket }))
  }
  $('scene').onchange = () => reset()
  $('release').onchange = () => reset()
  $('animal').onchange = (e) => {
    body = Number(e.target.value)
    updateLink()
    refresh()
  }
  $('start').onclick = toggle
  $('speed').onchange = (e) => send({ rate: Number(e.target.value) })
  $('restart').onclick = () => reset(body)
  $('seek').oninput = (e) => send({ seek: Number(e.target.value) })
  $('end').onclick = () => series && send({ seek: series.end })
  $('prev').onclick = () => step(-1)
  $('next').onclick = () => step(1)
  $('zoomin').onclick = () => stage.zoomBy(1.25)
  $('zoomout').onclick = () => stage.zoomBy(0.8)
  $('homeCam').onclick = () => followFly(false)
  $('track').onclick = () => followFly(!follow)
  $('help').onclick = () => {
    send({ run: false })
    $('info').showModal()
  }
  $('close').onclick = () => $('info').close()
  $('export').onclick = () => {
    if (!series) return
    const raw = {
      revision,
      flightVariant: spec.variant,
      spec,
      selected: body,
      historical: series.frame.tick !== series.end,
      columns: labels,
      frame: series.frame,
    }
    const file = URL.createObjectURL(
      new Blob([JSON.stringify(raw, (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v), 2)], {
        type: 'application/json',
      }),
    )
    const a = document.createElement('a')
    a.href = file
    a.download = spec.id + '-' + series.frame.tick + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(file), 1500)
  }
  document.addEventListener('visibilitychange', () => send({ visible: !document.hidden }))
  window.addEventListener('pagehide', () => send({ visible: false }))
  window.addEventListener('pageshow', () => send({ visible: !document.hidden }))
  window.addEventListener('keydown', (e) => {
    if (!series || $('info').open || e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === 'SELECT')
      return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      step(e.key === 'ArrowRight' ? 1 : -1)
    }
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
      e.preventDefault()
      toggle()
    }
  })
}
init().catch((e) => fail(e.message))
