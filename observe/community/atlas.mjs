import { readBlock } from './graph_bytes.mjs'
import { spec, decodeAtlas, bodyIndex, label, project } from '../../central/landmarks.mjs'
const $ = (k) => document.getElementById(k)
const colors = ['#bcf79f', '#5ae7ff', '#ffbe64']
let owner
function create() {
  const host = $('atlas'),
    canvas = $('neuralCloud'),
    ctx = canvas.getContext('2d')
  const background = document.createElement('canvas'),
    bg = background.getContext('2d')
  const status = $('atlasDetail')
  let model,
    loading,
    error,
    dots,
    pending = 0,
    angle = 0.05,
    tilt = -0.32,
    zoom = 1,
    shiftX = 0,
    shiftY = 0,
    cache,
    drag,
    pick,
    who,
    rateMode = false
  const positions = new Float32Array(2048)
  function request(clear = false) {
    if (clear) cache = null
    if (!pending && !host.hidden) pending = requestAnimationFrame(draw)
  }
  function reset() {
    angle = 0.05
    tilt = -0.32
    zoom = 1
    shiftX = shiftY = 0
    pick = null
    request(true)
  }
  function prepare(w, h) {
    background.width = w
    background.height = h
    bg.fillStyle = '#102f32'
    bg.fillRect(0, 0, w, h)
    const cloud = model.trace,
      map = project(angle, tilt),
      p = [0, 0]
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity
    for (let k = 0; k < cloud.length; k += 3) {
      map(cloud, k, p)
      x0 = Math.min(x0, p[0])
      x1 = Math.max(x1, p[0])
      y0 = Math.min(y0, p[1])
      y1 = Math.max(y1, p[1])
    }
    const scale = zoom * 0.91 * Math.min(w / (x1 - x0), h / (y1 - y0))
    const x = w * (0.5 + shiftX) - ((x0 + x1) * scale) / 2,
      y = h * (0.5 + shiftY) - ((y0 + y1) * scale) / 2
    const diameter = Math.max(1, Math.round(w / 330))
    bg.fillStyle = '#92c4bb38'
    for (let k = 0; k < cloud.length; k += 3) {
      map(cloud, k, p)
      bg.fillRect(Math.round(x + p[0] * scale), Math.round(y + p[1] * scale), diameter, diameter)
    }
    cache = { map, scale, x, y }
  }
  function draw() {
    pending = 0
    if (host.hidden || !model || !canvas.clientWidth || !canvas.clientHeight) return
    const d = Math.min(2, devicePixelRatio || 1)
    const w = Math.round(canvas.clientWidth * d),
      h = Math.round(canvas.clientHeight * d)
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w
      canvas.height = h
      cache = null
    }
    if (!cache) prepare(w, h)
    ctx.drawImage(background, 0, 0)
    const { map, scale, x, y } = cache
    const p = [0, 0]
    let nearest = -1,
      range = (10 * d) ** 2,
      visible = 0
    for (let j = 0; j < (dots?.length ?? 0); j++) {
      const code = dots[j],
        id = bodyIndex(code)
      if (id == null || model.centres[3 * id] === -32768) continue
      map(model.centres, 3 * id, p)
      const u = (positions[2 * j] = x + p[0] * scale),
        v = (positions[2 * j + 1] = y + p[1] * scale)
      if (u < 0 || v < 0 || u > w || v > h) continue
      visible++
      if (pick) {
        const delta = (pick.x * w - u) ** 2 + (pick.y * h - v) ** 2
        if (delta < range) {
          nearest = j
          range = delta
        }
      }
      const count = (code >> 18) & 63
      const r = (1 + 0.36 * count) * d
      ctx.fillStyle = colors[code & (1 << 25) ? 2 : code & (1 << 24) ? 1 : 0]
      ctx.beginPath()
      ctx.arc(u, v, r, 0, 2 * Math.PI)
      ctx.fill()
    }
    canvas.dataset.visible = visible
    if (nearest >= 0) {
      const hit = label(model, dots[nearest])
      status.textContent =
        hit.name +
        ' · #' +
        hit.body +
        (rateMode ? ' · 活动 ' + (hit.count / 20).toFixed(2) : ' · 脉冲 ' + hit.count)
      ctx.strokeStyle = 'white'
      ctx.lineWidth = d
      ctx.beginPath()
      ctx.arc(positions[2 * nearest], positions[2 * nearest + 1], 6 * d, 0, Math.PI * 2)
      ctx.stroke()
    } else
      status.textContent = !dots
        ? '此个体已停止更新'
        : dots.length
          ? visible
            ? '点选亮点查看细胞编号'
            : '亮点在视野外，点复位查看'
          : '本帧无显著活动'
  }
  async function open() {
    if (loading || model || error) return
    loading = true
    status.textContent = '载入神经骨架…'
    try {
      const remote = await fetch(new URL('cns/' + spec.file, location.href))
      model = await decodeAtlas(await readBlock(remote, spec.raw))
      canvas.dataset.ready = 'true'
      request()
    } catch (e) {
      error = e
      status.textContent = '骨架载入失败，点复位重试'
    } finally {
      loading = false
    }
  }
  function resize(f, x = 0.5, y = 0.5) {
    const z = Math.max(1, Math.min(8, zoom * f))
    const move = (a, k) => (z === 1 ? 0 : k - 0.5 - ((k - 0.5 - a) * z) / zoom)
    shiftX = move(shiftX, x)
    shiftY = move(shiftY, y)
    zoom = z
    pick = null
    request(true)
  }
  const locate = (e) => {
    const r = canvas.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return
    canvas.setPointerCapture(e.pointerId)
    drag = {
      id: e.pointerId,
      ...locate(e),
      a: angle,
      b: tilt,
      x0: shiftX,
      y0: shiftY,
      pan: e.shiftKey || e.button === 2,
      moved: false,
    }
  }
  canvas.onpointermove = (e) => {
    if (!e.isPrimary) return
    const q = locate(e)
    if (!drag) {
      if (e.pointerType === 'mouse') {
        pick = q
        request()
      }
      return
    }
    const dx = q.x - drag.x,
      dy = q.y - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < 0.015) return
    drag.moved = true
    pick = null
    if (drag.pan) {
      shiftX = drag.x0 + dx
      shiftY = drag.y0 + dy
    } else {
      angle = drag.a + dx * 4
      tilt = drag.b + dy * 4
    }
    request(true)
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerup = (e) => {
    if (drag?.id === e.pointerId) {
      if (!drag.moved) pick = locate(e)
      drag = null
      request()
    }
  }
  canvas.onlostpointercapture = () => {
    drag = null
  }
  canvas.ondblclick = reset
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const { x, y } = locate(e)
      resize(Math.exp(-Math.sign(e.deltaY) * 0.18), x, y)
    },
    { passive: false },
  )
  $('moreAtlas').onclick = () => resize(1.45)
  $('lessAtlas').onclick = () => resize(1 / 1.45)
  $('resetAtlas').onclick = () => {
    error = null
    open()
    reset()
  }
  new ResizeObserver(() => request()).observe(canvas)
  return (a, data) => {
    if (who !== a.id) pick = null
    who = a.id
    dots = data
    const t = a.local ?? a.central
    const isRate = t?.mode === 'rate'
    rateMode = isRate
    const hint = a.local
      ? isRate
        ? '统一局部回路（连续活动）'
        : '甜味子图'
      : t.shared
        ? '多感官'
        : '味觉代理'
    $('atlasType').textContent = hint
    $('atlasSize').textContent = !data
      ? '—'
      : data.length < t.active
        ? '抽样 ' + data.length + ' / ' + t.active
        : '显示 ' + data.length + ' 点'
    const totalEl = $('atlasTotal'),
      inEl = $('atlasIn'),
      outEl = $('atlasOut')
    if (totalEl?.previousElementSibling)
      totalEl.previousElementSibling.textContent = isRate ? '总活动量' : '脉冲 / 10 ms'
    if (inEl?.previousElementSibling)
      inEl.previousElementSibling.textContent = isRate ? '感器活动' : '感器脉冲'
    if (outEl?.previousElementSibling)
      outEl.previousElementSibling.textContent = isRate ? '运动端活动' : '运动端脉冲'
    totalEl.textContent = data ? (isRate ? Number(t.fired).toFixed(2) : t.fired) : '—'
    inEl.textContent = data ? (isRate ? Number(t.afferent).toFixed(2) : t.afferent) : '—'
    outEl.textContent = data ? (isRate ? Number(t.efferent).toFixed(2) : t.efferent) : '—'
    open()
    request()
  }
}
export function updateAtlas(which, a, data) {
  const show = !!(a?.central || a?.local) && which === 'atlas'
  $('atlas').hidden = !show
  if (show) (owner ??= create())(a, a.local?.dots ?? data)
  return show
}
