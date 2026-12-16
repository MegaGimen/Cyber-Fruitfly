import { bootLab, labQuery, stopLab } from './physical-lab.mjs'
import { rightingCases, setupBalance, readings, timelineMs } from './balance.mjs'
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
  ...rightingCases,
  ['loom', '逼近阴影', '阴影在前方扩张。观察中腿起跳和随后的翼拍。'],
  ['loom-noAir', '逼近阴影 · 移除空气', '保留神经放电与翼部动作，移除空气密度和黏度。'],
  ['loom-ifm', '逼近阴影 · 阻断飞行肌', '保留中腿跳肌，阻断 24 个间接飞行肌运动神经元。'],
  ['loom-escape', '逼近阴影 · 阻断逃逸', '环境中的阴影仍然扩张。'],
  [
    'loom-attitude',
    '逼近阴影 · 取消局部反射与静息偏移',
    '整体对照。同时取消局部翼幅、翼面角、行程及抬翼修正和静息偏移，观察翻倒和碰翼。',
  ],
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
let macro = false,
  knob,
  pin,
  macroLabel,
  previousRate = false,
  pitch = 0.41,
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
  const balance = !!clip.columns
  if (balance) {
    const px = w / ((clip.nframes - 1) * clip.dt * 1000),
      x = timelineMs(clip) * px
    ctx.fillStyle = '#f1d1bd'
    ctx.fillRect(x, 0, Math.max(2, px * clip.result.durationMs), h)
    if (clip.result.recovered) {
      const line = x + clip.result.settleMs * px
      ctx.fillStyle = '#78ab96'
      ctx.fillRect(line, 0, 2, h)
    }
  }
  ctx.lineWidth = 2.2
  for (const [column, colour, ceiling] of curves) {
    ctx.strokeStyle = colour
    ctx.beginPath()
    const t = clip.signals
    for (let j = 0; j < t.length; j++) {
      const y = h - 10 - ((balance ? Math.abs(t[j][column]) : t[j][column]) / ceiling) * (h - 20),
        x = ((balance ? j : j + 1) * w) / t.length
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
    ms = frame * (clip.dt || 0) * 1000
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
  if (macro) {
    knob.getWorldPosition(centre)
    centre.lerp(pin.getWorldPosition(macroLabel), 0.64)
  }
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
  if (macro) {
    knob.getWorldQuaternion(axisQ)
    pin.quaternion.copy(axisQ.invert()).multiply(camera.quaternion)
  }
  renderer.render(scene, camera)
  if (clip.preview) return
  $('stamp').textContent = ms.toFixed(1) + ' ms'
  if (clip.columns) {
    const [values, alt] = readings(clip, ms, macro)
    for (let k = 0; k < 4; k++) {
      renderText[k].firstChild.textContent = (alt || labels)[k]
      renderText[k].lastChild.textContent = values[k]
    }
    chart(frame)
    return
  }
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
  start = performance.now() - (Number(slider.value) * 1000 * clip.dt) / Number($('speed').value)
}
function loop(t) {
  if (clip && playing && !clip.preview && !document.hidden) {
    const index = min(+slider.max, max(0, round(((t - start) * Number($('speed').value)) / (1000 * clip.dt))))
    if (index !== +slider.value) {
      slider.value = index
      draw()
    }
    if (index === +slider.max) play(false)
  }
  requestAnimationFrame(loop)
}
function rewindBy(k) {
  if (!clip || clip.preview || select.disabled) return
  play(false)
  slider.value = +slider.value + k
  draw()
}
function resetCamera() {
  setMacro(false)
  const front = clip?.result.axis === 'roll'
  pitch = front ? 0.27 : 0.39
  yaw = front ? 0.54 : -1.39
  distance = front ? 8.5 : 7.8
  draw()
}
function setMacro(on) {
  macro = on
  pin.visible = on
  $('macro').setAttribute('aria-pressed', String(on))
  $('macro').textContent = on ? '看全身' : '看平衡棒'
  if (on) {
    pitch = 0.1
    yaw = 2.88
    distance = 1.8
  }
}
function seek(next) {
  if (!clip) return
  play(false)
  slider.value = next
  draw()
}
function choose(key) {
  select.value = key
  select.blur()
  const param = new URL(location.href)
  if (key !== 'lab') param.search = ''
  param.searchParams.set('trial', key)
  history.replaceState(null, '', param)
  read().catch(error)
}
function labStart() {
  play(false)
  $('notice').hidden = false
  $('notice').textContent = '准备本机计算…'
  $('play').disabled = slider.disabled = true
  $('conditions').hidden = true
  $('macro').hidden = true
  select.disabled = true
}
function resultView(on) {
  for (const key of ['transport', 'caption', 'plot', 'readings', 'conditions']) $(key).hidden = !on
}
function labPreview(message = '') {
  select.disabled = false
  resultView(false)
  slider.value = 0
  $('notice').hidden = true
  $('stimulus').textContent = '初始姿态'
  $('description').textContent =
    message || '选好力矩，点击开始计算。果蝇先受阴影刺激起飞，然后在飞行中受到短暂冲击。'
  $('sampling').textContent = '会同时计算一条无冲击对照。计算结束后可逐帧查看、切换平衡棒特写或导出读数。'
  $('origin').hidden = false
  $('macro').hidden = true
  food.visible = dot.visible = false
  clip = { preview: true, result: {}, nq: a.nq, positions: a.initialPose, signals: [[]] }
  resetCamera()
}
function receive(meta) {
  const last = clip?.result
  const oldTime = Number(slider.value)
  select.disabled = false
  resultView(true)
  resize()
  present(meta, 'lab', last, oldTime)
  const preserve =
    last?.custom &&
    last.axis === meta.result.axis &&
    last.torqueNnm === meta.result.torqueNnm &&
    last.pulseMs === meta.result.pulseMs &&
    last.durationMs === meta.result.durationMs &&
    last.seed === meta.result.seed
  if (!preserve) play(true)
}
async function read() {
  const k = ++request,
    key = select.value
  const last = clip?.result
  const oldTime = Number(slider.value)
  play(false)
  clip = null
  $('conditions').hidden = $('shortcuts').hidden = true
  $('macro').hidden = true
  $('stimulus').classList.remove('pulse')
  $('play').disabled = true
  slider.disabled = true
  $('notice').hidden = false
  $('notice').textContent = '读取关节记录…'
  const lab = key === 'lab'
  if (!lab) stopLab()
  $('lab').hidden = !lab
  $('source').textContent = lab ? 'MuJoCo 本机计算' : 'MuJoCo 物理回放'
  $('suggest').href = lab ? '?trial=roll' : '?trial=lab'
  $('suggest').textContent = lab ? '看回放' : '自己试'
  if (lab) {
    labQuery()
    labPreview()
    return
  }
  resultView(true)
  $('conditions').hidden = true
  resize()
  const res = await fetch('./recordings/' + key + '.bin?v=3')
  if (!res.ok) throw Error('HTTP ' + res.status)
  const buffer = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  if (request !== k) return
  const length = new DataView(buffer).getUint32(0, true)
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
  meta.positions = new Float32Array(buffer, 4 + length)
  present(meta, key, last, oldTime)
}
function present(meta, key, last, oldTime) {
  if (meta.nq !== a.nq || meta.nq * meta.nframes !== meta.positions.length) throw Error('姿态数据不匹配')
  clip = meta
  slider.max = meta.nframes - 1
  slider.value = 0
  slider.disabled = false
  const q = meta.result
  const balancing = q.scene === 'balance'
  const same =
    balancing &&
    last?.axis === q.axis &&
    last?.torqueNnm === q.torqueNnm &&
    last?.pulseMs === q.pulseMs &&
    last?.durationMs === q.durationMs &&
    last?.custom === q.custom &&
    last?.seed === q.seed
  if (balancing !== previousRate) $('speed').value = balancing ? '.025' : '.1'
  previousRate = balancing
  $('macro').hidden = $('conditions').hidden = !balancing
  if (balancing) {
    food.visible = dot.visible = false
    const ui = setupBalance(meta, key, choose, seek)
    labels = ui.labels
    curves = ui.curves
    slider.value = same ? oldTime : 0
    $('notice').hidden = true
    $('play').disabled = false
    if (same) draw()
    else resetCamera()
    return
  }
  $('sampling').textContent =
    '每帧 0.5 毫秒。图中神经读数以 10 毫秒采样，两条曲线分别缩放。这里回放种子 42 的离线仿真。实时观察室从环境输入重新计算每一步。'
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
  knob = bodies.haltere_left
  macroLabel = new T.Vector3()
  const halo = new T.MeshBasicMaterial({
    color: 0xff981d,
    depthTest: false,
    transparent: true,
    opacity: 0.85,
  })
  pin = new T.Mesh(new T.TorusGeometry(0.006, 0.00045, 8, 36), halo)
  pin.renderOrder = 10
  pin.position.set(0.0005, 0.0172, 0.0011)
  pin.visible = false
  knob.add(pin)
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
  bootLab(labStart, receive, labPreview)
  select.add(new Option('自选冲击 · 本机计算', 'lab'))
  for (const [key, title] of cases) select.add(new Option(title, key))
  const key = new URLSearchParams(location.search).get('trial')
  select.value = key === 'lab' || cases.some((c) => c[0] === key) ? key : 'loom'
  $('macro').onclick = () => {
    if (!clip) return
    if (macro) resetCamera()
    else {
      setMacro(true)
      draw()
    }
  }
  select.onchange = () => choose(select.value)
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
    if (
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLInputElement ||
      !clip ||
      clip.preview ||
      select.disabled
    )
      return
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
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
  const pointers = new Map()
  const pinch = () => {
    const [a, b] = pointers.values()
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
  }
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => pointers.delete(e.pointerId)
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    if (pointers.size === 2) {
      const old = pinch()
      pointers.set(e.pointerId, [e.clientX, e.clientY])
      distance = max(macro ? 0.64 : 2.1, min(55, (distance * old) / max(1, pinch())))
      draw()
      return
    }
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    yaw -= e.movementX * 0.009
    pitch = max(0.04, min(1.53, pitch + 0.009 * e.movementY))
    draw()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    distance = max(macro ? 0.64 : 2.1, min(55, distance * Math.exp(e.deltaY * 0.0015)))
    draw()
  }
  plot.onpointerdown = (e) => {
    if (!clip) return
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
