// The exported page reads measured samples only. Never run the live
// controls, advance a world or interpolate a position in this page.
const $ = (q) => document.getElementById(q)
const { min, max, round, abs } = Math
const colors = {
  e: '#08705b',
  w: '#2877aa',
  ak: '#a04c27',
  i: '#316aa0',
  itp: '#8967a4',
  hunger: '#a26619',
  mn: '#a24d7b',
  NPFR: '#0b807e',
  food: '#b5681c',
  water: '#277bab',
}
const names = {
  e: '能量',
  w: '体水',
  ak: 'AKH',
  i: '胰岛素样',
  itp: 'ITP',
  hunger: '饥饿',
  mn: '口器驱动',
  NPFR: '求水增益',
}
const labels = {
  normal: '正常供给',
  noFood: '无食物',
  noWater: '无独立水源',
  sweetOnly: '甜液无热量',
  shared: '两只共处',
  development: '开发预试',
  pressure: '近地力补测',
  room: '扩大房间',
  antenna: '触角接触补测',
  half: '起飞处 AKHR 加项减半',
  follow: '触觉诊断 3-01',
}
const death = { water: '失水死亡', energy: '能量耗尽', heat: '热损伤' }
const runs = manifest.records
const byID = new Map(runs.map((x) => [x.id, x]))
const url = new URL(location.href)
const chosen = byID.get(url.searchParams.get('run')) ?? byID.get(manifest.default)
const order = [
  'normal',
  'noFood',
  'noWater',
  'sweetOnly',
  'shared',
  'pressure',
  'room',
  'antenna',
  'half',
  'follow',
  'development',
]
const core = order.slice(0, 5)
for (const group of core) {
  labels['v2-' + group] = '第二批 · ' + labels[group]
  labels['v3-' + group] = '第三批 · ' + labels[group]
}
order.splice(5, 0, ...core.map((k) => 'v2-' + k))
order.unshift(...core.map((k) => 'v3-' + k))
const trialName = (r) => {
  if (r.group === 'follow') return r.id === 'follow-0' ? '从零时加入' : '第 41 小时加入'
  if (/^v[23]-/.test(r.group)) return trialName({ ...r, id: r.id.slice(3), group: r.group.slice(3) })
  if (['pressure', 'room', 'antenna', 'half', 'follow'].includes(r.group))
    return '场地 ' + r.layout + ' · 第 12 只'
  if (r.group === 'development')
    return { '0d53399e': '局部湿度', a8a2a243: '分段唤醒', '918e5252': '早期整合' }[r.id.split('-').at(-1)]
  return '场地 ' + r.layout + (r.group === 'normal' ? ' · 第 ' + Number(r.id.split('-')[1]) + ' 只' : '')
}
const text = (id, value) => ($(id).textContent = value)
const numeric = (id, number, unit) => ($(id).innerHTML = number + '<small>' + unit + '</small>')
const pct = (v) => (100 * v).toFixed(1) + '%'
const pad = (n) => String(n).padStart(2, '0')
function clock(sec) {
  sec = round(sec)
  return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map(pad).join(':')
}
function firstAt(time) {
  let lo = 0,
    hi = data.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (data[mid].sec < time) lo = mid + 1
    else hi = mid
  }
  return lo
}
for (const group of order) {
  const children = runs.filter((r) => r.group === group)
  if (!children.length) continue
  const section = document.createElement('optgroup')
  section.label = labels[group]
  for (const r of children) section.append(new Option(labels[group] + ' · ' + trialName(r), r.id))
  $('run').append(section)
}
$('run').value = chosen.id
text(
  'cohort',
  '第一批 ' +
    manifest.count +
    '/42 · 第二批 ' +
    manifest.second.count +
    '/42 · 第三批 ' +
    manifest.third.count +
    '/42',
)
function matrix(title, groups) {
  const head = document.createElement('h3')
  head.textContent = title
  $('matrix').append(head)
  for (const g of groups) {
    const d = document.createElement('div')
    d.className = 'group'
    d.innerHTML =
      '<span>场地 ' +
      g.layout +
      '</span><div class="blocks">' +
      Array.from(
        { length: g.total },
        (_, i) => '<i class="' + (i < g.pass ? 'yes' : i < g.records ? 'no' : '') + '"></i>',
      ).join('') +
      '</div><span>' +
      g.pass +
      ' 通过 · ' +
      (10 - g.records) +
      ' 待验</span>'
    $('matrix').append(d)
  }
}
matrix('第一批 · 原始身体', manifest.groups)
matrix(
  '第二批 · 新布局和近地力',
  manifest.second.groups.map((g) => ({ ...g, total: 10, pass: g.pass_count })),
)
matrix(
  '第三批 · 镜像布局和感受器复验',
  manifest.third.groups.map((g) => ({ ...g, total: 10, pass: g.pass_count })),
)
const drawSpec = [
  ['mainplot', 'values', ['e', 'w']],
  ['hormoneplot', 'hormones', ['ak', 'i', 'itp']],
  ['nerveplot', 'neural', ['hunger', 'mn', 'NPFR']],
]
let trial = null,
  body = 0,
  raw = null,
  current = null,
  data = [],
  at = 0,
  end = 0,
  drawings = [],
  loadNumber = 0,
  abort = null
const element = (tag, attributes, inner = '') =>
  '<' +
  tag +
  ' ' +
  Object.entries(attributes)
    .map(([k, v]) => k + '="' + v + '"')
    .join(' ') +
  '>' +
  inner +
  '</' +
  tag +
  '>'
const svg = (width, height, inner) =>
  element('svg', { viewBox: '0 0 ' + width + ' ' + height, role: 'img' }, inner)
const line = (x1, y1, x2, y2, stroke, width = 1, extra = {}) =>
  element('line', { x1, x2, y1, y2, stroke, 'stroke-width': width, ...extra })
const circle = (cx, cy, r, fill, extra = {}) => element('circle', { cx, cy, r, fill, ...extra })
const rect = (x, y, width, height, fill, extra = {}) =>
  element('rect', { x, y, width, height, fill, ...extra })
const label = (x, y, value, attrs = {}) => element('text', { x, y, 'text-anchor': 'middle', ...attrs }, value)
function draw(id, lines = [], events = false) {
  const node = $(id),
    width = node.clientWidth,
    height = node.clientHeight
  if (!width || !height) return
  const x0 = 34,
    y0 = 6,
    x1 = width - 12,
    y1 = height - 20
  const X = (t) => x0 + ((x1 - x0) * t) / end,
    Y = (v) => y1 - (y1 - y0) * min(1, max(0, v))
  let str = ''
  if (events) {
    for (const [k, name] of ['food', 'water'].entries()) {
      const y = 7 + 12 * k
      str += label(x0 - 10, y + 3, k ? '水' : '食', { 'text-anchor': 'end' }) + line(x0, y, x1, y, '#dbe7df')
      for (const e of current.entries.filter((m) => m.kind === name)) {
        const start = X(e.at),
          stop = X(e.end)
        const title = element('title', {}, clock(e.at) + ' · ' + e.nl.toFixed(2) + ' nL')
        str += element(
          'rect',
          {
            x: start - 1.5,
            y: y - 4,
            width: max(3, stop - start + 2),
            height: 8,
            rx: 1.4,
            fill: colors[name],
            opacity: e.nl >= 1 ? 0.95 : 0.35,
          },
          title,
        )
      }
    }
  } else {
    // The stripes are derived from the measured light field. The
    // following sample marks the start of the next segment.
    let start = 0
    for (let i = 1; i < data.length; i++)
      if (data[i].light !== data[start].light || i === data.length - 1) {
        str += rect(
          X(data[start].sec),
          y0,
          X(data[i].sec) - X(data[start].sec),
          y1 - y0,
          data[start].light ? '#fbf6e8' : '#e7f0f4',
        )
        start = i
      }
    for (const n of [0, 0.5, 1]) {
      str += line(x0, Y(n), x1, Y(n), '#d5ded7', 0.8)
      str += label(x0 - 6, Y(n) + 4, lines.includes('e') ? n * 100 + '%' : String(n), {
        'text-anchor': 'end',
      })
    }
    const intervals = [0.5, 1, 2, 3, 4, 6, 8, 12, 24]
    const step = (intervals.find((i) => end / (i * 3600) <= (x1 - x0) / 52) ?? 24) * 3600
    for (let t = 0; t <= end; t += step) {
      const x = X(t)
      if (t > 0 && X(end) - x < 32 && end !== t) continue
      str += label(x, height - 4, t / 3600 + 'h') + line(x, y1, x, y1 + 3, '#98afa6')
    }
    for (const event of raw.events) {
      if (event.at >= end || !['move', 'remove', 'shadow'].includes(event.type)) continue
      str += line(X(event.at), y0, X(event.at), y1, '#adc0b9', 1, { 'stroke-dasharray': '2 4' })
    }
    for (const key of lines) {
      const path = data
        .map((f, j) => (j ? 'L' : 'M') + X(f.sec).toFixed(2) + ' ' + Y(f[key]).toFixed(2))
        .join('')
      str += element('path', {
        d: path,
        stroke: colors[key],
        'stroke-width': id === 'mainplot' ? 2.25 : 1.65,
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round',
        fill: 'none',
      })
    }
  }
  str += line(0, events ? 1 : y0, 0, events ? 24 : y1, '#1d4a48', 1, { class: 'cursor' })
  for (const k of lines)
    str += circle(0, 0, 3.4, colors[k], { 'data-k': k, stroke: '#fff', 'stroke-width': 1.5 })
  node.innerHTML = svg(width, height, str)
  drawings.push({
    X,
    Y,
    cursor: node.querySelector('.cursor'),
    dots: Array.from(node.querySelectorAll('circle')),
  })
  const move = (e) => {
    const px = e.clientX - node.getBoundingClientRect().left
    const t = max(0, min(end, ((px - x0) * end) / (x1 - x0)))
    const q = firstAt(t)
    select(q && abs(data[q - 1].sec - t) < abs(data[q].sec - t) ? q - 1 : q)
  }
  node.onpointerdown = (e) => {
    if (e.button !== 0) return
    node.setPointerCapture(e.pointerId)
    move(e)
  }
  node.onpointermove = (e) => {
    if (node.hasPointerCapture(e.pointerId)) move(e)
  }
}
function redraw() {
  if (!data.length || $('workspace').hidden) return
  drawings = []
  for (const [node, legend, keys] of drawSpec) {
    $(legend).innerHTML = keys
      .map(
        (k) =>
          '<span style="--mark:' + colors[k] + '"><i></i>' + names[k] + '<b id="v_' + k + '"></b></span>',
      )
      .join('')
    draw(node, keys)
  }
  draw('eventmarks', [], true)
  select(at)
}
function position(now) {
  const limits = raw.limits ?? { x: 52, y: 32 },
    u = Math.min(260 / limits.x, 160 / limits.y)
  const X = (x) => 260 + x * u,
    Y = (y) => 160 - y * u
  const night = !now.light
  const ink = night ? '#e0f1ec' : '#123c35'
  const ground = night ? '#16333c' : '#ebf1eb'
  let h = rect(X(-limits.x), Y(limits.y), 2 * u * limits.x, 2 * u * limits.y, ground, {
    stroke: ink,
    'stroke-opacity': 0.5,
  })
  for (let i = -Math.floor(limits.x / 10) * 10; i <= limits.x; i += 10)
    for (let j = -Math.floor(limits.y / 10) * 10; j <= limits.y; j += 10)
      h += circle(X(i), Y(j), 1.2, ink, { opacity: 0.16 })
  for (const b of raw.boxes) {
    const y = Y(b.top),
      x = X(b.left)
    h += rect(x, y, (b.right - b.left) * u, (b.top - b.bottom) * u, night ? '#90a9ab' : '#91a89c', { rx: 1 })
  }
  const amounts = raw.stock[at]
  raw.sources.forEach((f, i) => {
    if (f.initial <= 0) return
    let x = f.x,
      y = f.y
    for (const o of raw.events)
      if (o.type === 'move' && o.index === i && o.at < now.sec) {
        x = o.x
        y = o.y
      }
    const available = amounts[i] > 1e-7
    const paint = f.pure ? '#4498c5' : '#d99445'
    h += circle(X(x), Y(y), f.r * u, paint, {
      'fill-opacity': available ? 0.27 : 0.02,
      stroke: paint,
      'stroke-width': 1.8,
      'stroke-dasharray': available ? 'none' : '5 4',
    })
    h += label(
      X(x),
      Y(y) + (raw.limits ? -10 : 6),
      available ? (f.pure ? '水' : f.protein ? '糖+' : '糖') : '空',
      {
        fill: ink,
        'font-size': raw.limits ? 13 : 17,
        'font-weight': 650,
      },
    )
  })
  for (let j = max(0, at - 6); j < at; j++)
    h += circle(X(data[j].x), Y(data[j].y), 3.9, ink, { opacity: 0.15 + 0.07 * (6 - at + j) })
  raw.animals.forEach((a, j) => {
    if (j === body) return
    const f = a.samples[at],
      x = X(f[raw.columns.indexOf('x')]),
      y = Y(f[raw.columns.indexOf('y')])
    h +=
      circle(x, y, 6, ink, { opacity: 0.4 }) +
      label(x > 477 ? x - 15 : x + 15, y + 5, j ? 'B' : 'A', { fill: ink, 'font-size': 15 })
  })
  const x = X(now.x),
    y = Y(now.y)
  h += circle(x, y, 12, 'none', { stroke: ink, 'stroke-width': 2, opacity: 0.55 })
  if (now.alive) h += circle(x, y, 6, ink, { stroke: ground, 'stroke-width': 1.5 })
  else h += line(x - 6, y - 6, x + 6, y + 6, ink, 3) + line(x + 6, y - 6, x - 6, y + 6, ink, 3)
  const mm = raw.limits ? 40 : 10,
    x2 = 15 + u * mm
  h +=
    line(15, 299, x2, 299, ink, 1.7) +
    line(15, 295, 15, 303, ink, 1.7) +
    line(x2, 295, x2, 303, ink, 1.7) +
    label(x2 + 31, 303, mm + ' mm', { fill: ink, 'font-size': 14 })
  const enclosure = $('enclosure')
  enclosure.style.background = ground
  enclosure.innerHTML = svg(520, 320, h)
  enclosure.setAttribute('aria-label', '位置 x ' + now.x.toFixed(1) + '，y ' + now.y.toFixed(1) + ' 毫米')
}
function select(n) {
  if (!data.length) return
  at = max(0, min(data.length - 1, n))
  const s = data[at]
  $('time').value = at
  $('time').setAttribute('aria-valuetext', clock(s.sec))
  $('minus').disabled = at === 0
  $('plus').disabled = at === data.length - 1
  text('clock', clock(s.sec))
  for (const [k, v] of Object.entries(names))
    text('v_' + k, s[k] == null ? '—' : k === 'e' || k === 'w' ? pct(s[k]) : s[k].toFixed(2))
  for (const { X, Y, cursor, dots } of drawings) {
    const x = X(s.sec)
    cursor.setAttribute('transform', 'translate(' + x + ' 0)')
    for (const p of dots) {
      p.setAttribute('cx', x)
      p.setAttribute('cy', Y(s[p.dataset.k]))
    }
  }
  numeric('food', s.consumed.toFixed(1), 'nL')
  numeric('water', s.drank.toFixed(1), 'nL')
  numeric('flights', s.flights, '次')
  numeric('rest', (s.slept / 3600).toFixed(2), 'h')
  numeric('distance', (s.dist / 1000).toFixed(1), 'm')
  text(
    'light',
    (s.light ? '亮期' : '暗期') +
      ' · ' +
      (s.alive ? (s.awake > 0.8 ? '清醒' : s.awake < 0.2 ? '低唤醒' : '过渡') : '死亡'),
  )
  text('temp', s.T.toFixed(1) + '°C')
  text('rh', pct(s.RH / 100))
  text('z', s.z.toFixed(1) + ' mm')
  position(s)
  for (const e of $('entries').querySelectorAll('button'))
    e.setAttribute('aria-current', String(Number(e.dataset.tick) === at))
  url.searchParams.set('run', trial.id)
  url.searchParams.set('fly', body)
  url.searchParams.set('s', s.sec)
  const historic = trial.id.startsWith('develop-') || ['room', 'antenna', 'follow'].includes(trial.group)
  $('live').href = historic ? 'adult.html' : 'adult.html?run=' + trial.id + '&fly=' + body
  $('live').textContent = historic ? '3D 实验' : '3D 重跑'
  $('live').title = historic ? '选择登记实验' : '从相同初态重新运行'
  clearTimeout(select.timer)
  select.timer = setTimeout(() => history.replaceState(null, '', url), 120)
}
function eventList() {
  const parent = $('entries')
  parent.replaceChildren()
  const filter = $('eventtype').value
  const terms = { move: '移位', shadow: '阴影', remove: '移除', dust: '落尘' }
  const events = []
  if (filter !== 'stimulus') events.push(...current.entries)
  if (filter !== 'feed')
    events.push(
      ...raw.events.filter(
        (e) =>
          e.at < end &&
          e.at < (current.at ?? Infinity) &&
          (e.index == null || raw.sources[e.index].initial > 0),
      ),
    )
  events.sort((a, b) => a.at - b.at)
  for (const e of events) {
    const food = e.kind === 'food'
    const what = e.kind ? (food ? '取食' : '饮水') : terms[e.type]
    const name = e.index != null ? ['第一处食液', '第二处食液', '水源'][e.index] : ''
    const detail = e.kind
      ? e.nl.toFixed(2) + ' nL · ' + (e.end - e.at).toFixed(1) + ' s' + (e.nl < 1 ? ' · 微量' : '')
      : name
    const b = document.createElement('button')
    b.className = 'event'
    b.style.setProperty('--key', colors[e.kind] ?? '#426459')
    b.dataset.tick = firstAt(e.at)
    b.innerHTML =
      '<span class="when">' +
      clock(e.at) +
      '</span><span class="what">' +
      what +
      '</span><span class="meta">' +
      detail +
      '</span>'
    b.addEventListener('click', () => {
      select(Number(b.dataset.tick))
      $('mainplot').scrollIntoView({ block: 'nearest' })
    })
    parent.append(b)
  }
  if (!events.length) text('entries', '此项没有事件。')
}
function render(index, seconds) {
  body = max(0, min(raw.animals.length - 1, Number.isInteger(index) ? index : 0))
  current = raw.animals[body]
  data = current.samples.map((a) => Object.fromEntries(raw.columns.map((k, j) => [k, a[j]])))
  end = data.at(-1).sec
  $('time').max = data.length - 1
  $('animal').hidden = raw.animals.length < 2
  $('animal').value = String(body)
  const terminal = current.death
  const badge = $('endpoint')
  badge.className =
    'pill' +
    (terminal
      ? ' lost'
      : !['normal', 'v2-normal', 'v3-normal'].includes(trial.group) || !current.passed
        ? ' neutral'
        : '')
  const outcome = terminal
    ? (death[terminal] ?? '终止')
    : [
          'normal',
          'v2-normal',
          'v2-shared',
          'v3-normal',
          'v3-shared',
          'shared',
          'pressure',
          'room',
          'antenna',
          'half',
          'follow',
        ].includes(trial.group)
      ? current.passed
        ? '生活判据通过'
        : '条件未全达成'
      : '到时存活'
  const reasons = {
    short: '未满 48 小时',
    food: '取食不足两轮',
    waterSessions: '独立饮水不足两轮',
    sleepWake: '缺少完整的睡眠与唤醒记录',
    jam: '持续触墙或受阻',
    replenishment: '第二天资源改变后未能补给',
    challenge: '未观察到对阴影的完整反应',
    unpaid: '代谢支出缺失',
    conservation: '物质收支异常',
  }
  const denied = current.errors.map((k) => reasons[k]).filter(Boolean)
  $('detail').hidden =
    ![
      'normal',
      'v2-normal',
      'v2-shared',
      'v3-normal',
      'v3-shared',
      'shared',
      'pressure',
      'room',
      'antenna',
      'half',
      'follow',
    ].includes(trial.group) || !denied.length
  text('detail', '整合判据未满足 · ' + denied.join('、'))
  text('endpoint', '终点 · ' + outcome + ' · ' + ((current.at ?? end) / 3600).toFixed(2) + ' h')
  $('source').href = 'https://github.com/MegaGimen/Cyber-Fruitfly/blob/main/' + trial.source
  text(
    'scope',
    trial.id.startsWith('v3-')
      ? '第三批 · ' + manifest.third.revision
      : trial.id.startsWith('v2-')
        ? '第二批 · ' + manifest.second.revision
        : ['pressure', 'room', 'antenna', 'half', 'follow'].includes(trial.group)
          ? labels[trial.group] + ' · 不计入正式成绩'
          : trial.group === 'development'
            ? '开发预试 · 不计入正式成绩'
            : '冻结版本 ' + manifest.revision,
  )
  text(
    'resource',
    '种子 ' +
      raw.seed +
      ' · ' +
      raw.steps.toLocaleString('en-US') +
      (trial.id === 'follow-41' ? ' 步 · 分叉后耗时 ' : ' 步 · 有效耗时 ') +
      (raw.seconds / 60).toFixed(1) +
      ' 分钟 · 峰值 ' +
      Math.round(raw.peak / 1024) +
      ' MiB',
  )
  $('message').hidden = true
  $('workspace').hidden = false
  at = firstAt(seconds ?? end)
  eventList()
  redraw()
}
async function openRun(r, j = 0, seconds = null) {
  clearTimeout(select.timer)
  const token = ++loadNumber
  abort?.abort()
  abort = new AbortController()
  trial = r
  $('workspace').hidden = true
  $('message').hidden = false
  text('message', '正在载入样本…')
  try {
    const result = await fetch('./life/' + r.id + '.json?v=' + r.hash, { signal: abort.signal })
    if (!result.ok) throw new Error(String(result.status))
    const d = await result.json()
    if (token !== loadNumber) return
    if (d.id !== r.id || !d.animals.length) throw new Error('试验编号不一致')
    raw = d
    render(j, seconds)
  } catch (e) {
    if (token === loadNumber) {
      console.error(e)
      text('message', '此记录暂时无法载入。请选择另一场或刷新页面。')
    }
  }
}
$('time').addEventListener('input', (e) => select(Number(e.target.value)))
$('minus').addEventListener('click', () => select(at - 1))
$('plus').addEventListener('click', () => select(at + 1))
$('eventtype').addEventListener('change', () => {
  eventList()
  select(at)
})
$('run').addEventListener('change', (e) => openRun(byID.get(e.target.value)))
$('animal').addEventListener('change', (e) => render(Number(e.target.value), data[at].sec))
window.addEventListener('keydown', (e) => {
  if (
    !e.key.startsWith('Arrow') ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.tagName === 'SELECT' ||
    $('workspace').hidden
  )
    return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    select(at + (e.key === 'ArrowRight' ? 1 : -1))
  }
})
document.addEventListener('click', (e) => {
  if (!$('overview').contains(e.target)) $('overview').open = false
})
let frame
window.addEventListener('resize', () => {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(redraw)
})
const offset = url.searchParams.get('s')
const requested = url.searchParams.get('run')
if (requested && !byID.has(requested)) {
  $('run').selectedIndex = -1
  $('workspace').hidden = true
  $('message').hidden = false
  if (/^v3-[123]-(?:0[1-9]|1[01])-(?:noFood|noWater|normal|sweetOnly|shared)$/.test(requested)) {
    text('message', '此场尚无已核对的终点记录。可以选择已有记录，或从初态重跑。')
    $('live').href = 'adult.html?run=' + encodeURIComponent(requested)
  } else text('message', '没有找到此场记录，请选择其他实验。')
} else
  openRun(
    chosen,
    Number(url.searchParams.get('fly')),
    offset != null && Number.isFinite(Number(offset)) ? Number(offset) : null,
  )
