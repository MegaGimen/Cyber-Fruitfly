import * as T from '../../node_modules/three/build/three.module.js'
import { anatomy } from '../body.mjs'
import { sensorLevel } from '../../labella/wet.mjs'
import { surface } from '../floor.mjs'
const { sin, cos, PI, min, max, abs, hypot } = Math
const clamp = (v, a, b) => min(b, max(a, v))
const foodColor = (f) => (f.pure ? '#369ad3' : f.channel ? '#e4ab42' : '#db6537')
const sexColor = (a) => (a.sex === 'M' ? '#097e75' : '#b04e7e')
const shellColor = [
  '#eedaab',
  '#f1c57f',
  '#dfaa53',
  '#c58a44',
  '#924628',
  null,
  '#98938b',
  '#98938b',
  '#98938b',
]
export function viewer(canvas, assets, mesh, lod) {
  let gl
  try {
    gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'low-power' })
  } catch {}
  const ctx = gl ? null : canvas.getContext('2d'),
    renderer = gl ? new T.WebGLRenderer({ canvas, context: gl, antialias: true }) : null
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000)
  const sun = new T.DirectionalLight(0xfff8e5, 1.95),
    sky = new T.HemisphereLight(0xf7fffc, 0xf7e3ca, 1.8)
  const actors = { F: [], M: [] },
    drops = [],
    walls = [],
    spheres = [],
    immature = []
  const factory = gl ? anatomy(assets.body, mesh, lod) : null
  function add(g, color, params = {}) {
    const obj = new T.Mesh(g, new T.MeshStandardMaterial({ color, roughness: 0.65, ...params }))
    scene.add(obj)
    return obj
  }
  if (gl) {
    renderer.setPixelRatio(min(devicePixelRatio, 1.5))
    scene.background = new T.Color(0xe6ede6)
    cam.up.set(0, 0, 1)
    sun.position.set(-2, -3, 6)
    scene.add(sky, sun)
    surface(scene)
  }
  let track, trackLine
  let frame,
    index = 0,
    angle = -0.25,
    elevation = 0.82,
    scale = 1,
    wide = false,
    mouth = false,
    req = 0,
    width = 0,
    height = 0,
    prev = 0
  const pointers = new Map()
  function request() {
    if (!req) req = requestAnimationFrame(paint)
  }
  const touchMarks = []
  function paint() {
    req = 0
    if (!frame || !width || !height) return
    const selected = frame.flies[index]
    // In close-up show the wet aperture just before transfer.
    const capture = mouth ? selected?.feedback?.jaw : null
    const instant = capture?.valve ?? capture
    const sample = instant?.pose ?? null
    const chosen = sample ?? selected?.pose
    const close = !!(gl && chosen && mouth)
    const azimuth = close ? angle + chosen.yaw : angle
    const mobile = width < 760
    const railView = wide && frame.rails.length > 0
    // Keep the near end of the chamber and the entire external track
    // between the two telemetry panels. This never changes the optical input.
    const rig = railView && track
    const freeWidth = width - (width > 855 ? 442 : width > 530 ? 306 : 18)
    const low = rig ? min(track.minX, chosen?.x ?? 0) : 0
    const high = rig ? max(track.maxX, chosen?.x ?? 0) : 0
    const radius = close ? 3.35 : wide ? (railView ? 207 : 116) : chosen ? 17 : 45
    const k =
      scale *
      min(
        rig ? freeWidth / (high - low + 26) : width / radius,
        height / (close ? 2.55 : wide ? (rig ? 68 : 85) : chosen ? 12 : 32),
      )
    const x = wide
        ? rig
          ? (low + high) / 2
          : railView
            ? 20
            : 0
        : (chosen?.x ?? 0) + (close ? 0.65 * cos(chosen.yaw) : 0),
      y = wide
        ? rig
          ? (track.y + (chosen?.y ?? 0)) / 2
          : 0
        : (chosen?.y ?? 0) + (close ? 0.65 * sin(chosen.yaw) : 0),
      z = wide ? 6 : (chosen?.z ?? 0) + (close ? 0.74 : chosen ? 1.3 : 0)
    const fade = frame.light === 0
    if (!gl) {
      const c = ctx
      c.fillStyle = fade ? '#172b3d' : '#dae6df'
      c.fillRect(0, 0, width, height)
      c.save()
      c.translate(width / 2, height / 2)
      c.scale(k, -k)
      c.rotate(-angle)
      c.translate(-x, -y)
      c.lineWidth = 1 / k
      c.strokeStyle = '#8ea69e'
      c.strokeRect(-52, -32, 104, 64)
      if (rig) {
        c.beginPath()
        c.moveTo(track.minX, track.y)
        c.lineTo(track.maxX, track.y)
        c.stroke()
      }
      for (const q of frame.rails) {
        c.fillStyle = '#283947'
        c.beginPath()
        c.arc(q.x, q.y, q.r, 0, 2 * PI)
        c.fill()
      }
      for (const box of frame.boxes) {
        c.fillStyle = '#718981'
        c.fillRect(box.left, box.bottom, box.right - box.left, box.top - box.bottom)
      }
      for (const f of frame.food) {
        if (f.stock <= 0) continue
        c.fillStyle = foodColor(f)
        c.beginPath()
        c.arc(f.x, f.y, f.r, 0, 2 * PI)
        c.fill()
      }
      for (const egg of frame.brood) {
        if (egg.stage === 5) continue
        c.beginPath()
        c.ellipse(egg.x, egg.y, max(4 / k, egg.stage === 0 ? 0.28 : 0.95), max(1.8 / k, 0.19), 0.3, 0, 2 * PI)
        c.fillStyle = shellColor[egg.stage]
        c.fill()
        c.stroke()
      }
      for (const [i, { pose: a }] of frame.flies.entries()) {
        c.save()
        c.translate(a.x, a.y)
        c.rotate(a.yaw)
        c.strokeStyle = sexColor(a)
        c.lineWidth = 1.6 / k
        if (wide || (i === index && frame.flies.length > 1)) {
          c.beginPath()
          c.arc(0, 0, max(1.75, 7 / k), 0, 2 * PI)
          c.stroke()
        }
        c.strokeStyle = '#563927'
        c.lineWidth = 0.035
        const oval = (x, y, r, h, t, col) => {
          c.beginPath()
          c.ellipse(x, y, r, h, t, 0, 2 * PI)
          c.fillStyle = col
          c.fill()
          c.stroke()
        }
        for (const sign of [-1, 1])
          for (let n = 0; n < 3; n++) {
            const u = 0.7 - n * 0.69,
              v = sin(a.leg[n * 2 + (sign > 0 ? 0 : 1)]) * a.leg[6] * 0.48
            c.beginPath()
            c.moveTo(0.2, 0)
            c.lineTo(u, sign * 0.69)
            c.lineTo(u * 1.5 + v, sign * 1.1)
            c.stroke()
          }
        oval(-0.55, 0, 0.94, 0.51, 0, '#b97a33')
        for (let j = 0; j < 3; j++) {
          c.beginPath()
          c.moveTo(-0.55 - j * 0.26, -0.39)
          c.lineTo(-0.55 - j * 0.26, 0.39)
          c.lineWidth = 0.09
          c.stroke()
        }
        c.lineWidth = 0.035
        oval(0.35, 0, 0.64, 0.55, 0, '#79502c')
        for (const sign of [-1, 1]) {
          const opening = (sign > 0 ? a.wingL : a.wingR) + a.displays[sign > 0 ? 0 : 1]
          const r = a.wingRatio ?? 1
          oval(
            0.5 + (-1.17 + 0.6 * opening) * r,
            sign * (0.3 + 0.86 * opening * r),
            1.17 * r,
            0.29 * r,
            -sign * (0.15 + opening),
            '#deefefb0',
          )
          oval(1, sign * 0.24, 0.32, 0.24, 0, '#a03925')
        }
        c.restore()
      }
      for (const p of frame.flies[index]?.sites ?? []) {
        c.beginPath()
        c.arc(p.x, p.y, 4 / k, 0, 2 * PI)
        c.fillStyle = p.hd > 0 ? '#227de1' : '#ffa114'
        c.fill()
        c.strokeStyle = '#492d00'
        c.stroke()
      }
      c.restore()
      return
    }
    const began = performance.now(),
      half = height / (2 * k)
    cam.top = half
    cam.bottom = -half
    cam.left = -width / (2 * k)
    cam.right = -cam.left
    cam.position.set(
      x + 260 * sin(azimuth) * cos(elevation),
      y - 260 * cos(azimuth) * cos(elevation),
      z + 260 * sin(elevation),
    )
    cam.lookAt(x, y, z)
    cam.updateProjectionMatrix()
    sky.color.setHex(fade ? 0x678acc : 0xf7fffc)
    sun.intensity = fade ? 0.42 : 1.95
    scene.background.setHex(fade ? 0x2e4754 : 0xe6ede6)
    for (const p of [...drops, ...walls, ...immature, ...spheres]) p.visible = false
    if (trackLine) trackLine.visible = !!rig
    frame.rails.forEach((p, i) => {
      if (!spheres[i]) spheres[i] = add(new T.SphereGeometry(1, 32, 20), 0x26313d, { roughness: 0.52 })
      const marker = spheres[i]
      marker.position.set(p.x, p.y, p.z)
      marker.scale.setScalar(p.r)
      marker.visible = true
    })
    frame.food.forEach((f, i) => {
      if (!drops[i]) {
        const shape = new T.CylinderGeometry(1, 1, sensorLevel, 72)
        const drop = add(shape, 'white', { transparent: true, roughness: 0.26 })
        drop.rotation.x = PI / 2
        const rim = new T.Mesh(new T.TorusGeometry(0.99, 0.012, 5, 72), new T.MeshBasicMaterial())
        rim.rotation.x = PI / 2
        rim.position.y = sensorLevel / 2
        drop.add(rim)
        drops.push(drop)
      }
      const q = drops[i]
      const cap = capture && f.prior ? f.prior : f.cap
      const theta = cap?.angle ?? 0
      if (Math.abs((q.userData.angle ?? 0) - theta) > 1e-7) {
        q.geometry.dispose()
        q.geometry =
          theta > 0
            ? new T.SphereGeometry(1, 72, 40, 0, 2 * PI, 0, theta)
            : new T.CylinderGeometry(1, 1, sensorLevel, 72)
        q.userData.angle = theta
      }
      q.visible = f.stock > 0 || (capture?.source === i && capture.amount > 0)
      q.children[0].visible = !cap
      if (cap) {
        q.position.set(f.x, f.y, cap.z)
        q.scale.setScalar(cap.r)
      } else {
        q.position.set(f.x, f.y, sensorLevel / 2)
        q.scale.set(f.r, 1, f.r)
      }
      q.material.color.set(foodColor(f))
      q.material.opacity = cap?.r ? 0.63 : 0.06 + 0.6 * clamp(f.stock / (f.initial || 1), 0, 1)
      q.children[0].material.color.copy(q.material.color)
    })
    frame.boxes.forEach((b, i) => {
      if (!walls[i]) {
        const q = add(new T.BoxGeometry(), 0x70978f, { transparent: true, opacity: 0.34, depthWrite: false })
        q.add(
          new T.LineSegments(
            new T.EdgesGeometry(q.geometry),
            new T.LineBasicMaterial({ color: 0x436d66, transparent: true, opacity: 0.5 }),
          ),
        )
        walls.push(q)
      }
      const q = walls[i]
      q.visible = true
      q.position.set((b.left + b.right) / 2, (b.bottom + b.top) / 2, b.height / 2)
      q.scale.set(b.right - b.left, b.top - b.bottom, b.height)
      q.material.opacity = wide ? 0.64 : 0.18
    })
    let count = 0
    for (const a of frame.brood) {
      if (a.stage === 5) continue
      if (!immature[count]) immature.push(add(new T.SphereGeometry(1, 18, 12), 0xeee1b4))
      const q = immature[count++],
        len = [0.25, 0.5, 1, 1.7, 1.35, 0, 0.25, 0.25, 1.35][a.stage],
        r = len * 0.26
      q.position.set(a.x, a.y, r + 0.11)
      q.scale.set(len, r, r)
      q.visible = true
      q.rotation.z = 0.35
      q.material.color.set(shellColor[a.stage])
    }
    for (const list of Object.values(actors))
      for (const actor of list) {
        actor.fly.hide()
        actor.ring.visible = false
      }
    const used = { F: 0, M: 0 }
    frame.flies.forEach(({ pose: a }, j) => {
      const list = actors[a.sex],
        n = used[a.sex]++
      if (!list[n]) {
        const ring = new T.Mesh(
          new T.RingGeometry(0.965, 1, 56),
          new T.MeshBasicMaterial({
            color: sexColor(a),
            transparent: true,
            opacity: 0.8,
            side: T.DoubleSide,
            depthTest: false,
          }),
        )
        ring.renderOrder = 9
        scene.add(ring)
        list.push({ ring, fly: factory(scene, a.sex) })
      }
      const { ring, fly } = list[n]
      const sampling = sample && index === j
      fly.pose(
        sampling ? sample : a,
        sampling ? instant.at * 0.001 : frame.ms * 0.001,
        k * 2.6,
        k < 27 || mobile || prev > 29 || frame.flies.length > 4,
      )
      ring.visible = !close && (wide || (frame.flies.length > 1 && j === index))
      ring.position.set(a.x, a.y, a.z + 0.17)
      ring.scale.setScalar(max(1.73, 8 / k))
      ring.material.opacity = wide ? (j === index ? 0.78 : 0.38) : 0.32
      ring.material.depthTest = !wide
    })
    for (const m of touchMarks) m.visible = false
    for (const [i, p] of (frame.flies[index]?.sites ?? []).entries()) {
      if (!touchMarks[i]) {
        const m = new T.Mesh(
          new T.SphereGeometry(1, 12, 8),
          new T.MeshBasicMaterial({
            color: 0xffa114,
            depthTest: false,
            depthWrite: false,
            transparent: true,
          }),
        )
        m.renderOrder = 12
        scene.add(m)
        touchMarks[i] = m
      }
      const m = touchMarks[i]
      m.visible = true
      m.material.color.setHex(p.hd > 0 ? 0x227de1 : 0xffa114)
      m.position.set(p.x, p.y, p.z)
      m.scale.setScalar(max(0.03, 4 / k))
    }
    renderer.render(scene, cam)
    prev = prev * 0.86 + (performance.now() - began) * 0.14
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (gl) renderer.setSize(width, height, false)
    else {
      canvas.width = width
      canvas.height = height
    }
    request()
  }
  new ResizeObserver(resize).observe(canvas)
  resize()
  function zoom(f) {
    scale = clamp(scale * f, 0.14, 8)
    request()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(-e.deltaY * 0.0015))
  }
  canvas.onpointerdown = (e) => {
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onlostpointercapture = (e) => pointers.delete(e.pointerId)
  canvas.onpointermove = (e) => {
    const old = pointers.get(e.pointerId)
    if (!old) return
    const curr = [e.clientX, e.clientY]
    if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([k]) => k !== e.pointerId)[1]
      const gap = (p) => max(1, hypot(p[0] - other[0], p[1] - other[1]))
      zoom(gap(curr) / gap(old))
    } else {
      angle -= (curr[0] - old[0]) * 0.009
      elevation = clamp(elevation + (curr[1] - old[1]) * 0.009, 0.12, 1.55)
    }
    pointers.set(e.pointerId, curr)
    request()
  }
  return {
    gl: !!gl,
    rail(r) {
      track = r
      if (!gl) return
      if (trackLine) {
        scene.remove(trackLine)
        trackLine.geometry.dispose()
        trackLine.material.dispose()
        trackLine = null
      }
      if (!r) return
      const pts = [r.minX, r.maxX].flatMap((x) => [
        new T.Vector3(x, r.y - 1, r.z),
        new T.Vector3(x, r.y + 1, r.z),
        new T.Vector3(x, r.y, r.z),
      ])
      // A thin line with two end stops, drawn only in the overview.
      const path = [pts[0], pts[1], pts[2], pts[5], pts[3], pts[4]]
      trackLine = new T.Line(
        new T.BufferGeometry().setFromPoints(path),
        new T.LineBasicMaterial({ color: 0x64857a }),
      )
      scene.add(trackLine)
    },
    zoom,
    draw(f, i) {
      frame = f
      index = i
      request()
    },
    reset(over = false, detail = false) {
      mouth = detail
      scale = 1
      wide = over
      angle = mouth ? 0.1 : wide ? 0 : -0.25
      elevation = mouth ? 0.14 : wide ? 1.37 : 0.82
      request()
    },
  }
}
