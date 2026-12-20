'use strict'
const $ = (id) => document.getElementById(id),
  canvas = $('scene'),
  ctx = canvas.getContext('2d')
const { cos, sin, PI, abs, min, max } = Math
const label = {
  combined: '视动反馈 + 罗盘',
  noContrast: '仅解除罗盘压制',
  noCord: '仅视动反馈',
  off: '两项均撤回',
}
const link = new URL(location.href),
  args = link.searchParams
const options = (id, list, value) => {
  const e = $(id)
  e.replaceChildren(...list.map(([v, name]) => new Option(name, v)))
  if (list.some(([v]) => String(v) === String(value))) e.value = value
}
const seconds = (t) => (t / 1000).toFixed(2)
let record = null,
  index = 0,
  angle = -0.49,
  elevation = 0.65,
  scale = 1,
  drag,
  token = 0,
  playing = false,
  last,
  now = 0,
  raf
const clamp = (v, l, h) => max(l, min(h, v))
function paint() {
  const W = canvas.clientWidth,
    H = canvas.clientHeight,
    d = min(2, devicePixelRatio || 1)
  if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) {
    canvas.width = W * d
    canvas.height = H * d
  }
  ctx.setTransform(d, 0, 0, d, 0, 0)
  ctx.clearRect(0, 0, W, H)
  if (!record) return
  const short = W < 710,
    unit = scale * min((W - 26) / 126, (H - (short ? 110 : 67)) / 98)
  const co = cos(angle),
    si = sin(angle),
    ce = cos(elevation),
    se = sin(elevation)
  const fly = record.rows[index],
    focus = clamp((scale - 1) * 0.45, 0, 1)
  const X = focus * fly[1],
    Y = focus * fly[2],
    Z = 12 + focus * (fly[3] - 12)
  const P = (x, y, z = 0) => [
    W / 2 + ((x - X) * co - (y - Y) * si) * unit,
    H * (short ? 0.61 : 0.54) - ((x - X) * si * se + (y - Y) * co * se + (z - Z) * ce) * unit,
  ]
  function line(ps, col, width = 1, fill = null) {
    ctx.beginPath()
    ps.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)))
    if (fill) {
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
    }
    ctx.lineWidth = width
    ctx.strokeStyle = col
    ctx.stroke()
  }
  function face(ps, fill) {
    line(
      ps.map((p) => P(...p)),
      '#6d8a8c99',
      1,
      fill,
    )
  }
  face(
    [
      [-52, -32],
      [52, -32],
      [52, 32],
      [-52, 32],
    ],
    '#fbfcf8',
  )
  for (let x = -50; x <= 50; x += 10) line([P(x, -32), P(x, 32)], '#dbe7df')
  for (let y = -30; y <= 30; y += 10) line([P(-52, y), P(52, y)], '#dbe7df')
  for (const x of [-52, 52]) for (const y of [-32, 32]) line([P(x, y), P(x, y, 38)], '#8196954d')
  const side = record.side,
    low = -side * 0.9 - 3.6,
    high = low + 7.2,
    h = 39.9
  const fruit = Array.from({ length: 45 }, (_, i) =>
    P(6 + 4.9 * cos((i * 2 * PI) / 44), side * 3.2 + 4.9 * sin((i * 2 * PI) / 44), 0),
  )
  line(fruit, '#bf5830', 1.5, '#f4a561')
  face(
    [
      [-5, low],
      [-3, low],
      [-3, low, h],
      [-5, low, h],
    ],
    '#667d8599',
  )
  face(
    [
      [-5, high],
      [-3, high],
      [-3, high, h],
      [-5, high, h],
    ],
    '#667d8599',
  )
  for (const x of [-5, -3])
    face(
      [
        [x, low],
        [x, high],
        [x, high, h],
        [x, low, h],
      ],
      '#74939a55',
    )
  face(
    [
      [-5, low, h],
      [-3, low, h],
      [-3, high, h],
      [-5, high, h],
    ],
    '#7b969e',
  )
  const path = record.rows
  for (let i = 1; i <= index; i++) {
    const a = path[i - 1],
      b = path[i]
    ctx.globalAlpha = 0.35 + 0.65 * max(0, 1 - (fly[0] - a[0]) / 7000)
    line([P(a[1], a[2], a[3]), P(b[1], b[2], b[3])], b[6] ? '#09856c' : '#506797', 2.1)
  }
  ctx.globalAlpha = 1
  const pos = P(fly[1], fly[2], fly[3]),
    ground = P(fly[1], fly[2])
  ctx.setLineDash([3, 3])
  line([ground, pos], '#00614a', 1.3)
  ctx.setLineDash([])
  const yaw = fly[21] + angle
  ctx.save()
  ctx.translate(...pos)
  ctx.rotate(Math.atan2(-sin(yaw) * se, cos(yaw)))
  ctx.scale(clamp(unit / 5, 0.85, 2.6), clamp(unit / 5, 0.85, 2.6))
  const oval = (x, y, a, b, rot, fill, stroke) => {
    ctx.beginPath()
    ctx.ellipse(x, y, a, b, rot, 0, 2 * PI)
    ctx.fillStyle = fill
    ctx.fill()
    ctx.strokeStyle = stroke
    ctx.lineWidth = 0.85
    ctx.stroke()
  }
  for (const sign of [-1, 1]) {
    for (const x of [-4, 0, 4])
      line(
        [
          [0, 0],
          [x, 4.4 * sign],
          [x * 1.55, 6.2 * sign],
        ],
        '#4b3222',
      )
    oval(-4, sign * 4, 7, 2.5, -sign * 0.52, '#d0e9e5dd', '#43686a')
  }
  oval(-4, 0, 5, 2.7, 0, '#c78034', '#382719')
  for (const x of [-7, -4])
    line(
      [
        [x, -2.1],
        [x, 2.1],
      ],
      '#583819',
      1.4,
    )
  oval(1, 0, 3.8, 3.6, 0, '#916030', '#35241d')
  for (const sign of [-1, 1]) oval(4.9, sign * 1.55, 2.1, 1.7, 0, '#c54c32', '#62251c')
  ctx.restore()
}
function update(i) {
  if (!record) return
  index = clamp(i, 0, record.rows.length - 1)
  const row = record.rows[index],
    text = (k, v) => {
      $(k).textContent = v
    }
  $('seek').value = index
  text('time', seconds(row[0]) + ' / 75.00 s')
  text('lip', row[15] > 0 ? '接触' : '未接触')
  text('food', row[4].toFixed(2) + ' nL')
  text('height', row[3].toFixed(2) + ' mm')
  text('oa', row[12].toFixed(3))
  text('left', row[17].toFixed(3))
  text('right', row[16].toFixed(3))
  text('state', row[6] ? '飞行 ' + row[6] : row[5] ? '承重' : '无支撑')
  text('status', '内墙接触 ' + seconds(row[7]) + ' s　·　采样 ' + (index + 1) + ' / ' + record.rows.length)
  for (const el of $('markers').children) el.classList.toggle('past', Number(el.dataset.ms) <= row[0])
  paint()
}
function seek(ms) {
  if (!record) return
  const i = record.rows.findIndex((r) => r[0] >= ms)
  update(i < 0 ? record.rows.length - 1 : i)
}
function pause() {
  playing = false
  cancelAnimationFrame(raf)
  $('play').textContent = '播放'
  if (record) {
    args.set('s', seconds(record.rows[index][0]))
    history.replaceState(null, '', link)
  }
}
function tick(t) {
  if (!playing) return
  now += min(200, t - last) * Number($('speed').value)
  last = t
  let i = index
  while (i + 1 < record.rows.length && record.rows[i + 1][0] <= now) i++
  if (i !== index) update(i)
  if (i === record.rows.length - 1) pause()
  else raf = requestAnimationFrame(tick)
}
$('play').onclick = () => {
  if (!record) return
  if (playing) {
    pause()
    return
  }
  if (index === record.rows.length - 1) update(0)
  playing = true
  last = performance.now()
  now = record.rows[index][0]
  $('play').textContent = '暂停'
  raf = requestAnimationFrame(tick)
}
function step(dir) {
  update(index + dir)
  pause()
}
$('back').onclick = () => step(-1)
$('next').onclick = () => step(1)
$('seek').oninput = () => {
  update(Number($('seek').value))
  pause()
}
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT') return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    step(e.key === 'ArrowLeft' ? -1 : 1)
  }
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') {
    e.preventDefault()
    $('play').click()
  }
})
function zoom(n) {
  scale = clamp(scale * n, 0.65, 6)
  paint()
}
$('closer').onclick = () => zoom(1.3)
$('far').onclick = () => zoom(1 / 1.3)
$('plan').onclick = () => {
  angle = 0
  elevation = PI / 2
  scale = 1
  paint()
}
$('reset').onclick = () => {
  angle = -0.49
  elevation = 0.65
  scale = 1
  paint()
}
canvas.onpointerdown = (e) => {
  drag = [e.clientX, e.clientY, angle, elevation]
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove = (e) => {
  if (!drag) return
  angle = drag[2] + (e.clientX - drag[0]) * 0.009
  elevation = clamp(drag[3] + (e.clientY - drag[1]) * 0.01, 0.05, PI / 2)
  paint()
}
canvas.onlostpointercapture = () => {
  drag = null
}
canvas.onwheel = (e) => {
  e.preventDefault()
  zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12)
}
new ResizeObserver(paint).observe(canvas)
async function load(initial = false) {
  const n = ++token,
    ms = initial ? (Number(args.get('s')) || 0) * 1000 : (record?.rows[index][0] ?? 0)
  pause()
  record = null
  paint()
  $('markers').replaceChildren()
  const seed = Number($('seed').value),
    side = Number($('side').value)
  const choices = catalog.filter((r) => r.seed === seed && r.side === side)
  options(
    'arm',
    choices.map((r) => [r.arm, label[r.arm]]),
    initial ? args.get('arm') : $('arm').value,
  )
  const item = choices.find((x) => x.arm === $('arm').value)
  $('summary').textContent = '载入采样…'
  $('trial').textContent = item.dev ? '开发起点' : '独立起点'
  try {
    const res = await fetch('routes/' + item.file)
    if (!res.ok) throw Error(String(res.status))
    const r = await res.json()
    if (n !== token) return
    record = r
    $('raw').href = res.url
    $('seek').max = r.rows.length - 1
    for (const k of ['seed', 'side', 'arm']) args.set(k, r[k])
    const points = []
    const mark = (t, name) => {
      if (t != null) points.push([t, name])
    }
    r.events.forEach((e, i) => {
      mark(e.start * 1000, '离地 ' + (i + 1))
      mark(e.pass, '空中清出')
      mark(e.land, '承重 ' + (i + 1))
    })
    mark(r.lip, '触唇')
    mark(r.sip, '首吞')
    mark(r.meal, '累计 1 nL')
    for (const [t, title] of points.sort((a, b) => a[0] - b[0])) {
      const el = document.createElement('button')
      el.textContent = title + ' · ' + seconds(t) + ' s'
      el.dataset.ms = t
      el.onclick = () => {
        seek(t)
        pause()
      }
      $('markers').append(el)
    }
    const flown = r.events.filter((e) => e.pass != null).length
    const through = r.events
      .filter((e) => e.pass != null && e.land != null && r.sip != null && e.land <= r.sip)
      .at(-1)
    let follow = ''
    if (through) {
      const extra = r.events.filter((e) => e.start * 1000 > through.land && e.start * 1000 < r.sip).length
      follow =
        '该段承重后又过了 ' +
        seconds(r.sip - through.land) +
        ' 秒才首次吞咽，期间' +
        (extra ? '另有 ' + extra + ' 次离地。' : '没有再次离地。')
    }
    $('summary').textContent =
      '本场共离地 ' +
      r.events.length +
      ' 次，飞行中无碰清出 ' +
      flown +
      ' 次。' +
      (r.meal ? '累计摄入 ' + r.rows.at(-1)[4].toFixed(2) + ' nL。' : '未达到 1 nL 摄入。') +
      follow +
      ' 事件按钮定位到该时刻或之后第一帧。'
    seek(ms)
    pause()
  } catch (e) {
    if (n === token) $('summary').textContent = '记录加载失败，请刷新页面。'
  }
}
const seeds = [...new Set(catalog.map((d) => d.seed))]
options(
  'seed',
  seeds.map((k) => [k, k]),
  args.get('seed') ?? 921193,
)
if (args.get('side') === '-1') $('side').value = '-1'
for (const id of ['seed', 'arm', 'side']) $(id).onchange = () => load()
load(true)
