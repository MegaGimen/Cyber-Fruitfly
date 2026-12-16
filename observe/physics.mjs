import * as T from '../node_modules/three/build/three.module.js'
import { createFlyAppearance } from '../fly-brain/src/fly-appearance.js'
import { fruit } from './fruit.mjs'
const $ = (k) => document.getElementById(k)
const a = window.assets,
  canvas = $('image'),
  slider = $('time'),
  select = $('recording')
const { max, min, sin, cos, round } = Math
const cases = [
  ['loom', '逼近阴影', '阴影在前方扩张。观察中腿起跳和随后的翼拍。'],
  ['loom-noAir', '逼近阴影 · 移除空气', '保留神经放电与翼部动作，移除空气密度和黏度。'],
  ['loom-ifm', '逼近阴影 · 阻断飞行肌', '保留中腿跳肌，阻断 24 个间接飞行肌运动神经元。'],
  ['loom-escape', '逼近阴影 · 阻断逃逸', '环境中的阴影仍然扩张。'],
  ['loom-attitude', '逼近阴影 · 关闭姿态辅助', '失败记录。注意翻滚和碰翼。碰撞弹跳不能算作稳定飞行。'],
  ['point', '追踪移动暗点', '暗点在前方移动。方位来自持续采样的感觉输入。'],
  ['point-blind', '移动暗点 · 关闭视觉', '暗点位置相同，果蝇失去视觉输入。'],
  ['blank', '空场行走', '没有食物、暗点或阴影。'],
  ['blank-E2', '空场 · 关闭 E2', '切断六个局部节律回路的 INXXX466 输出。'],
  ['odor', '果香与进食', '触足尝到糖后，口器伸展。只有唇瓣接触食物薄层，才有液体进入口器。'],
  ['odor-MN11', '果香 · 阻断吞咽', '保留口器伸展与吸入，单独阻断 MN11 的排空动作。'],
  ['odor-crouch', '果香 · 移除前腿屈曲辅助', '保留口器神经活动，检验触足接触和唇瓣接触的差别。'],
]
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(33, 1, 0.04, 400)
const cameraOffset = new T.Vector3(),
  centre = new T.Vector3()
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(min(1.75, devicePixelRatio))
camera.up.set(0, 0, 1)
scene.background = new T.Color(0xe3ebe2)
scene.fog = new T.FogExp2(0xe3ebe2, 0.026)
const sun = new T.DirectionalLight(0xfff6db, 2.2)
sun.position.set(4, -4, 8)
scene.add(sun, new T.HemisphereLight(0xfff9e6, 0x99acaf, 1.55))
const floor = new T.GridHelper(360, 360, 0x92ada5, 0xbacfc1)
floor.rotation.x = Math.PI / 2
scene.add(floor)
const food = fruit()
food.position.set(29, 5, 0.02)
scene.add(food)
const dot = new T.Mesh(new T.SphereGeometry(1.65, 24, 16), new T.MeshStandardMaterial({ color: 0x244544 }))
scene.add(dot)
const shadow = new T.Mesh(
  new T.CircleGeometry(1.2, 30),
  new T.MeshBasicMaterial({ color: 0x305447, transparent: true, opacity: 0.18, depthWrite: false }),
)
shadow.scale.set(1.55, 0.68, 1)
scene.add(shadow)
const axisQ = new T.Quaternion()
let pitch = 0.41,
  yaw = -1.34,
  distance = 7.8,
  playing = false,
  start = 0,
  clip = null,
  request = 0,
  pose
const renderText = Array.from({ length: 4 }, () => {
  const node = document.createElement('div')
  node.innerHTML = '<span></span><b></b>'
  $('readings').append(node)
  return node
})
const plot = $('plot'),
  ctx = plot.getContext('2d')
let labels = [],
  curves = []
function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  plot.width = round(1.5 * plot.clientWidth)
  plot.height = round(1.5 * plot.clientHeight)
  draw()
}
function chart(frame) {
  const { width: w, height: h } = plot
  ctx.clearRect(0, 0, w, h)
  ctx.lineWidth = 2.2
  for (const [column, colour, ceiling] of curves) {
    ctx.strokeStyle = colour
    ctx.beginPath()
    const t = clip.signals
    for (let j = 0; j < t.length; j++) {
      const y = h - 10 - (t[j][column] / ceiling) * (h - 20),
        x = ((j + 1) * w) / t.length
      if (j) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    }
    ctx.stroke()
  }
  const x = (frame * w) / (clip.nframes - 1)
  ctx.fillStyle = '#304b45'
  ctx.fillRect(x - 1, 0, 2, h)
}
function draw() {
  if (!clip || !pose) return
  const frame = Number(slider.value),
    ms = frame * 0.5
  const { result: q, nq, positions: states } = clip
  const i = frame * nq,
    t = ms / 1000
  const j = min(clip.signals.length - 1, max(0, Math.ceil(ms / 10) - 1))
  const values = clip.signals[j]
  const x = 10 * states[i],
    y = 10 * states[i + 1],
    z = 10 * states[i + 2]
  pose(states, i)
  dot.position.set(31 + 24 * t, 6 * sin(3 * t + 0.4), 1.65)
  shadow.position.set(x, y, 0.012)
  shadow.material.opacity = 0.28 / (1 + max(0, z - 1))
  const az = yaw,
    alt = pitch
  centre.set(x, y, z + 0.02)
  cameraOffset
    .set(cos(az) * cos(alt), sin(az) * cos(alt), sin(alt))
    .multiplyScalar(distance * max(1, 1.35 / camera.aspect))
  camera.position.copy(centre).add(cameraOffset)
  camera.lookAt(centre)
  camera.setViewOffset(
    canvas.clientWidth,
    canvas.clientHeight,
    0,
    29,
    canvas.clientWidth,
    canvas.clientHeight,
  )
  renderer.render(scene, camera)
  $('stamp').textContent = ms.toFixed(1) + ' ms'
  const d = Math.hypot(x, y),
    on = q.scene === 'odor'
  const reach = values[22],
    level = values[21]
  const data = on
    ? [d.toFixed(2) + ' mm', reach.toFixed(2) + ' mm', values[19].toFixed(2), level.toFixed(3)]
    : [d.toFixed(2) + ' mm', z.toFixed(2) + ' mm', round(values[16]) + ' Hz', values[6] ? '有接触' : '已离地']
  for (let k = 0; k < 4; k++) {
    renderText[k].firstChild.textContent = labels[k]
    renderText[k].lastChild.textContent = data[k]
  }
  let label = select.options[select.selectedIndex].textContent
  if (q.scene === 'loom' && t >= q.trigger && t <= q.trigger + 0.36) label += ' · 阴影扩张中'
  $('stimulus').textContent = label
  chart(frame)
}
function play(on) {
  playing = on
  $('play').textContent = on ? '暂停' : '播放'
  if (!on) return
  if (+slider.value === +slider.max) slider.value = 0
  start = performance.now() - (Number(slider.value) * 0.5) / Number($('speed').value)
}
function loop(t) {
  if (clip && playing && !document.hidden) {
    const index = min(+slider.max, max(0, round((t - start) * 2 * Number($('speed').value))))
    if (index !== +slider.value) {
      slider.value = index
      draw()
    }
    if (index === +slider.max) play(false)
  }
  requestAnimationFrame(loop)
}
function rewindBy(k) {
  play(false)
  slider.value = +slider.value + k
  draw()
}
function resetCamera() {
  pitch = 0.39
  yaw = -1.39
  distance = 7.8
  draw()
}
async function read() {
  const k = ++request,
    key = select.value
  play(false)
  clip = null
  $('play').disabled = true
  slider.disabled = true
  $('notice').hidden = false
  $('notice').textContent = '读取关节记录…'
  const res = await fetch('./recordings/' + key + '.bin')
  if (!res.ok) throw Error('HTTP ' + res.status)
  const buffer = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  if (request !== k) return
  const length = new DataView(buffer).getUint32(0, true)
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
  meta.positions = new Float32Array(buffer, 4 + length)
  if (meta.nq !== a.nq || meta.nq * meta.nframes !== meta.positions.length) throw Error('姿态数据不匹配')
  clip = meta
  slider.max = meta.nframes - 1
  slider.value = 0
  slider.disabled = false
  const q = meta.result
  const eating = q.scene === 'odor'
  labels = eating
    ? ['水平位移', '唇瓣离地', '口器伸展', '累计摄入']
    : ['水平位移', '胸部高度', '翼拍频率', '地面接触']
  food.visible = eating
  dot.visible = q.scene === 'point'
  $('description').textContent =
    cases.find((r) => r[0] === key)[2] +
    ' ' +
    (eating
      ? '累计摄入 ' + q.intake.toFixed(3) + ' 个相对单位。'
      : '最长连续离地 ' +
        q.longestMs +
        ' ms。' +
        (q.wingHits ? '记录到翼面触地。' : '全程未检测到翼面触地。'))
  const color = ['#116d5c', '#b35025']
  const names = eating
    ? ['口器伸展', '累计摄入']
    : q.scene === 'blank'
      ? ['腿部节律', '水平位置']
      : ['动力肌放电', '胸部离地变化']
  const fields = eating ? [19, 21] : q.scene === 'blank' ? [14, 1] : [11, 3]
  curves = fields.map((c, i) => [c, color[i], max(0.01, ...meta.signals.map((r) => Math.abs(r[c])))])
  $('legend').innerHTML = names
    .map((n, i) => '<span style="color:' + color[i] + '">━ ' + n + '</span>')
    .join('　')
  $('notice').hidden = true
  $('play').disabled = false
  resetCamera()
}
function error(e) {
  $('notice').hidden = false
  $('notice').textContent = '无法读取记录，请通过网站或本地 HTTP 服务打开。' + e.message
}
async function load() {
  const blob = new Blob([Uint8Array.from(atob(a.mesh), (x) => x.charCodeAt(0))])
  const mesh = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const { group, bodies } = createFlyAppearance(a.body, mesh).instantiate('m')
  group.matrixAutoUpdate = true
  group.scale.setScalar(10)
  scene.add(group)
  const bones = []
  for (const [name, [parent, pos, quat, axes]] of Object.entries(a.body.local)) {
    const obj = bodies[name]
    obj.matrixAutoUpdate = true
    if (bodies[parent]) bodies[parent].add(obj)
    obj.position.fromArray(pos)
    const q = new T.Quaternion(quat[1], quat[2], quat[3], quat[0])
    if (axes.some((axis) => !Number.isInteger(axis[3]))) throw Error('关节索引缺失')
    const joints = axes.map(([, v, , address]) => [new T.Vector3(...v), address])
    bones.push([obj, q, joints])
  }
  pose = (states, i) => {
    group.position.set(10 * states[i], 10 * states[i + 1], 10 * states[i + 2])
    group.quaternion.set(states[i + 4], states[i + 5], states[i + 6], states[i + 3])
    for (const [obj, q, joints] of bones) {
      obj.quaternion.copy(q)
      for (const [axis, j] of joints) obj.quaternion.multiply(axisQ.setFromAxisAngle(axis, states[i + j]))
    }
  }
  for (const [key, title] of cases) select.add(new Option(title, key))
  const key = new URLSearchParams(location.search).get('trial')
  if (cases.some((c) => c[0] === key)) select.value = key
  select.onchange = () => {
    select.blur()
    read().catch(error)
  }
  $('play').onclick = () => play(!playing)
  $('back').onclick = () => rewindBy(-1)
  $('next').onclick = () => rewindBy(1)
  $('origin').onclick = resetCamera
  $('speed').onchange = () => {
    if (playing) play(true)
  }
  slider.oninput = () => {
    play(false)
    draw()
  }
  window.onkeydown = (e) => {
    if (e.target instanceof HTMLSelectElement || !clip) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      rewindBy(e.key === 'ArrowLeft' ? -1 : 1)
    }
    if (e.code === 'Space') {
      e.preventDefault()
      play(!playing)
    }
  }
  document.onvisibilitychange = () => {
    if (document.hidden) play(false)
  }
  canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId)
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    yaw -= e.movementX * 0.009
    pitch = max(0.04, min(1.53, pitch + 0.009 * e.movementY))
    draw()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    distance = max(2.1, min(55, distance * Math.exp(e.deltaY * 0.0015)))
    draw()
  }
  plot.onpointerdown = (e) => {
    play(false)
    slider.value = (+slider.max * e.offsetX) / plot.clientWidth
    draw()
  }
  window.addEventListener('resize', resize)
  resize()
  requestAnimationFrame(loop)
  await read()
}
load().catch(error)
