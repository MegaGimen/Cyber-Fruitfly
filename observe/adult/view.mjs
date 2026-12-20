// Render the last measured state on demand, on the main thread.
// The orthographic camera, markers and minimum night lighting are display only.
import * as T from '../../node_modules/three/build/three.module.js'
import { anatomy } from '../body.mjs'
import { surface } from '../floor.mjs'
const { PI, sin, cos, min, max, exp, hypot } = Math
const pal = [0xda9554, 0xb9653c, 0x4f9cc0]
const inks = ['#b8783b', '#af5838', '#357fa6']
const clamp = (x, a, b) => min(b, max(a, x))
export function viewer(canvas, mesh, lod, assets, compact = false) {
  let gl = null
  try {
    gl = canvas.getContext('webgl2', { alpha: false, powerPreference: 'low-power', antialias: true })
  } catch {}
  const ctx = gl ? null : canvas.getContext('2d')
  const renderer = gl
    ? new T.WebGLRenderer({ canvas, context: gl, powerPreference: 'low-power', antialias: true })
    : null
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 1000)
  const models = [],
    drops = [],
    walls = [],
    markers = []
  let selected = 0,
    follow = false,
    zoom = 1,
    az = 0,
    el = 1.15,
    width = 0,
    height = 0,
    scale = 1,
    rate = 1.25,
    slow = 0
  let sun,
    sky,
    spec,
    frame,
    ticket = 0
  const add = (g, m) => {
    const q = new T.Mesh(g, m)
    scene.add(q)
    return q
  }
  if (gl) {
    cam.up.set(0, 0, 1)
    scene.background = new T.Color(0xd8e7e0)
    surface(scene)
    sky = new T.HemisphereLight(0xfafdff, 0xe3d6c6, 1.45)
    sun = new T.DirectionalLight(0xfff7e4, 2.2)
    sun.position.set(5, -3, 8)
    const fill = new T.DirectionalLight(0xe0fff5, 0.8)
    fill.position.set(-3, 3, 1.5)
    scene.add(sky, sun, fill)
    const factory = anatomy(assets.body, mesh, lod)
    for (let i = 0; i < (compact ? 1 : 2); i++) {
      models.push(factory(scene, 'M'))
      const m = add(
        new T.RingGeometry(0.92, 1, 56),
        new T.MeshBasicMaterial({
          color: i ? 0x853c7a : 0x156957,
          side: T.DoubleSide,
          transparent: true,
          depthTest: false,
          opacity: 0.82,
        }),
      )
      m.renderOrder = 15
      markers.push(m)
    }
    for (const color of pal) {
      const pool = add(
        new T.CylinderGeometry(1, 1, 0.1, 72),
        new T.MeshStandardMaterial({
          color,
          roughness: 0.28,
          metalness: 0.025,
          transparent: true,
          opacity: 0.83,
        }),
      )
      pool.rotation.x = PI / 2
      const rim = add(
        new T.RingGeometry(0.959, 1, 80),
        new T.MeshBasicMaterial({ transparent: true, color, opacity: 0.88, side: T.DoubleSide }),
      )
      drops.push({ rim, pool })
    }
    for (let i = 0; i < 2; i++) {
      const wall = add(
        new T.BoxGeometry(),
        new T.MeshStandardMaterial({ color: 0x67929a, roughness: 0.52, transparent: true, opacity: 0.84 }),
      )
      const edges = new T.LineSegments(
        new T.EdgesGeometry(wall.geometry),
        new T.LineBasicMaterial({ color: 0x385e68, transparent: true, opacity: 0.55 }),
      )
      wall.add(edges)
      walls.push(wall)
    }
  }
  function redraw() {
    if (!ticket) ticket = requestAnimationFrame(paint)
  }
  function paint() {
    ticket = 0
    if (!frame || !spec) return
    const p = frame.flies[selected]?.pose ?? frame.flies[0].pose
    const mobile = width <= (compact ? 760 : 660)
    const side = mobile ? 10 : document.getElementById('physiology').getBoundingClientRect().right + 12
    const innerW = max(150, width - 2 * side),
      innerH = max(120, height - (compact ? 28 : mobile ? 74 : 205))
    const spanX = compact ? max(32, 2 * Math.abs(p.x + 2) + 8) : 113
    const spanY = compact ? max(30, 2 * Math.abs(p.y) + 9) : 82
    const use = follow ? min(innerW / 9.8, innerH / 7.4) : min(innerW / spanX, innerH / spanY)
    const k = use * zoom
    const x = follow ? p.x : compact ? -2 : 0,
      y = follow ? p.y : 0,
      z = follow ? p.z + 1.13 : compact ? 1.32 : 3
    // Leave the bottom controls clear in both landscape and portrait layouts.
    const offset = compact ? 0 : mobile ? -28 : width < 900 ? -5 : 42
    const obstacles = frame.boxes ?? spec.boxes
    const light = clamp(frame.light, 0, 1)
    if (!gl) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = light ? '#e4ede6' : '#b8c9d3'
      ctx.fillRect(0, 0, width, height)
      ctx.translate(width / 2, height / 2 - offset)
      ctx.scale(k, -k)
      ctx.rotate(-az)
      ctx.translate(-x, -y)
      ctx.strokeStyle = '#71918b'
      ctx.lineWidth = 1.3 / k
      ctx.strokeRect(-52, -32, 104, 64)
      for (const b of obstacles) {
        ctx.fillStyle = '#58858a'
        ctx.fillRect(b.left, b.bottom, b.right - b.left, b.top - b.bottom)
      }
      frame.food.forEach((f, i) => {
        if (!f.initial) return
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, 2 * PI)
        ctx.fillStyle = inks[i]
        ctx.globalAlpha = 0.15 + (0.6 * f.stock) / f.initial
        ctx.fill()
        ctx.globalAlpha = 1
      })
      frame.flies.forEach(({ pose: a }, j) => {
        ctx.save()
        ctx.translate(a.x, a.y)
        ctx.rotate(a.yaw)
        ctx.strokeStyle = j ? '#87357a' : '#005c4c'
        ctx.lineWidth = 1.5 / k
        ctx.beginPath()
        ctx.arc(0, 0, max(1.65, 8 / k), 0, 2 * PI)
        ctx.stroke()
        ctx.fillStyle = a.alive ? '#70492a' : '#455352'
        ctx.beginPath()
        ctx.ellipse(0, 0, 1.35, 0.56, 0, 0, 2 * PI)
        ctx.fill()
        ctx.fillStyle = '#b1402e'
        ctx.beginPath()
        ctx.arc(1.05, 0, 0.4, 0, 2 * PI)
        ctx.fill()
        ctx.restore()
      })
      return
    }
    const began = performance.now()
    const h = height / 2 / k
    cam.top = h - offset / k
    cam.bottom = -h - offset / k
    cam.right = width / (2 * k)
    cam.left = -cam.right
    cam.position.set(x + 240 * sin(az) * cos(el), y - 240 * cos(az) * cos(el), z + 240 * sin(el))
    cam.lookAt(x, y, z)
    cam.updateProjectionMatrix()
    sky.intensity = 0.84 + light * 0.66
    sun.intensity = 0.46 + light * 1.74
    sky.color.setHex(light > 0.1 ? 0xf8fffd : 0x93bcfa)
    for (let j = frame.food.length; j < drops.length; j++) {
      drops[j].pool.visible = false
      drops[j].rim.visible = false
    }
    frame.food.forEach((f, i) => {
      const { pool, rim } = drops[i]
      const v = f.initial > 0 ? clip(f.stock / f.initial) : 0
      pool.visible = v > 0
      rim.visible = f.initial > 0
      rim.position.set(f.x, f.y, 0.12)
      rim.scale.setScalar(f.r)
      rim.material.opacity = v > 0 ? 0.93 : 0.13
      pool.position.set(f.x, f.y, 0.05)
      pool.scale.set(f.r, 0.56 + 0.42 * v, f.r)
      pool.material.opacity = 0.22 + 0.62 * v
    })
    for (let j = 0; j < walls.length; j++) {
      const w = walls[j],
        b = obstacles[j]
      w.visible = !!b
      if (!b) continue
      w.position.set((b.left + b.right) * 0.5, (b.bottom + b.top) * 0.5, b.height * 0.5)
      w.scale.set(b.right - b.left, b.top - b.bottom, b.height)
      w.material.opacity = follow ? 0.24 : compact ? 0.55 : 0.88
      if (compact) w.material.depthWrite = false
    }
    for (const q of models) q.hide()
    markers.forEach((q) => (q.visible = false))
    frame.flies.forEach(({ pose: a }, i) => {
      models[i].pose(a, frame.ms / 1000, k * 2.6, rate < 1.1 || k < 33)
      const q = markers[i]
      q.visible = compact ? k < 10 : !follow || k < 18
      q.position.set(a.x, a.y, 1.25 + a.z)
      q.quaternion.copy(cam.quaternion)
      q.material.opacity = i === selected ? 0.93 : 0.57
      q.scale.setScalar(max(2.25, 12 / k))
    })
    renderer.render(scene, cam)
    slow = 0.84 * slow + 0.16 * (performance.now() - began)
    if (slow > 28 && rate > 1) {
      rate = 1
      resize()
    }
  }
  function clip(v) {
    return clamp(v, 0, 1)
  }
  function resize() {
    width = max(80, canvas.clientWidth)
    height = max(80, canvas.clientHeight)
    if (renderer) {
      renderer.setPixelRatio(min(devicePixelRatio, rate))
      renderer.setSize(width, height, false)
    } else {
      canvas.width = width
      canvas.height = height
    }
    redraw()
  }
  const fingers = new Map()
  const distance = () => {
    const [a, b] = fingers.values()
    return hypot(a.x - b.x, a.y - b.y)
  }
  function zoomBy(f) {
    zoom = clamp(zoom * f, 0.2, follow ? 6 : 18)
    redraw()
  }
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  })
  canvas.addEventListener('pointermove', (e) => {
    const prev = fingers.get(e.pointerId)
    if (!prev) return
    const n = fingers.size,
      dist = n === 2 ? distance() : 0
    const x = e.clientX,
      y = e.clientY
    fingers.set(e.pointerId, { x, y })
    if (n === 2 && dist > 2) {
      zoomBy(distance() / dist)
      return
    }
    az -= (x - prev.x) * 0.009
    el = clamp(el + (y - prev.y) * 0.009, 0.08, 1.565)
    redraw()
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(event, (e) => fingers.delete(e.pointerId))
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoomBy(exp(-clamp(e.deltaY, -240, 240) * 0.0015))
    },
    { passive: false },
  )
  new ResizeObserver(resize).observe(canvas)
  resize()
  return {
    webgl: !!gl,
    zoomBy,
    set(q) {
      spec = q
      frame = null
      selected = 0
      az = 0
      zoom = 1
      el = follow ? 0.61 : compact ? 1.52 : 1.15
    },
    draw(f, i) {
      frame = f
      selected = i
      redraw()
    },
    focus(on) {
      follow = on
      zoom = 1
      az = 0
      el = on ? 0.56 : compact ? 1.52 : 1.15
      redraw()
    },
  }
}
