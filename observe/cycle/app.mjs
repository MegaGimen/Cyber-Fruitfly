const $ = (k) => document.getElementById(k)
const item = (tag, parent, txt = '') => {
  const v = document.createElement(tag)
  v.textContent = txt
  parent.append(v)
  return v
}
const { sin, cos, max, min, hypot } = Math
const path = new URL(location.href)
const registry = new Map(window.cycles.map((q) => [q.id, q]))
const dataLink = 'https://github.com/MegaGimen/Cyber-Fruitfly/blob/main/results/reproduction/'
const colors = ['#b1672c', '#177863', '#79589e']
let selected,
  info,
  series,
  fields,
  events = [],
  cursor = 0,
  now = 0,
  token = 0,
  play = false,
  origin = 0,
  job,
  long,
  zoom = false
function clock(n) {
  const p = (x) => String(x).padStart(2, '0'),
    cs = Math.round(n * 100)
  return p(Math.floor(cs / 6000)) + ':' + p(Math.floor(cs / 100) % 60) + '.' + p(cs % 100)
}
function update(id, value) {
  const target = $(id)
  if (target.textContent !== value) target.textContent = value
}
const numbers = ['连续接合信号', '转入精子', '已储存', '受精消耗', '子宫', '外界卵'].map((label) =>
  item('b', item('span', $('ledger'), label)),
)
const signals = []
function group(id, title, color, labels) {
  const panel = $(id)
  if (!panel.children.length) item('h2', panel, id === 'organs' ? '身体与激素' : '神经活动')
  item('h3', panel, title)
  for (const [key, tag] of Object.entries(labels)) {
    const row = item('div', panel)
    row.className = 'meter'
    row.style.setProperty('--fg', color)
    item('span', row, tag)
    const bar = item('em', item('i', row))
    const val = item('b', row)
    signals.push({ key, val, bar, row })
  }
}
group('organs', '雄蝇', colors[0], { energy1: '能量', water1: '体水', CaMKII: 'CaMKII', cAMP: 'cAMP' })
group('organs', '雌蝇', colors[1], {
  energy2: '能量',
  water2: '体水',
  SP: '性肽响应',
  ovulin: 'Ovulin',
  OA: '章鱼胺',
  Lgr3: 'Lgr3',
})
group('organs', '生殖道', colors[2], {
  load: '子宫负荷',
  indent: '压入深度',
  expulsion: '排出量表',
  penetration: '累计推进',
})
group('neural', '雄蝇 · MaleCNS / MANC', colors[0], {
  P1: 'P1',
  aSP22: 'aSP22',
  crz: 'Crz',
  ssft: '输精驱动',
  CDN: 'CDN',
  localGaba: '局部抑制',
  release: '松开驱动',
})
group('neural', '雌蝇 · BANC', colors[1], {
  vpoEN: 'vpoEN',
  spsn: 'SPSN',
  sag: 'SAG',
  pC1: 'pC1',
  oviIN: 'oviIN',
  oviDN: 'oviDN',
  CMU_L: '左 CMU',
  CMU_R: '右 CMU',
})
const plots = []
function charts() {
  const pad = $('plots')
  pad.replaceChildren()
  plots.length = 0
  for (const [key, name, color, factor] of [
    ['seal', '接合', colors[0], 1],
    ['sperm', '已转入', colors[0], 4000],
    ['stored', '已储存', colors[1], 1000],
    ['load', '子宫负荷', colors[2], 1],
  ]) {
    const row = item('div', pad)
    row.className = 'line'
    item('span', row, name)
    const points = series
      .map(
        (p) =>
          ((p[0] / selected.duration) * 500).toFixed(2) +
          ',' +
          (26 - 24 * min(1, p[fields[key]] / factor)).toFixed(2),
      )
      .join(' ')
    row.insertAdjacentHTML(
      'beforeend',
      '<svg viewBox="0 0 500 28" preserveAspectRatio="none" aria-label="' +
        name +
        '时程"><polyline fill="none" stroke="' +
        color +
        '" stroke-width="1.8" vector-effect="non-scaling-stroke" points="' +
        points +
        '"/><line y1="0" y2="28" stroke="#18332d" stroke-width="1.7" vector-effect="non-scaling-stroke"/></svg>',
    )
    const svg = row.querySelector('svg')
    plots.push(svg.querySelector('line'))
    svg.addEventListener('click', (e) => {
      const box = svg.getBoundingClientRect()
      jump(((e.clientX - box.left) / box.width) * selected.duration)
    })
  }
}
function frameMap(p) {
  const map = $('map')
  const a = { x: p.x1, y: -p.y1, yaw: p.yaw1 },
    b = { x: p.x2, y: -p.y2, yaw: p.yaw2 }
  const d = hypot(a.x - b.x, a.y - b.y, p.z1 - p.z2)
  const range = zoom ? min(54, max(5, d * 0.95)) : 54
  const x = zoom ? (a.x + b.x) / 2 : 0,
    y = zoom ? (a.y + b.y) / 2 : 0
  const r = max(0.78, range * 0.035)
  map.setAttribute('viewBox', [x - range, y - range * 0.63, 2 * range, 1.26 * range].join(' '))
  let marks =
    '<rect x="-52" y="-32" width="104" height="64" stroke="#b7cabd" fill="#ebf2e8" stroke-width=".32"/>'
  if (!zoom)
    for (let k = -50; k <= 50; k += 10) {
      for (let j = -30; j <= 30; j += 10)
        marks += '<circle cx="' + k + '" cy="' + j + '" r=".22" fill="#bdcfbf"/>'
    }
  for (const [i, z] of [a, b].entries()) {
    marks +=
      '<circle cx="' + z.x + '" cy="' + z.y + '" r="' + r + '" opacity=".88" fill="' + colors[i] + '"/>'
    marks +=
      '<line x1="' +
      z.x +
      '" y1="' +
      z.y +
      '" x2="' +
      (z.x + 1.8 * r * cos(z.yaw)) +
      '" y2="' +
      (z.y - 1.8 * r * sin(z.yaw)) +
      '" stroke="' +
      colors[i] +
      '" stroke-width="' +
      0.32 * r +
      '" stroke-linecap="round"/>'
  }
  for (const e of info.eggs.slice(0, p.eggs)) {
    marks +=
      '<circle cx="' +
      e.x +
      '" cy="' +
      -e.y +
      '" r="' +
      max(0.27, 0.64 * r) +
      '" stroke="white" stroke-width="' +
      0.18 * r +
      '" fill="' +
      colors[2] +
      '"/>'
  }
  map.innerHTML = marks
  update('gap', '间距 ' + d.toFixed(2) + ' mm')
  update('point', '高度 ' + p.z1.toFixed(1) + ' / ' + p.z2.toFixed(1) + ' mm')
}
function lower(time) {
  let l = 0,
    h = series.length - 1
  while (l < h) {
    const k = (l + h) >> 1
    if (series[k][0] < time - 1e-8) l = k + 1
    else h = k
  }
  return l
}
function draw(k, note = '') {
  cursor = max(0, min(k, series.length - 1))
  const s = series[cursor],
    p = Object.fromEntries(info.columns.map((name, i) => [name, s[i]]))
  const fertilized = p.used - info.eggs.slice(0, p.eggs).filter((e) => e.fertilized).length
  const list = [
    p.seal.toFixed(2),
    p.sperm,
    p.stored,
    p.used,
    p.uterus ? (fertilized ? '受精卵' : '有卵') : '空',
    p.eggs,
  ]
  list.forEach((d, k) => (numbers[k].textContent = String(d)))
  update('current', clock(p.time))
  update('num', cursor + 1 + ' / ' + series.length)
  update('detail', note || '共 ' + (selected.duration / 60).toFixed(1) + ' 分钟')
  $('seek').value = p.time
  $('prev').disabled = cursor === 0
  $('next').disabled = cursor === series.length - 1
  for (const { key, bar, val, row } of signals) {
    const x = p[key]
    row.hidden = x == null
    row.style.display = x == null ? 'none' : ''
    if (x == null) continue
    const v = x.toFixed(2)
    if (v !== val.textContent) {
      val.textContent = v
      bar.style.transform = 'scaleX(' + min(1, max(0, x)) + ')'
    }
  }
  for (const node of plots) {
    const x = (500 * p.time) / selected.duration
    node.setAttribute('x1', x)
    node.setAttribute('x2', x)
  }
  for (const { button, index } of events) {
    button.className = index === cursor ? 'selected' : index < cursor ? 'past' : ''
    button.setAttribute('aria-current', String(index === cursor))
  }
  frameMap(p)
  clearTimeout(long)
  long = setTimeout(() => {
    path.searchParams.set('run', selected.id)
    path.searchParams.set('s', p.time)
    history.replaceState({}, '', path)
  }, 190)
}
function pause() {
  cancelAnimationFrame(job)
  play = false
  update('play', series && cursor === series.length - 1 ? '重播' : '播放')
}
function jump(seconds, tag = '') {
  pause()
  const at = lower(max(0, min(selected.duration, seconds)))
  draw(at, tag)
  now = series[at][0]
  update('play', at === series.length - 1 ? '重播' : '播放')
}
function single(i) {
  pause()
  draw(cursor + i)
  now = series[cursor][0]
  pause()
}
function step(stamp) {
  if (!play) return
  now = min(selected.duration, now + min(0.18, (stamp - origin) / 1000) * Number($('rate').value))
  origin = stamp
  let i = lower(now)
  if (i > 0 && series[i][0] > now) i--
  if (i !== cursor) draw(i)
  if (now >= selected.duration) {
    pause()
    return
  }
  job = requestAnimationFrame(step)
}
function toggle() {
  if (play) {
    pause()
    return
  }
  if (cursor === series.length - 1) jump(0)
  origin = performance.now()
  play = true
  update('play', '暂停')
  job = requestAnimationFrame(step)
}
async function openTrial(key, when = 0) {
  pause()
  clearTimeout(long)
  const version = ++token
  const choice = registry.get(key) ?? window.cycles[0]
  document.querySelector('main').hidden = true
  $('status').hidden = false
  update('status', '正在载入记录…')
  try {
    const req = await fetch('cycle/' + choice.id + '.json?v=' + choice.hash.slice(0, 12))
    if (!req.ok) throw Error('读取失败 ' + req.status)
    const raw = await req.json()
    if (version !== token) return
    if (
      raw.id !== choice.id ||
      raw.history.length !== choice.samples ||
      raw.history.at(-1)[0] !== choice.duration
    )
      throw Error('版本或记录长度不一致')
    selected = choice
    info = raw
    series = info.history
    fields = Object.fromEntries(info.columns.map((k, i) => [k, i]))
    $('trial').value = choice.id
    $('seek').max = choice.duration
    const list = $('times')
    list.replaceChildren()
    events = info.events.map(([time, name]) => {
      const button = item('button', list, name)
      const index = lower(time)
      item('b', button, clock(time))
      button.onclick = () => {
        jump(time, name + ' · ' + clock(time))
        if ($('ledger').getBoundingClientRect().top < 0) window.scrollTo(0, 0)
      }
      return { button, index }
    })
    const isOld = choice.id === 'continuous-develop-intact'
    const scene = choice.id.includes('probe') ? 'probe' : choice.id.includes('heldA') ? 'heldA' : 'encounter'
    const cut = isOld
      ? 'original'
      : choice.id.endsWith('separate')
        ? 'separate'
        : choice.id.endsWith('mid')
          ? 'mid'
          : 'intact'
    $('live').href = 'pair.html?scene=' + scene + '&cut=' + cut + '&seed=' + choice.seed
    $('raw').href = dataLink + choice.id + '.json'
    update(
      'identity',
      '种子 ' + choice.seed + ' · 计算版本 ' + choice.model.slice(0, 12) + ' · 文件 SHA-256 ' + choice.hash,
    )
    update(
      'summary',
      '末帧共转入 ' +
        choice.received +
        ' 个模型精子，消耗 ' +
        choice.used +
        ' 个。外界有 ' +
        choice.eggs +
        ' 枚卵，其中 ' +
        choice.fertile +
        ' 枚受精。' +
        (choice.closed ? '结束时仍保持接合。' : '结束时没有接合。'),
    )
    charts()
    jump(Number.isFinite(when) ? when : 0)
    document.querySelector('main').hidden = false
    $('status').hidden = true
  } catch (e) {
    if (version === token) update('status', '无法载入本次试验 · ' + e.message)
  }
}
for (const q of window.cycles) $('trial').append(new Option(q.title + ' · ' + q.seed, q.id))
$('trial').onchange = (e) => {
  e.target.blur()
  openTrial(e.target.value)
}
$('prev').onclick = () => single(-1)
$('next').onclick = () => single(1)
$('seek').oninput = (e) => jump(Number(e.target.value))
$('play').onclick = toggle
$('closer').onclick = () => {
  zoom = !zoom
  update('closer', zoom ? '全景' : '放大接触点')
  draw(cursor)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
window.addEventListener('keydown', (e) => {
  if (
    !series ||
    $('status').hidden === false ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.target.tagName === 'SELECT'
  )
    return
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    single(e.key === 'ArrowRight' ? 1 : -1)
  }
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
    e.preventDefault()
    toggle()
  }
})
openTrial(path.searchParams.get('run'), Number(path.searchParams.get('s')))
