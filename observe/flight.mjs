// Playback only. Every displayed pose comes from a saved MuJoCo configuration.
import * as T from '../node_modules/three/build/three.module.js'
import { anatomy } from './body.mjs'
import { surface } from './floor.mjs'
import { fruit } from './fruit.mjs'
import { readPoses } from './subframes.mjs'
const { sin, cos, atan2, min, max, round, exp, abs } = Math
const $ = (id) => document.getElementById(id)
const clip = (x, lo, hi) => max(lo, min(hi, x))
function decode64(b64) {
  let p = 0
  return new ReadableStream({
    pull(controller) {
      if (p >= b64.length) {
        controller.close()
        return
      }
      const input = atob(b64.slice(p, p + 65536))
      p += 65536
      const part = new Uint8Array(input.length)
      for (let i = 0; i < input.length; i++) part[i] = input.charCodeAt(i)
      controller.enqueue(part)
    },
  }).pipeThrough(new DecompressionStream('gzip'))
}
async function unpack(b64) {
  return new Response(decode64(b64)).arrayBuffer()
}
async function init() {
  const query = new URLSearchParams(location.search)
  const film = query.has('film')
  const righting = window.stored.type === 'righting'
  const vision = window.stored.type === 'vision'
  const extended = window.stored.type === 'long'
  const hall = extended || window.stored.type === 'hall'
  let fullBox = hall && query.get('view') === 'wide'
  const late = window.stored.type === 'late'
  const meal = late || window.stored.type === 'meal'
  const guided = vision || righting || meal || hall
  const sourceChoice = $('sourceChoice')
  const access = meal && !late && ['keep', 'remove', 'return'].includes(query.get('access'))
  let selected = hall
    ? !extended && ['combined', 'disabled', 'ordinary'].includes(query.get('arm'))
      ? query.get('arm')
      : 'power'
    : vision
      ? query.get('vision') === 'static'
        ? 'static'
        : 'l2'
      : righting
        ? ['basic', 'hind'].includes(query.get('grip'))
          ? query.get('grip')
          : 'feedback'
        : access
          ? query.get('access')
          : null
  const tracks =
    righting || vision || hall
      ? window.stored.series
      : access
        ? {
            keep: window.stored.series.drop,
            remove: window.stored.series.withdraw,
            return: window.stored.series.return,
          }
        : null
  const changeTick = tracks?.remove?.move[0]
  const sip = !access && Number(query.get('portion')) !== 0.1
  const tdt = guided || query.get('jump') !== 'graded'
  const model = late ? 'continuous' : meal ? (sip ? 'sip' : 'drop') : tdt ? 'tdt' : 'graded'
  const common = { body: window.stored.body }
  let data = { ...common, ...(tracks ? tracks[selected] : window.stored.series[model]) }
  const offset = data.offset ?? 0
  const meshData = window.stored.mesh,
    lodData = window.stored.lod
  delete window.stored
  $('profile').textContent = tdt ? 'TDT 脉冲收缩' : '渐变收缩'
  const replay = new URL(location.href)
  replay.searchParams.set('jump', tdt ? 'graded' : 'tdt')
  $('compare').href = replay.href
  $('compare').textContent = tdt ? '看渐变收缩' : '看脉冲收缩'
  const site = location.protocol === 'file:' ? 'https://megagimen.github.io/Cyber-Fruitfly/' : './'
  $('recalculate').href = site + '?scene=blank&seed=495&vision=static&jump=' + model
  function linkGrip() {
    $('recalculate').href =
      site +
      '?scene=blank&vision=static&seed=' +
      data.seed +
      '&jump=tdt&grip=' +
      (selected === 'basic' ? 'basic' : 'feedback') +
      (selected === 'hind' ? '&cut=hind15B' : '')
  }
  function linkVision() {
    $('recalculate').href = site + '?scene=blank&seed=' + data.seed + '&jump=tdt&vision=' + selected
    $('recalculate').title = '在观察室里从第 1 帧使用所选模型，接入时刻与这里的对照不同'
    $('recalculate').textContent = '从头启用 ↗'
  }
  function linkHall() {
    $('recalculate').href =
      site +
      '?scene=blank&seed=' +
      data.seed +
      '&jump=tdt&vision=l2&habitat=bands&cut=' +
      data.condition +
      '&limit=' +
      (data.prelimit ? 'power' : 'combined')
  }
  if (hall) {
    document.body.classList.add('hall')
    $('compare').hidden = true
    $('profile').hidden = !film
    const options = [
      ['power', 'PAM · 先限动力'],
      ['combined', 'PAM · 联合限幅'],
      ['disabled', '先限动力 · PAM · 关闭 DNa10'],
      ['ordinary', '先限动力 · 关闭额外 PAM'],
    ]
    sourceChoice.replaceChildren(...options.map(([value, label]) => new Option(label, value)))
    sourceChoice.value = selected
    sourceChoice.setAttribute('aria-label', '比较飞行维持、控高和限幅')
    sourceChoice.hidden = false
    $('profile').textContent = sourceChoice.selectedOptions[0].textContent
    $('subject').textContent = '飞行箱里的连续飞行'
    $('situation').textContent = '36 cm 立方体　横纹墙　试验组'
    $('compare').hidden = film
    $('compare').href = site + (extended ? 'hall.html?event=flight' : 'long.html?event=again')
    $('compare').textContent = extended ? '四组对照' : '75 秒 ↗'
    $('compare').title = extended ? '查看前 12 秒的四种实验条件' : '接着看同一初态 75 秒里的落地和复飞'
    if (extended) {
      sourceChoice.hidden = true
      $('profile').hidden = false
      $('subject').textContent = '75 秒里的起飞和降落'
      $('situation').textContent = '36 cm 横纹箱　PAM 调制　先限动力'
      if (!film) $('profile').hidden = true
    }
    $('readout').hidden = false
    $('slowLabel').textContent = '回看'
    const view = $('switchMeal')
    view.textContent = fullBox ? '跟随' : '全景'
    view.hidden = false
    view.setAttribute('role', 'button')
    view.href = '#view'
    view.onclick = (e) => {
      e.preventDefault()
      fullBox = !fullBox
      view.textContent = fullBox ? '跟随' : '全景'
      zoom = 1
      draw(cursor)
    }
    for (const [i, label] of ['胸部高度', '水平速度', 'DNa10', '共同行程'].entries()) {
      const el = $('levels').children[i]
      el.querySelector('small').textContent = label
      if (i === 2) el.querySelector('em')?.remove()
    }
    $('levels').children[3].title = '实际施加到关节目标的共同行程系数，按 10 ms 取均值'
    linkHall()
  }
  if (vision) {
    $('compare').hidden = true
    $('profile').hidden = !film
    sourceChoice.replaceChildren(
      new Option('60 秒后接入 L2 适应', 'l2'),
      new Option('持续响应 · 对照', 'static'),
    )
    sourceChoice.setAttribute('aria-label', '同一时刻切换前视响应')
    sourceChoice.value = selected
    sourceChoice.hidden = false
    $('profile').textContent = sourceChoice.selectedOptions[0].textContent
    $('subject').textContent = '靠墙之后还会飞吗？'
    $('situation').textContent = '前 60 秒相同　未加暗影'
    $('readout').hidden = false
    $('slowLabel').textContent = '回看'
    for (const [i, label] of ['胸部高度', '正面占据', '起飞抑制', '唤醒 OA'].entries()) {
      const node = $('levels').children[i]
      node.querySelector('small').textContent = label
      node.querySelector('small').removeAttribute('title')
      if (i) node.querySelector('em')?.remove()
    }
    $('levels').children[2].querySelector('small').title = '正前方输入对探索起飞的抑制分量，0 至 0.33'
    linkVision()
  }
  if (righting) {
    document.body.classList.add('righting')
    $('compare').hidden = true
    $('profile').hidden = !film
    sourceChoice.replaceChildren(
      ...[
        ['feedback', '负荷反馈'],
        ['basic', '基础抓附'],
        ['hind', '关闭后足 15B 读出'],
      ].map(([value, label]) => new Option(label, value)),
    )
    sourceChoice.setAttribute('aria-label', '同一时刻比较三种抓附回路')
    sourceChoice.hidden = false
    sourceChoice.value = selected
    $('profile').textContent = sourceChoice.selectedOptions[0].textContent
    $('subject').textContent = '碰壁以后能翻正吗？'
    $('situation').textContent = '种子 ' + data.seed + '　连续记录节选'
    $('readout').hidden = false
    $('slowLabel').textContent = '回看'
    $('strip').querySelector('small').textContent = '背侧轴 · 竖直分量'
    $('trace').setAttribute('aria-label', '背侧竖直分量时间序列，1 表示正立，负值表示倒置')
    $('trace').title = '1 表示背侧朝上，−1 表示背侧朝下。横轴是仿真时刻。'
    for (const [i, label] of ['胸部高度', '背侧压力', '负荷整合', '抓附增强'].entries()) {
      const node = $('levels').children[i]
      node.querySelector('small').textContent = label
      node.querySelector('small').removeAttribute('title')
      if (i) node.querySelector('em')?.remove()
    }
    linkGrip()
  }
  if (meal) {
    document.body.classList.add('meal')
    const other = sip ? '0.1' : '0.01'
    replay.searchParams.delete('jump')
    replay.searchParams.set('portion', other)
    $('compare').href = replay.href
    $('compare').textContent = '换成 ' + Number(other).toFixed(2)
    $('recalculate').href =
      site + '?scene=fruit&seed=495&vision=static&jump=tdt&portion=' + data.portion + '&scent=1'
    $('profile').textContent = '食量 ' + data.portion.toFixed(2)
    $('subject').textContent = '吞咽之后还会飞吗？'
    $('situation').textContent = '单侧果液　无同伴或外加暗影'
    const switchMeal = new URL(location.href)
    switchMeal.search = access ? '?portion=0.1&event=taste' : '?access=remove&event=after'
    $('switchMeal').href = switchMeal.href
    $('switchMeal').textContent = access ? '比较食量' : '撤食对照'
    $('switchMeal').hidden = false
    if (access) {
      $('compare').hidden = true
      $('profile').hidden = !film
      sourceChoice.hidden = false
      sourceChoice.value = selected
      $('profile').textContent = sourceChoice.selectedOptions[0].textContent
      $('subject').textContent = '撤食后还会回来吃吗？'
      $('situation').textContent = '食量 0.10　前 ' + changeTick / 100 + ' 秒条件相同'
      $('recalculate').textContent = '手动试验 ↗'
      $('recalculate').title = '启动后在气温菜单中手动撤走食源'
    }
    if (late) {
      $('subject').textContent = '这次等了多久才复飞？'
      $('profile').textContent = '75 秒连续记录'
      $('situation').textContent = '初始食量 0.10　全程保留食源'
      $('compare').href = site + 'meal.html?access=keep&event=after'
      $('compare').textContent = '撤食对照 ↗'
      $('compare').title = '比较前 24 秒的三组记录'
      $('switchMeal').hidden = true
    } else {
      $('fullMeal').href = site + 'late.html?event=after'
      $('fullMeal').hidden = access ? selected !== 'keep' : sip
    }
    $('readout').hidden = false
    $('mealHormones').hidden = false
    $('slowLabel').textContent = '回看'
    for (const [i, caption] of [
      '胸部高度',
      access ? '场内果液' : '果液剩余',
      '口中液量',
      '累计吞入',
    ].entries()) {
      const row = $('levels').children[i]
      row.querySelector('small').textContent = caption
      row.querySelector('small').removeAttribute('title')
      if (i > 0) row.querySelector('em')?.remove()
    }
    $('levels').title = '液量为相对体积。果面区域代表可饮用的液层。'
  }
  document.body.classList.toggle('film', film)
  const [mesh, lod, raw] = await Promise.all([meshData, lodData, data.poses].map(unpack))
  const n = data.ticks
  function decode(data, raw) {
    const poses = new Float32Array(raw)
    if (!Number.isInteger(n) || n !== data.ticks || poses.length !== data.width * n)
      throw Error('记录长度错误')
    return Array.from({ length: n }, (_, j) => {
      const off = data.width * j,
        q = poses.subarray(off + data.width - data.body.nq, off + data.width)
      const [tick, x, y, z, up, hz, wingL, wingR, speed, airborne, takeoffs, arousal, raise, jump, brake] =
        poses.subarray(off, off + 15)
      const [, , , w, a, b, c] = q
      return {
        tick,
        x,
        y,
        z,
        up,
        hz,
        wingL,
        wingR,
        speed,
        airborne,
        takeoffs,
        brake,
        ...(hall
          ? {
              lpt: poses[off + 26],
              vertical: poses[off + 27],
              rawSweep: poses[off + 28],
              applied: poses[off + 29],
              transfer: poses[off + 30],
              pam: poses[off + 31],
              support: poses[off + 32],
              rim: poses[off + 33],
            }
          : {}),
        ...(vision
          ? {
              arousal,
              front: poses[off + 26],
              input: poses[off + 27],
              transient: poses[off + 28],
              inhibition: poses[off + 29],
              mdn: poses[off + 30],
              adaptive: poses[off + 31],
              support: poses[off + 32],
              rim: poses[off + 33],
            }
          : {}),
        ...(righting
          ? {
              dorsal: max(poses[off + 26], poses[off + 27]),
              leftPad: poses[off + 28],
              rightPad: poses[off + 29],
              load: poses[off + 30],
              grip: poses[off + 31],
              support: poses[off + 34],
              rim: poses[off + 35],
            }
          : {}),
        ...(meal
          ? {
              intake: poses[off + 18],
              energy: poses[off + 19],
              remaining: poses[off + 26],
              setAside: data.move ? poses[off + 40] : 0,
              volume: poses[off + 27],
              sips: poses[off + 28],
              touch: poses[off + 29],
              aperture: poses[off + 30],
              flow: poses[off + 31],
              insulin: poses[off + 32],
              tyramine: poses[off + 33],
              hunger: poses[off + 35],
            }
          : {}),
        alive: true,
        qpos: q,
        yaw: atan2(2 * (w * c + a * b), 1 - 2 * (b * b + c * c)),
      }
    })
  }
  let frames = decode(data, raw)
  const stride = data.subframes,
    nq = data.body.nq
  let fine, pending
  async function readFine(data) {
    if (data.fine) return readPoses(decode64(data.fine), nq, n * stride)
    const response = await fetch('./recordings/' + data.file + '?v=' + data.digest.slice(0, 12), {
      signal: AbortSignal.timeout(60000),
    })
    if (!response.ok) throw Error('无法获取高速记录')
    const bytes = await response.arrayBuffer()
    if (crypto.subtle) {
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
      const hex = Array.from(hash, (x) => x.toString(16).padStart(2, '0')).join('')
      if (data.digest !== hex) throw Error('高速记录校验失败')
    }
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(bytes))
        controller.close()
      },
    }).pipeThrough(new DecompressionStream('gzip'))
    return readPoses(stream, nq, n * stride)
  }
  async function loadFine() {
    if (fine) return true
    $('notice').textContent = '正在读取 0.5 ms 关节记录…'
    try {
      pending ??= readFine(data)
      fine = await pending
      $('notice').textContent = ''
      return true
    } catch (e) {
      pending = null
      $('notice').textContent = '高速记录未载入，仍可按 10 ms 回放。再次点击可重试。'
      setTimeout(() => {
        if (!pending) $('notice').textContent = ''
      }, 4200)
      return false
    }
  }
  const canvas = $('body'),
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(36, 1, 0.04, 440)
  cam.up.set(0, 0, 1)
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: film,
  })
  scene.background = new T.Color(0xe4edea)
  scene.fog = new T.FogExp2(0xe4edea, 0.009)
  const sun = new T.DirectionalLight(0xfff3db, 2.2),
    rim = new T.DirectionalLight(0xfff9e6, 1.36)
  rim.position.set(-3, 2, 1)
  sun.castShadow = true
  const shadow = sun.shadow
  shadow.mapSize.set(1024, 1024)
  shadow.normalBias = 0.003
  shadow.bias = -0.00009
  Object.assign(shadow.camera, { near: 0.1, far: 65 })
  scene.add(sun, sun.target, rim, new T.HemisphereLight(0xe8f4ff, 0xb7a881, 1.45))
  const floor = surface(scene),
    mat = floor.material
  if (hall) floor.userData.enclosure('bands')
  const patch = meal ? fruit() : null
  const touch = meal ? frames.findIndex((r) => r.touch) : -1
  const swallowed = meal ? frames.findIndex((r) => r.intake > 0) : -1
  const depleted = late ? frames.findIndex((r) => r.remaining <= 0) : -1
  const lateFlight = late ? data.bouts.find((b) => b.start > depleted + 1)?.start : null
  if (patch) {
    patch.position.set(23, 6, 0.02)
    scene.add(patch)
  }
  const marks = new T.BufferGeometry(),
    vertices = []
  for (let x = -48; x <= 48; x += 4)
    for (let y = -28; y <= 28; y += 4) {
      const w = x % 12 === 0 && y % 12 === 0 ? 0.093 : 0.028
      vertices.push(x - w, y, 0.006, x + w, y, 0.006, x, y - w, 0.006, x, y + w, 0.006)
    }
  marks.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  scene.add(
    new T.LineSegments(marks, new T.LineBasicMaterial({ color: 0x4b817b, transparent: true, opacity: 0.48 })),
  )
  const tail = new T.BufferGeometry(),
    samples = new T.BufferAttribute(new Float32Array((hall ? n + 1 : 61) * 3), 3).setUsage(T.DynamicDrawUsage)
  tail.setAttribute('position', samples)
  const trail = new T.Line(
    tail,
    new T.LineBasicMaterial({ color: 0x17796e, transparent: true, opacity: 0.53 }),
  )
  trail.frustumCulled = false
  scene.add(trail)
  const marker = hall
    ? new T.Mesh(new T.SphereGeometry(3.7, 14, 10), new T.MeshBasicMaterial({ color: 0xb66417 }))
    : null
  if (marker) scene.add(marker)
  const simple = new T.MeshBasicMaterial({ map: mat.map, color: 0xfff9ec })
  const actor = anatomy(data.body, mesh, lod)(scene, 'M')
  const trace = $('trace'),
    map = $('map')
  const history = map.getContext('2d'),
    pen = trace.getContext('2d')
  const end = n
  const plottedValue = (r) => (righting ? r.up : r.z)
  const top = hall
    ? 360
    : righting
      ? 1
      : access
        ? 40
        : vision
          ? Math.ceil(max(tracks.static.maxZ, tracks.l2.maxZ) / 5) * 5
          : Math.ceil(max(...frames.map((r) => r.z)) / 5) * 5
  // Only the new path segments change as the clock advances. Keep the
  // map trail independent of the food patch and current position marker.
  const mapTrail = document.createElement('canvas')
  mapTrail.width = map.width
  mapTrail.height = map.height
  const ink = mapTrail.getContext('2d')
  let mapSeries,
    through = 0
  function path(i) {
    if (!map.clientWidth) return
    const w = map.width,
      h = map.height
    history.clearRect(0, 0, w, h)
    history.fillStyle = '#597b70'
    history.font = '22px system-ui'
    history.fillText(hall ? '俯视 · 36 cm' : '俯视轨迹', 19, 31)
    history.strokeStyle = '#c0d8cd'
    if (hall) {
      history.strokeRect(22, 43, 198, 198)
      history.fillStyle = '#597b70'
      history.fillText('高度', 262, 31)
      history.fillRect(275, 43, 2, 198)
      for (const level of [0, 180, 360]) {
        const j = 241 - level * 0.55
        history.fillRect(264, j, 24, 1.5)
        history.fillText(level / 10 + ' cm', 298, j + 6)
      }
      history.fillStyle = '#a55f22'
      history.fillRect(254, 238 - frames[i].z * 0.55, 36, 6)
    } else history.strokeRect(12, 43, w - 24, h - 54)
    if (patch) {
      history.beginPath()
      history.arc(w / 2 + patch.position.x * 3.2, 147 - patch.position.y * 3.1, 5.8 * 3.2, 0, 2 * Math.PI)
      history.fillStyle = patch.visible ? '#f5b441' : '#edd6ae55'
      history.fill()
      history.strokeStyle = '#c97420'
      history.stroke()
    }
    const x = (j) => (hall ? 121 + frames[j].x * 0.55 : w / 2 + frames[j].x * 3.2),
      y = (j) => (hall ? 142 - frames[j].y * 0.55 : 147 - frames[j].y * 3.1)
    if (mapSeries !== frames || i < through) {
      mapSeries = frames
      through = 0
      ink.clearRect(0, 0, w, h)
    }
    ink.lineCap = ink.lineJoin = 'round'
    while (through < i) {
      const flying = frames[through + 1].airborne
      ink.lineWidth = flying ? 5 : 3
      ink.strokeStyle = flying ? '#0b7969' : '#c07b32'
      ink.beginPath()
      ink.moveTo(x(through), y(through))
      do {
        through++
        ink.lineTo(x(through), y(through))
      } while (through < i && frames[through + 1].airborne === flying)
      ink.stroke()
    }
    history.drawImage(mapTrail, 0, 0)
    history.beginPath()
    history.arc(x(i), y(i), 8, 0, Math.PI * 2)
    history.fillStyle = '#003f3c'
    history.fill()
  }
  // Draw the static trace once per condition and layout. Clip the dark
  // foreground curve to the current time without scanning the entire log.
  const background = document.createElement('canvas')
  const played = document.createElement('canvas')
  let plotted
  function plot(i) {
    const w = round(trace.clientWidth * 2),
      h = round(trace.clientHeight * 2)
    if (w < 10 || h < 10) return
    const x = (t) => (hall ? 52 : 33) + ((w - (hall ? 88 : 68)) * (t + 1)) / n,
      y = (z) => 17 + ((h - 50) * (1 - z / top)) / (righting ? 2 : 1)
    if (plotted !== frames || w !== trace.width || h !== trace.height) {
      trace.width = background.width = played.width = w
      trace.height = background.height = played.height = h
      plotted = frames
      const pen = background.getContext('2d')
      pen.strokeStyle = '#d7e1dc'
      pen.fillStyle = '#507067'
      pen.lineWidth = 1.5
      pen.font = '21px system-ui'
      pen.textAlign = 'right'
      for (let i = righting ? -1 : 0; i <= top; i += hall ? 120 : righting ? 1 : top > 20 ? 10 : 5) {
        pen.fillText(String(i), hall ? 45 : 27, y(i) + 6)
        pen.beginPath()
        pen.moveTo(x(0), y(i))
        pen.lineTo(x(n - 1), y(i))
        pen.stroke()
      }
      pen.textAlign = 'center'
      const labelStep = late || extended ? (w < 700 ? 2500 : 1500) : (w < 700 ? 400 : 200) * (meal ? 2 : 1)
      for (let k = 0; k <= end; k += labelStep) pen.fillText((k + offset) / 100 + ' s', x(k - 1), h - 4)
      if (vision) {
        const position = x(data.pairedThrough - offset - 1)
        pen.fillStyle = '#b67725'
        pen.fillRect(position - 1, y(top), 2, y(0) - y(top))
        pen.fillText(selected === 'static' ? '不变' : 'L2', position + 21, y(top) + 13)
      }
      if (swallowed >= 0) {
        pen.fillStyle = '#e8a63855'
        pen.fillRect(x(touch), y(top), max(5, x(swallowed) - x(touch)), y(0) - y(top))
        pen.fillStyle = '#a2510c'
        if (!access) pen.fillText('吞咽', x(swallowed), y(top) + 16)
      }
      if (late && depleted >= 0) {
        pen.fillStyle = '#e8a63855'
        pen.fillRect(x(depleted) - 2, y(top), 5, y(0) - y(top))
        pen.fillStyle = '#a2510c'
        pen.fillText('吸尽', x(depleted), y(top) + 16)
      }
      if (access) {
        const ticks = data.move || [changeTick]
        for (const [j, tick] of ticks.entries()) {
          const time = x(tick - 1)
          pen.save()
          pen.setLineDash([5, 4])
          pen.strokeStyle = j ? '#126869' : '#995922'
          pen.beginPath()
          pen.moveTo(time, y(top) + 20)
          pen.lineTo(time, y(0))
          pen.stroke()
          pen.fillStyle = j ? '#126869' : '#83420c'
          const text = selected === 'keep' ? '保留' : j ? '放回' : '撤走'
          pen.fillText(text, time + (ticks.length > 1 && w < 640 ? (j ? 14 : -14) : 0), y(top) + 16)
          pen.restore()
        }
      }
      pen.beginPath()
      frames.forEach((r, j) => pen.lineTo(x(j), y(plottedValue(r))))
      pen.lineTo(x(n - 1), y(0))
      pen.lineTo(x(0), y(0))
      pen.fillStyle = '#498e8022'
      pen.fill()
      for (const [ctx, stroke, width] of [
        [pen, '#87aaa1', 3],
        [played.getContext('2d'), '#0c695d', 4],
      ]) {
        ctx.beginPath()
        frames.forEach((r, j) => ctx.lineTo(x(j), y(plottedValue(r))))
        ctx.strokeStyle = stroke
        ctx.lineWidth = width
        ctx.stroke()
      }
    }
    pen.clearRect(0, 0, w, h)
    pen.drawImage(background, 0, 0)
    const span = x(i)
    pen.drawImage(played, 0, 0, span, h, 0, 0, span, h)
    pen.strokeStyle = '#ad6516'
    pen.lineWidth = 3
    pen.beginPath()
    pen.moveTo(x(i), y(top) - 5)
    pen.lineTo(x(i), y(righting ? -1 : 0))
    pen.stroke()
    pen.fillStyle = '#c77117'
    pen.beginPath()
    pen.arc(x(i), y(plottedValue(frames[i])), 7, 0, 2 * Math.PI)
    pen.fill()
  }
  // Centre the virtual camera using only adjacent samples. No interpolation
  // or filtering is applied to the fly itself.
  function cameraFor(frames) {
    return frames.map((a, i) => {
      let x = 0,
        y = 0,
        z = 0,
        height = 0,
        w = 0
      for (let k = -10; k <= 10; k++) {
        const r = frames[clip(i + k, 0, n - 1)],
          p = exp((-k * k) / 12)
        w += p
        x += p * r.x
        y += p * r.y
        z += p * r.z
        height = max(height, r.z - 0.45 * max(0, abs(k) - 4))
      }
      return [x / w, y / w, z / w, height]
    })
  }
  let camera = cameraFor(frames)
  let index = 0,
    cursor = 0,
    zoom = 1,
    yaw = -1.1,
    tilt = 0.43,
    playing = false,
    speed = 1,
    stamp,
    base
  let lite = false,
    cost = 0
  function draw(k) {
    // Cursor is in units of 10 ms, zero denotes the first full frame.
    const t = fine ? clip(round((k + 1) * stride), 1, n * stride) : clip(round(k) + 1, 1, n) * stride
    cursor = t / stride - 1
    if (!playing) $('play').textContent = cursor === n - 1 ? '重播' : '播放'
    index = Math.ceil(t / stride) - 1
    let a = frames[index]
    if (t % stride) {
      const q = fine.subarray((t - 1) * nq, t * nq)
      const [x, y, z, w, i, j, h] = q
      a = {
        ...a,
        qpos: q,
        tick: offset + t / stride,
        x: 10 * x,
        y: 10 * y,
        z: 10 * z,
        yaw: atan2(2 * (w * h + i * j), 1 - 2 * (j * j + h * h)),
      }
    }
    // Moving a patch changes the external state at the 10 ms boundary,
    // not at the start of the preceding group of half-ms poses.
    if (t % stride && data.move?.includes(frames[index].tick)) {
      a.remaining = frames[index - 1].remaining
      a.setAside = frames[index - 1].setAside
    }
    const history = fullBox ? index : min(index, 60)
    let count = 0
    for (let i = 0; i < history; i++) {
      const r = frames[index - i - 1]
      if (!fullBox && (!r.airborne || !a.airborne)) break
      if (!fullBox && i < 2) continue
      samples.setXYZ(count++, r.x, r.y, r.z)
    }
    tail.setDrawRange(0, count)
    samples.needsUpdate = true
    const [x, y, z, height] = camera[index].map((v, j) =>
      index && t % stride ? v + (camera[index - 1][j] - v) * (index - cursor) : v,
    )
    const scale = max(1, 1.32 / cam.aspect)
    const dist = fullBox
      ? zoom * 1090 * max(1, 0.95 / cam.aspect)
      : hall
        ? zoom * 14.5 * max(1, 0.9 / cam.aspect)
        : zoom * (10.7 + 1.18 * max(0, height - 1.32)) * scale
    const target = fullBox
      ? new T.Vector3(0, 0, 180)
      : hall
        ? new T.Vector3(0.85 * a.x + 0.15 * x, 0.85 * a.y + 0.15 * y, 0.85 * a.z + 0.15 * z)
        : new T.Vector3(x, y, z * (1 - 0.14 * min(1, zoom)) - 0.1)
    const angle = hall ? tilt : tilt + 0.17 * clip((height - 1.32) / 7, 0, 1)
    if (hall) {
      marker.visible = fullBox
      marker.position.set(a.x, a.y, a.z)
      trail.material.opacity = fullBox ? 0.97 : 0.45
      scene.fog.density = fullBox ? 0.00015 : 0.0023
      trail.material.depthWrite = !fullBox
    }
    cam.position
      .set(cos(angle) * cos(yaw), cos(angle) * sin(yaw), sin(angle))
      .multiplyScalar(dist)
      .add(target)
    cam.near = max(0.04, dist * 0.024)
    cam.far = dist + (hall ? 780 : 300)
    cam.lookAt(target)
    cam.updateProjectionMatrix()
    cam.setViewOffset(
      innerWidth,
      innerHeight,
      0,
      innerHeight * (innerHeight < 520 ? 0.08 : 0.067),
      innerWidth,
      innerHeight,
    )
    const radius = clip(4 + z * 0.78, 4, 16)
    Object.assign(shadow.camera, { left: -radius, right: radius, bottom: -radius, top: radius })
    shadow.camera.updateProjectionMatrix()
    sun.target.position.set(a.x, a.y, z * (hall ? 1 : 0.6))
    sun.position.set(a.x + 9, a.y - 12, 23 + z * (hall ? 1 : 0.6))
    const cheap = !film && playing && lite
    renderer.shadowMap.enabled = !cheap && !fullBox
    renderer.shadowMap.type = T.PCFShadowMap
    floor.material = cheap ? simple : mat
    if (patch) patch.visible = a.remaining > 0
    actor.pose(a, a.tick * 0.01, (innerHeight * 4.8) / dist, cheap)
    renderer.render(scene, cam)
    $('height').textContent = a.z.toFixed(1)
    $('beat').textContent = meal ? a.volume.toFixed(4) : a.hz.toFixed(0)
    $('speedVal').textContent = meal ? a.remaining.toFixed(4) : a.speed.toFixed(1)
    $('brake').textContent = meal ? a.intake.toFixed(4) : a.brake.toFixed(2)
    if (meal) {
      $('readout').textContent =
        (a.setAside
          ? '已撤走 ' + a.setAside.toFixed(4)
          : a.flow > 0
            ? '正在吞咽'
            : a.touch
              ? '唇瓣触液'
              : a.remaining <= 0
                ? '果液耗尽'
                : data.move?.[1] && a.tick >= data.move[1]
                  ? '已放回余量'
                  : '果液仍在') +
        '　·　已吞咽 ' +
        a.sips +
        ' 次'
      $('readout').title =
        '胰岛素 ' +
        a.insulin.toFixed(4) +
        '　酪胺 ' +
        (0.7 + 0.3 * a.tyramine).toFixed(4) +
        '　饥饿 ' +
        a.hunger.toFixed(4)
      $('mealHormones').textContent =
        '胰岛素 ' + a.insulin.toFixed(3) + '　酪胺 ' + (0.7 + 0.3 * a.tyramine).toFixed(3)
    }
    if (righting) {
      $('speedVal').textContent = a.dorsal.toFixed(2)
      $('beat').textContent = a.load.toFixed(2)
      $('brake').textContent = a.grip.toFixed(2)
      $('readout').textContent =
        (a.up < 0 ? '背朝下' : a.up > 0.78 && a.support ? '正立支撑' : a.rim ? '接触边界' : '运动中') +
        '　·　后爪 ' +
        a.leftPad.toFixed(2) +
        ' / ' +
        a.rightPad.toFixed(2)
      $('readout').title = '左后足与右后足的接触比例，每 10 ms 更新'
    }
    if (vision) {
      $('speedVal').textContent = a.front.toFixed(2)
      $('beat').textContent = a.inhibition.toFixed(3)
      $('brake').textContent = a.arousal.toFixed(3)
      $('readout').textContent =
        (a.rim ? '接触边界' : a.airborne ? '飞行' : a.support ? '地面支撑' : '无支撑') +
        '　·　' +
        (a.adaptive
          ? 'L2 瞬变 ' + a.transient.toFixed(3)
          : a.tick <= data.pairedThrough
            ? '相同条件'
            : '持续响应')
      $('readout').title =
        '局部 MDN ' + a.mdn.toFixed(3) + (a.adaptive ? '　L2 输入均值 ' + a.input.toFixed(3) : '')
    }
    if (hall) {
      $('beat').textContent = a.vertical.toFixed(2)
      $('brake').textContent = a.applied.toFixed(2)
      $('readout').textContent =
        (a.rim ? '触及边界' : a.airborne ? '飞行' : a.support ? '地面支撑' : '离地') +
        '　·　' +
        (selected === 'ordinary' ? '无额外调制' : 'PAM 占据 ' + a.pam.toFixed(2))
      $('readout').title =
        'LPT ' +
        a.lpt.toFixed(3) +
        '　限幅前 ' +
        a.rawSweep.toFixed(3) +
        '　转向肌系数 ' +
        a.transfer.toFixed(3)
    }
    $('count').textContent = a.takeoffs
    $('now').textContent =
      (a.tick / 100).toFixed(fine ? 4 : 2) + ' / ' + ((n + offset) / 100).toFixed(2) + ' s'
    path(index)
    plot(index)
  }
  function resize() {
    renderer.setPixelRatio(film ? 1 : min(devicePixelRatio, 1.7))
    renderer.setSize(innerWidth, innerHeight, false)
    cam.aspect = innerWidth / innerHeight
    draw(cursor)
  }
  let prev = 0,
    endAt = n - 1,
    action = 0,
    raf
  function advance(t) {
    if (!playing) return
    const rate = fine ? stride : 1
    const tick = min(endAt, base + Math.floor((t - stamp) * speed * 0.1 * rate) / rate)
    if (t - prev > 55 && ++cost > 3) lite = true
    if (cursor !== tick) {
      draw(tick)
      prev = t
    }
    if (tick >= endAt) pause()
    else raf = requestAnimationFrame(advance)
  }
  function pause() {
    action++
    cancelAnimationFrame(raf)
    playing = false
    $('play').textContent = cursor === n - 1 ? '重播' : '播放'
    draw(cursor)
  }
  function play() {
    if (playing) return pause()
    action++
    playing = true
    stamp = performance.now()
    base = cursor === n - 1 ? 0 : cursor
    $('play').textContent = '暂停'
    raf = requestAnimationFrame(advance)
  }
  function manual() {
    endAt = n - 1
    for (const b of document.querySelectorAll('#slow button')) b.setAttribute('aria-pressed', 'false')
  }
  if (tracks)
    sourceChoice.onchange = async () => {
      const key = sourceChoice.value
      sourceChoice.blur()
      if (selected === key || !tracks[key]) return
      pause()
      manual()
      const mine = action
      const target = cursor
      sourceChoice.disabled = true
      $('notice').textContent = '正在切换记录…'
      try {
        // Keep only the active high-rate stream. At an exact 10 ms frame
        // switching needs no new high-rate download, nor a new renderer.
        if (pending && !fine) await pending.catch(() => null)
        if (action !== mine) return
        const next = { ...common, ...tracks[key] }
        const newFrames = decode(next, await unpack(next.poses))
        const exact = Number.isInteger(target) ? null : await readFine(next)
        if (action !== mine) return
        data = next
        selected = key
        $('fullMeal').hidden = righting || key !== 'keep'
        if (righting) linkGrip()
        if (vision) linkVision()
        if (hall) linkHall()
        frames = newFrames
        fine = exact
        pending = null
        camera = cameraFor(frames)
        $('profile').textContent = sourceChoice.selectedOptions[0].textContent
        draw(target)
        if (location.protocol !== 'file:') {
          const url = new URL(location.href)
          url.searchParams.delete('event')
          url.searchParams.set(hall ? 'arm' : vision ? 'vision' : righting ? 'grip' : 'access', selected)
          if (hall) url.searchParams.set('view', fullBox ? 'wide' : 'follow')
          url.searchParams.set('at', ((target + 1 + offset) / 100).toFixed(4))
          window.history.replaceState(null, '', url)
        }
      } catch (e) {
        $('notice').textContent = '无法切换记录，请重试。'
      } finally {
        sourceChoice.value = selected
        sourceChoice.disabled = false
        if ($('notice').textContent === '正在切换记录…') $('notice').textContent = ''
      }
    }
  $('play').onclick = () => {
    manual()
    play()
  }
  $('speed').onclick = () => {
    manual()
    speed = speed === 1 ? (extended ? 4 : 0.25) : speed === 4 ? 0.25 : speed === 0.25 ? 0.5 : 1
    $('speed').textContent = speed + '×'
    stamp = performance.now()
    base = cursor
  }
  if (guided) {
    const changeFrame = vision ? data.pairedThrough - offset - 1 : 0
    const later = vision ? tracks.l2.bouts.find((b) => b.start > data.pairedThrough) : null
    const reference = later ? later.start - offset - 1 : -1
    const nearLid = hall && !extended ? tracks.combined.nearLid : -1
    for (const [label, offset, rate, span] of hall
      ? [
          ['起飞', max(0, (tracks.power.bouts[0]?.start ?? 35) - 35), 1, n],
          extended
            ? ['落地复飞', max(0, (tracks.power.bouts[0]?.last ?? 60) - 60), 1, n]
            : ['近顶对照', nearLid, 0.25, 120],
        ]
      : vision
        ? [
            ['60 秒', changeFrame, 1, n],
            ['离地对照', reference, 0.25, 110],
          ]
        : righting
          ? [
              ['碰壁', frames.findIndex((r) => r.rim > 0), 0.25, 120],
              ['翻身', frames.findIndex((r) => r.up < 0), 1, n],
            ]
          : [
              late ? ['吸尽', depleted, 0.125, 65] : ['触液', touch, 0.125, 90],
              late
                ? ['复飞', lateFlight ? lateFlight - 180 : -1, 1, n]
                : access
                  ? ['第 ' + changeTick / 100 + ' 秒', changeTick - 1, 1, n]
                  : ['餐后', swallowed, 1, n],
            ]) {
      const button = document.createElement('button')
      button.textContent = label
      button.setAttribute('aria-pressed', 'false')
      button.disabled = offset < 0
      $('slow').append(button)
      button.onclick = () => {
        pause()
        manual()
        button.setAttribute('aria-pressed', 'true')
        speed = rate
        $('speed').textContent = speed === 1 ? '1×' : speed === 0.25 ? '1/4×' : '1/8×'
        zoom = hall ? 1 : righting ? 0.82 : rate === 1 ? 1 : 0.62
        draw(offset - (access && rate === 1 ? 70 : 18))
        endAt = min(n - 1, offset + span)
        play()
      }
    }
  }
  for (const [i, bout] of (guided ? [] : data.bouts).entries()) {
    const button = document.createElement('button')
    button.textContent = String(i + 1)
    button.title = '第 ' + (i + 1) + ' 次离地 · ' + (bout.start / 100).toFixed(2) + ' s · 1/40 倍速'
    button.setAttribute('aria-label', button.title)
    button.setAttribute('aria-pressed', 'false')
    $('slow').append(button)
    button.onclick = async () => {
      pause()
      const mine = action
      if (!(await loadFine()) || action !== mine) return
      manual()
      button.setAttribute('aria-pressed', 'true')
      speed = 0.025
      $('speed').textContent = '1/40×'
      draw(bout.start - 13)
      endAt = min(n - 1, bout.start + 11)
      play()
    }
  }
  const seek = (e) => {
    const rect = trace.getBoundingClientRect()
    const fraction = (e.clientX - rect.left - 16.5) / (rect.width - 34)
    draw(fraction * n - 1)
  }
  trace.onpointerdown = (e) => {
    manual()
    pause()
    trace.setPointerCapture(e.pointerId)
    seek(e)
  }
  trace.onpointermove = (e) => {
    if (trace.hasPointerCapture(e.pointerId)) seek(e)
  }
  const pointers = new Map()
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
  }
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => pointers.delete(e.pointerId)
  canvas.onpointermove = (e) => {
    const prior = pointers.get(e.pointerId)
    if (!prior) return
    const { clientX: x, clientY: y } = e
    if (pointers.size === 2) {
      const [u, v] = [...pointers.values()].find((p) => p !== prior)
      zoom = clip((zoom * Math.hypot(prior[0] - u, prior[1] - v)) / max(1, Math.hypot(x - u, y - v)), 0.32, 5)
    } else {
      yaw -= (x - prior[0]) * 0.01
      tilt = clip(tilt + (y - prior[1]) * 0.008, -0.13, 1.3)
    }
    pointers.set(e.pointerId, [x, y])
    draw(cursor)
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom = clip(zoom * exp(e.deltaY * 0.001), 0.32, 5)
    draw(cursor)
  }
  async function step(dir, half) {
    manual()
    pause()
    const mine = action
    if (half && (!(await loadFine()) || mine !== action)) return
    draw(cursor + dir / (half ? stride : 1))
  }
  $('next').onclick = () => step(1, true)
  $('prev').onclick = () => step(-1, true)
  document.onkeydown = (e) => {
    if (e.target === sourceChoice) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      step(e.key === 'ArrowRight' ? 1 : -1, e.shiftKey)
    } else if (e.code === 'Space' && !e.repeat) {
      e.preventDefault()
      manual()
      play()
    }
  }
  document.onvisibilitychange = () => {
    if (document.hidden) pause()
  }
  window.addEventListener('resize', resize)
  resize()
  if (film) {
    // Offline capture follows the measured clock. Slow motion uses every
    // half-millisecond pose in the selected interval, with no warping.
    const title = $('profile').textContent
    let inset
    if (hall && query.get('inset') === '1') {
      const pane = document.createElement('canvas')
      pane.width = pane.height = 600
      pane.setAttribute('aria-label', '飞行箱全景与已经经过的轨迹')
      pane.style.cssText =
        'position:fixed;right:4vw;top:25vh;width:min(23vw,44vh);border:1px solid #75958780;border-radius:18px;background:#e4edea;box-shadow:0 7px 18px #21544112'
      document.body.appendChild(pane)
      inset = pane.getContext('2d')
      $('profile').textContent = title + '　·　实速回放'
    }
    function record(k) {
      if (inset) {
        const oldZoom = zoom
        zoom = 1
        fullBox = true
        draw(k)
        const edge = Math.round(innerHeight * 0.85)
        inset.drawImage(
          canvas,
          Math.round((innerWidth - edge) / 2),
          Math.round(innerHeight * 0.01),
          edge,
          edge,
          0,
          0,
          600,
          600,
        )
        fullBox = false
        zoom = oldZoom
      }
      draw(k)
    }
    window.captureTick = (k) => record(k - 1)
    window.captureSubframe = async (k) => {
      if (!fine && !(await loadFine())) throw Error('无法载入高速姿态')
      if (!Number.isInteger(k) || k < 1 || k > stride * n) throw RangeError('子帧超出范围')
      $('profile').textContent =
        title + (hall ? '　·　翼拍慢放' : '　·　复飞慢放') + '　1/40×　·　0.5 ms / 帧'
      zoom = 0.79
      record(k / stride - 1)
    }
  }
  if (guided && !film && query.has('at')) {
    const ts = Number(query.get('at')) - offset / 100
    if (ts > 0 && ts <= n / 100) {
      const k = round(ts * 100 * stride)
      if (k % stride) await loadFine()
      draw(k / stride - 1)
    }
  }
  $('loading').hidden = true
  const bout = hall
    ? ['flight', extended ? 'again' : 'ceiling'].indexOf(query.get('event')) + 1
    : vision
      ? ['change', 'after'].indexOf(query.get('event')) + 1
      : righting
        ? ['impact', 'roll'].indexOf(query.get('event')) + 1
        : meal
          ? ['taste', 'after'].indexOf(query.get('event')) + 1
          : Number(query.get('bout'))
  if (!film && !(guided && query.has('at')) && Number.isInteger(bout) && bout > 0)
    document.querySelectorAll('#slow button')[bout - 1]?.click()
}
init().catch((e) => {
  $('loading').textContent = '无法读取记录 · ' + e.message
  console.error(e)
})
