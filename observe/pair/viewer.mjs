import * as T from '../../node_modules/three/build/three.module.js'
import { anatomy } from '../body.mjs'
import { surface } from '../floor.mjs'
const { min, max, sin, cos, abs, exp, hypot, PI } = Math
const clip = (x, a, b) => min(b, max(a, x))
export function viewer(canvas, bytes, lod, assets) {
  const ctx = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' })
  const scene = new T.Scene()
  const cam = new T.PerspectiveCamera(33, 1, 0.02, 400)
  cam.up.set(0, 0, 1)
  const flat = ctx ? null : canvas.getContext('2d')
  const renderer = ctx
    ? new T.WebGLRenderer({
        canvas,
        context: ctx,
        antialias: true,
        alpha: false,
        powerPreference: 'low-power',
      })
    : null
  const markers = [],
    sheets = [],
    eggs = []
  const animal = ctx ? anatomy(assets.body, bytes, lod) : null
  let probeMark
  const models = ctx ? [animal(scene, 'M'), animal(scene, 'F')] : []
  let az = 0.11,
    el = 0.65,
    zoom = 1,
    focus = 0,
    ticket = 0,
    frame = null,
    quality = true,
    last = 0
  const paint = (g, color) => {
    const q = new T.Mesh(g, new T.MeshBasicMaterial({ color }))
    scene.add(q)
    return q
  }
  if (ctx) {
    scene.background = new T.Color(0xe5eeeb)
    scene.fog = new T.FogExp2(0xe5eeeb, 0.012)
    surface(scene)
    probeMark = paint(new T.RingGeometry(0.2, 0.24, 40), 0x764693)
    probeMark.material.depthTest = false
    probeMark.material.transparent = true
    probeMark.material.opacity = 0.86
    probeMark.visible = false
    probeMark.renderOrder = 20
    const sun = new T.DirectionalLight(0xfff7e4, 2.35)
    sun.position.set(3, -3, 6)
    const edge = new T.DirectionalLight(0xfff9e8, 1.31)
    edge.position.set(-3, 3, 1.25)
    scene.add(sun, edge, new T.HemisphereLight(0xf0faff, 0xc5b996, 1.41))
    for (const [j, color] of [0xad7232, 0x227d76].entries()) {
      const ring = paint(new T.RingGeometry(1.4, 1.43, 64), color)
      ring.position.z = 0.013
      markers.push(ring)
      const q = paint(new T.CircleGeometry(15, 96), j === 0 ? 0xe7d0a2 : 0x9ecabb)
      q.position.set(j === 0 ? -15.1 : 15.1, 0, 0.003)
      q.material.transparent = true
      q.material.opacity = 0.6
      sheets.push(q)
    }
  }
  function update() {
    if (ticket) return
    ticket = requestAnimationFrame(paintScene)
  }
  function resize() {
    const w = max(100, canvas.clientWidth),
      h = max(100, canvas.clientHeight)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    if (renderer) {
      renderer.setPixelRatio(min(devicePixelRatio, quality ? 1.35 : 1))
      renderer.setSize(w, h, false)
    } else {
      canvas.width = w
      canvas.height = h
    }
    update()
  }
  function paintScene() {
    ticket = 0
    if (!frame) return
    const p = frame.poses,
      q = p[0],
      r = p.at(-1)
    const follow = p.length === 2 && focus
    const anchor = follow
      ? p[focus - 1]
      : { x: (q.x + r.x) * 0.5, y: (q.y + r.y) * 0.5, z: (q.z + r.z) * 0.5 }
    // Center on the two projected silhouettes, including the folded
    // wings behind the thorax. Camera transforms never enter the solver.
    const aim = follow ? [anchor] : p
    const center = {
      ...anchor,
      x: anchor.x - (0.63 * aim.reduce((s, a) => s + cos(a.yaw), 0)) / aim.length,
      y: anchor.y - (0.63 * aim.reduce((s, a) => s + sin(a.yaw), 0)) / aim.length,
    }
    const span = follow ? 0 : (frame.distance ?? 0)
    const fill = canvas.clientWidth > 660 ? 0.5 : 0.785
    const d = clip(max(12.4, (span + 5.6) / (0.58 * cam.aspect * fill)) * zoom, 3, 176)
    if (!renderer) {
      const k = canvas.height / (d * 0.58)
      flat.save()
      flat.clearRect(0, 0, canvas.width, canvas.height)
      flat.translate(canvas.width / 2, canvas.height / 2)
      flat.scale(k, -k)
      flat.translate(-center.x, -center.y)
      if (p.length === 1)
        for (const [x, color] of [
          [-15.1, '#e8c892'],
          [15.1, '#adccbb'],
        ]) {
          flat.fillStyle = color
          flat.beginPath()
          flat.arc(x, 0, 15, 0, PI * 2)
          flat.fill()
        }
      for (const egg of frame.eggs) {
        flat.fillStyle = '#fff'
        flat.beginPath()
        flat.ellipse(egg.x, egg.y, 0.25, 0.11, 0, 0, PI * 2)
        flat.fill()
      }
      for (const a of p) {
        flat.save()
        flat.translate(a.x, a.y)
        flat.rotate(a.yaw)
        for (const side of [-1, 1]) {
          flat.fillStyle = '#92b3b9b0'
          flat.beginPath()
          flat.ellipse(
            -0.65,
            side * (0.32 + 0.68 * a.displays[side > 0 ? 0 : 1]),
            1,
            0.3,
            side * -0.23,
            0,
            2 * PI,
          )
          flat.fill()
        }
        flat.fillStyle = '#46372a'
        flat.beginPath()
        flat.ellipse(-0.25, 0, 1.04, 0.41, 0, 0, 2 * PI)
        flat.fill()
        flat.fillStyle = '#9e3b2a'
        flat.beginPath()
        flat.arc(0.67, 0, 0.35, 0, 2 * PI)
        flat.fill()
        flat.restore()
      }
      if (frame.touch != null) {
        flat.beginPath()
        flat.strokeStyle = '#784493'
        flat.lineWidth = 0.04
        flat.arc(frame.tip[0], frame.tip[1], 0.22, 0, 2 * PI)
        flat.stroke()
      }
      flat.restore()
      return
    }
    const start = performance.now()
    const h = 1.27 + center.z
    cam.position.set(center.x + d * sin(az) * cos(el), center.y - d * cos(az) * cos(el), h + d * sin(el))
    cam.lookAt(center.x, center.y, h)
    models[0].hide()
    models[1].hide()
    for (const sheet of sheets) sheet.visible = p.length === 1
    markers.forEach((x) => (x.visible = false))
    for (const a of p) {
      const i = Number(a.sex === 'F'),
        pixels = canvas.clientHeight / (0.59 * d)
      // The root pose always comes from the mechanics, not camera motion.
      models[i].pose(a, frame.t, pixels * 2.6, !quality || pixels < 42)
      markers[i].visible = p.length > 1 && d < 42
      markers[i].position.set(a.x, a.y, 0.012)
    }
    while (eggs.length < frame.eggs.length) {
      const item = new T.Mesh(new T.SphereGeometry(1, 14, 10), new T.MeshLambertMaterial({ color: 0xfff7c9 }))
      item.scale.set(0.24, 0.092, 0.095)
      scene.add(item)
      eggs.push(item)
    }
    eggs.forEach((mesh, i) => {
      const egg = frame.eggs[i]
      mesh.visible = !!egg
      if (egg) mesh.position.set(egg.x, egg.y, 0.085)
    })
    probeMark.visible = frame.touch != null
    if (probeMark.visible) probeMark.position.set(frame.tip[0], frame.tip[1], 0.012)
    renderer.render(scene, cam)
    last = 0.84 * last + 0.16 * (performance.now() - start)
    if (quality && last > 26) {
      quality = false
      resize()
    }
  }
  const touches = new Map()
  function pinch() {
    const [a, b] = touches.values()
    return b ? hypot(a.x - b.x, a.y - b.y) : 0
  }
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return
    const p = touches.get(e.pointerId),
      old = pinch()
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (touches.size >= 2) zoom = clip((zoom * old) / max(1, pinch()), 0.18, 20)
    else {
      az -= (e.clientX - p.x) * 0.008
      el = clip(el + (e.clientY - p.y) * 0.006, 0.06, 1.53)
    }
    update()
  })
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(k, (e) => touches.delete(e.pointerId))
  function zoomBy(a) {
    zoom = clip(zoom * a, 0.18, 20)
    update()
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoomBy(exp(clip(e.deltaY, -100, 100) * 0.002))
    },
    { passive: false },
  )
  new ResizeObserver(resize).observe(canvas)
  resize()
  return {
    webgl: !!ctx,
    draw(f) {
      frame = f
      update()
    },
    zoomBy,
    center(i) {
      focus = i
      update()
    },
    reset() {
      az = 0.11
      el = 0.65
      zoom = 1
      focus = 0
      update()
    },
  }
}
