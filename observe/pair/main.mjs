import { cases, blocks, permitted } from './config.mjs'
import { viewer } from './viewer.mjs'
const $ = (x) => document.getElementById(x)
const text = (k, v) => {
  const n = $(k)
  if (n.textContent !== v) n.textContent = v
}
const { max, min } = Math
const unpack = async (str) =>
  new Response(
    new Blob([Uint8Array.from(atob(str), (c) => c.charCodeAt(0))])
      .stream()
      .pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
const query = new URL(location.href)
let client,
  series = null,
  epoch = 0,
  focus = 0,
  run = false,
  live = false,
  stage,
  title = []
const counts = []
function content() {
  const id = $('scene').value
  const { single, probe } = cases[id]
  const male = {
    title: '雄蝇 · MaleCNS / MANC',
    key: 'male',
    lines: [
      '视觉响应',
      'P1',
      'pIP10',
      '振翅声源',
      'aSP22',
      '前足抓握',
      '接合压力',
      'Crz',
      '输精驱动',
      'CDN',
      '终止信号',
      '局部抑制',
      '松开驱动',
    ],
    color: '#ad6728',
  }
  const female = {
    title: '雌蝇 · BANC',
    key: 'female',
    lines: [
      '耳部输入',
      '生殖板开度',
      '后端伸出',
      'SPSN',
      'SAG',
      'pC1',
      'oviIN',
      'oviDN',
      '中继均值',
      'CMU 左',
      'CMU 右',
    ],
    color: '#336b92',
  }
  const organs = {
    title: '雌蝇 · 生殖道',
    key: 'state',
    lines: ['性肽 SP', 'Ovulin', '章鱼胺', 'Lgr3', '子宫负荷', '收缩', '压入深度'],
    color: '#277868',
  }
  const body = (sex) => ({
    title: sex === 'M' ? '雄蝇 · 体内' : '雌蝇 · 体内',
    key: sex,
    lines: ['体内能量', '体水', '胰岛素样', 'AKH'],
    color: sex === 'M' ? '#ad6728' : '#336b92',
  })
  const timer = {
    title: '雄蝇 · 腹部',
    key: 'cell',
    lines: ['CaMKII', 'cAMP', '积分时间 s', '交配饱足'],
    color: '#8771ad',
  }
  title = []
  counts.length = 0
  for (const option of $('block').options) {
    option.hidden = option.disabled = !permitted(id, option.value)
  }
  if ($('block').selectedOptions[0]?.disabled) $('block').value = 'intact'
  function panel(id, specs) {
    const wrap = $(id)
    wrap.replaceChildren()
    for (const a of specs) {
      const group = document.createElement('details')
      group.open = true
      const head = document.createElement('summary')
      head.textContent = a.title
      group.append(head)
      wrap.append(group)
      a.lines.forEach((name, j) => {
        const row = document.createElement('div')
        row.className = 'reading'
        row.innerHTML = '<span>' + name + '</span><span class="meter"><i></i></span><b>—</b>'
        const i = row.querySelector('i')
        i.style.setProperty('--fill', a.color)
        title.push({ key: a.key, j, bar: i, out: row.lastElementChild })
        group.append(row)
      })
    }
    wrap.parentElement.scrollTop = 0
  }
  panel('tissue', single ? [body('F'), organs] : [body('M'), body('F'), organs, timer])
  const signals = single ? [female] : [male, female]
  if (probe)
    signals.push({
      title: '末端反馈',
      key: 'probe',
      lines: ['上行均值', '节律幅度', '周期分量', '局部受阻', '累计推进'],
      color: '#795a92',
    })
  panel('currents', signals)
  $('track').hidden = single
}
function readings() {
  const { frame: f, end, first } = series
  const female = f.poses.at(-1)
  for (const { key, j, bar, out } of title) {
    const set = key === 'M' ? f.poses[0].health : key === 'F' ? female.health : f[key]
    const x = set?.[j]
    const value = key === 'cell' && j === 2 ? x / 28.2 : x
    const reading = x == null ? '—' : x.toFixed(x >= 10 ? 1 : 2)
    if (reading !== out.textContent) {
      bar.style.transform = 'scaleX(' + min(1, max(0, value ?? 0)) + ')'
      out.textContent = reading
    }
  }
  const n = f.poses.length
  const counters =
    n === 1
      ? [
          ['已排卵', f.ovulated],
          ['子宫内', f.uterus],
          ['储精', f.stored],
          ['末端触底', f.touch == null ? '无' : f.touch ? '含糖面' : '无糖面'],
          ['外界卵', f.eggs.length],
        ]
      : [
          ['连续接合', f.duration.toFixed(2) + ' s'],
          ['已转移', f.transferred],
          ['储精', f.stored],
          ['子宫内', f.uterus],
          ['外界卵', f.eggs.length],
        ]
  if (!counts.length) {
    $('headcount').replaceChildren()
    for (const [name] of counters) {
      const n = document.createElement('span'),
        x = document.createElement('b')
      n.append(name, x)
      counts.push(x)
      $('headcount').append(n)
    }
  }
  for (const [i, [, v]] of counters.entries())
    if (counts[i].textContent !== String(v)) counts[i].textContent = v
  const age =
    f.poses.length === 1
      ? f.eggs.length
        ? f.eggs[0].fertilized
          ? '已落下受精卵'
          : '已落下未受精卵'
        : '单雌 · 子宫内已有卵'
      : (f.shear ? '外力分离 · ' : '') + '两体间距 ' + f.distance.toFixed(2) + ' mm'
  text('frameLabel', (stage.webgl ? '' : '俯视 · ') + (f.tick !== end ? '回看 · ' : '') + age)
  const precision = f.t < 1000 ? 2 : 1
  text('clock', f.t.toFixed(precision) + ' s')
  $('clock').title = '第 ' + f.tick + ' 帧 · ' + f.t.toFixed(2) + ' s'
  $('seek').min = first
  $('seek').max = end
  $('seek').value = f.tick
  $('seek').disabled = first === end
  $('prev').disabled = f.tick === first
  $('end').disabled = f.tick === end
  $('next').disabled = false
  text('start', run ? '暂停' : f.tick === 0 ? '启动' : f.tick < end ? '播放' : '继续')
  $('start').disabled = false
}
function send(arg) {
  client?.postMessage({ epoch, ...arg })
}
function reset() {
  const name = $('scene').value
  content()
  const arm = $('block').value
  let seed = Number($('seed').value)
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295 || !$('seed').value) seed = cases[name].seed
  $('seed').value = seed
  for (const [k, v] of Object.entries({ scene: name, cut: arm, seed })) query.searchParams.set(k, v)
  history.replaceState(null, '', query)
  epoch++
  run = false
  live = false
  series = null
  focus = 0
  for (const k of ['prev', 'next', 'end', 'start', 'export', 'seek']) $(k).disabled = true
  stage.reset()
  text('track', '跟随双蝇')
  text('start', '启动')
  text('frameLabel', '加载局部回路…')
  send({ reset: true, seed, name, arm, rate: Number($('speed').value), visible: !document.hidden })
}
function step(shift) {
  if (live) send({ step: shift })
}
function toggle() {
  if (live) send({ run: !run })
}
function error(msg) {
  text('frameLabel', '已停止 · ' + String(msg).slice(0, 112))
  text('start', '停止')
  $('start').disabled = true
  run = false
  live = false
}
async function init() {
  const assets = window.assets
  const [mesh, lod, code] = await Promise.all([assets.mesh, assets.lod, assets.worker].map(unpack))
  stage = viewer($('view'), mesh, lod, assets)
  const file = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  client = new Worker(file)
  client.onerror = (e) => error(e.message)
  client.onmessage = ({ data: m }) => {
    if (m.epoch !== epoch) return
    if (m.error) {
      error(m.error)
      return
    }
    series = m
    run = m.run
    live = true
    stage.draw(m.frame)
    $('export').disabled = false
    readings()
    if (m.ticket) requestAnimationFrame(() => client.postMessage({ epoch: m.epoch, consumed: m.ticket }))
  }
  window.addEventListener('pagehide', () => {
    send({ visible: false })
  })
  document.addEventListener('visibilitychange', () => send({ visible: !document.hidden }))
  window.addEventListener('pageshow', () => send({ visible: !document.hidden }))
  for (const [k, v] of Object.entries(cases)) $('scene').append(new Option(v.name, k))
  for (const [k, v] of Object.entries(blocks)) $('block').append(new Option(v, k))
  const initName = query.searchParams.get('scene'),
    initCut = query.searchParams.get('cut')
  $('scene').value = Object.hasOwn(cases, initName) ? initName : 'encounter'
  $('block').value = Object.hasOwn(blocks, initCut) ? initCut : 'intact'
  $('seed').value = query.searchParams.get('seed') ?? cases[$('scene').value].seed
  $('start').onclick = toggle
  $('restart').onclick = reset
  $('prev').onclick = () => step(-1)
  $('next').onclick = () => step(1)
  $('seek').oninput = (e) => send({ seek: Number(e.target.value) })
  $('end').onclick = () => send({ seek: series.end })
  $('speed').onchange = (e) => send({ rate: Number(e.target.value) })
  $('scene').onchange = () => {
    $('seed').value = cases[$('scene').value].seed
    $('block').value = 'intact'
    reset()
  }
  $('seed').onchange = $('block').onchange = reset
  $('new').onclick = () => {
    $('seed').value = crypto.getRandomValues(new Uint32Array(1))[0]
    reset()
  }
  $('help').onclick = () => {
    send({ run: false })
    $('info').showModal()
  }
  $('close').onclick = () => $('info').close()
  $('zoomin').onclick = () => stage.zoomBy(0.8)
  $('zoomout').onclick = () => stage.zoomBy(1.25)
  $('resetCam').onclick = () => {
    focus = 0
    stage.reset()
    text('track', '跟随双蝇')
  }
  $('track').onclick = () => {
    focus = (focus + 1) % 3
    stage.center(focus)
    text('track', ['跟随双蝇', '跟随雄蝇', '跟随雌蝇'][focus])
  }
  $('export').onclick = () => {
    if (!series) return
    const data = {
      sampleMilliseconds: 10,
      frameIsHistorical: series.end !== series.frame.tick,
      scene: $('scene').value,
      seed: Number($('seed').value),
      lesion: $('block').value,
      ...series.frame,
    }
    data.poses = series.frame.poses.map((p) => ({ ...p, leg: [...p.leg] }))
    data.columns = {
      male: maleLabels(),
      female: 'sound aperture extrusion SPSN SAG pC1 oviIN oviDN interneuron leftCMU rightCMU'.split(' '),
      cell: 'CaMKII cAMP integrationSeconds satiety'.split(' '),
      health: 'energy water insulin akh'.split(' '),
      probe: 'ascending amplitude phaseFraction strain penetration'.split(' '),
      state: 'SP ovulin OA Lgr3 tension contraction indentation'.split(' '),
    }
    const h = document.createElement('a')
    h.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    h.download = 'fruitfly-' + data.seed + '-' + data.tick + '.json'
    h.click()
    setTimeout(() => URL.revokeObjectURL(h.href), 500)
  }
  window.addEventListener('keydown', (e) => {
    if (
      !live ||
      $('info').open ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target.tagName === 'SELECT' ||
      e.target === $('seed')
    )
      return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      step(e.key === 'ArrowRight' ? 1 : -1)
    }
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
      e.preventDefault()
      toggle()
    }
  })
  reset()
}
function maleLabels() {
  return 'retina P1 pIP10 song aSP22 combs seal crz ssft CDN request localInhibition release'.split(' ')
}
init().catch((e) => {
  console.error(e)
  error(e.message)
})
