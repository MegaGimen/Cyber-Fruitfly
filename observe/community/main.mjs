import { installGuide } from './guide.mjs'
import { updateAtlas } from './atlas.mjs'
import { readBlock } from './graph_bytes.mjs'
import { unpack } from '../unpack.mjs'
import { updateFeedback, volume } from './feedback.mjs'
import { signals, feet } from '../../unified/nerve_readout.mjs'
import { connectome } from '../world/cns.mjs'
import { viewer } from './view.mjs'
import { presets as normal } from '../../perception/scenes.mjs'
import { presets as withDrops } from '../../meniscus/scenes.mjs'
import { presets as combined } from '../../integrated/room_catalog.mjs'
const presets = window.assets.integrated ? combined : window.assets.drops ? withDrops : normal
import { vision } from './optic.mjs'
import { stages, day } from '../../unified/time.mjs'
const $ = (k) => document.getElementById(k)
const text = (k, v) => {
  if ($(k).textContent !== v) $(k).textContent = v
}
const link = new URL(location.href)
const ids = [
  '储备能量',
  '体水',
  '胰岛素样信号',
  'AKH',
  '酪胺',
  'ITP',
  '睡眠压力',
  'JHB3',
  '左触角 cVA',
  '右触角 cVA',
  '足部 7-T',
  '足部 7,11-HD',
  ...(window.assets.integrated ? ['DSK 调制'] : []),
]
const neurons = [
  '饥饿',
  '口渴',
  '口器驱动',
  '咽泵',
  '飞行维持',
  '章鱼胺 OA',
  '局部 P1',
  '听觉',
  '接受 vpo',
  '产卵 ovi',
  '倒退 MDN',
  '奖赏 PAM',
  '多巴胺',
  'pCd',
  ...signals.map((v) => v[1]),
]
function meters(id, names) {
  const rows = names.map((name, i) => {
    const row = document.createElement('div')
    row.innerHTML = '<div class="row"><span>' + name + '</span><b>—</b></div><div class="meter"><i></i></div>'
    if (name === 'DSK 调制') row.title = '相对饥饿基线的慢性肽信号估计，0 到 1。前足的调制幅度为外推值。'
    if (id === 'phys' && (i === 8 || i === 9))
      row.title = '按触角到同伴腹端的距离估计单个受器每秒增加的放电数'
    if (name.startsWith('il3LN6'))
      row.title = '同一对神经元在该侧 DA1 分区的局部释放事件。电位模式显示局部模型电位。'
    $(id).append(row)
    return [row.querySelector('b'), row.querySelector('i')]
  })
  return (values, voltage = null) =>
    rows.forEach(([el, bar], i) => {
      const potential = voltage && i >= 14
      const x = potential ? voltage[i - 14] : values?.[i]
      const spikes = id === 'signals' && i >= 14
      const title =
        x == null
          ? '—'
          : potential
            ? x.toFixed(2)
            : spikes
              ? x + ' 次'
              : id === 'phys' && i < 2
                ? (x * 100).toFixed(1) + '%'
                : id === 'phys' && (i === 8 || i === 9)
                  ? (x * 50).toFixed(2) + ' Hz'
                  : x.toFixed(3)
      if (el.textContent !== title) {
        el.textContent = title
        const delta = potential ? Math.max(-1, Math.min(1, (x + 52) / 7)) : 0
        bar.style.transform = potential
          ? 'translateX(50%) scaleX(' + delta / 2 + ')'
          : 'scaleX(' + Math.max(0, Math.min(1, (x ?? 0) / (spikes ? signals[i - 14][2] : 1))) + ')'
      }
    })
}
const chemicalLabels = ['体表 7-T', '体表 7,11-HD', '体表 cVA', '体内 cVA']
const levels = chemicalLabels.map((name) => {
  const r = document.createElement('div')
  r.className = 'row'
  r.innerHTML = '<span>' + name + '</span><b>—</b>'
  $('amounts').append(r)
  return r.querySelector('b')
})
const odorView = new Set([
  'ORN_DA1',
  'DA1_lPN',
  'DA1_lPN_L',
  'DA1_lPN_R',
  'ORN_VA1v',
  'VA1v_adPN',
  'v2LN36',
  'pC1cluster',
  'il3LN6_L',
  'il3LN6_R',
  'M_lvPNm45',
  'M_lvPNm43',
  'pIP10',
  'pMP2',
  'dPR1',
])
const footView = new Set([
  'LgAG1',
  'F',
  'M',
  'AN05B023a',
  'AN05B102a',
  'AN09B017e',
  'AN09B017f',
  'AN09B017g',
  'mAL',
  'pC1cluster',
  'pC1_3c',
  'pC1_4a',
  'pC1_4b',
  'Tk',
])
const body = meters('phys', ids),
  brain = meters('signals', neurons)
function when(ms) {
  const s = Math.floor(ms / 1000),
    pad = (n) => String(n).padStart(2, '0')
  return (
    (s >= day ? Math.floor(s / day) + '天 ' : '') +
    (s >= 3600 ? pad(Math.floor(s / 3600) % 24) + ':' : '') +
    pad(Math.floor(s / 60) % 60) +
    ':' +
    pad(s % 60) +
    '.' +
    pad(Math.floor((ms % 1000) / 10))
  )
}
const colors = ['#de6735', '#eca637', '#339adb']
function map(frame, selected) {
  const c = $('map').getContext('2d')
  c.setTransform(3, 0, 0, -3, 156, 96)
  c.fillStyle = '#e1ebe6'
  c.fillRect(-52, -32, 104, 64)
  for (const b of frame.boxes) {
    c.fillStyle = '#75978f'
    c.fillRect(b.left, b.bottom, b.right - b.left, b.top - b.bottom)
  }
  const dot = (v, r, color) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(v.x, v.y, r, 0, Math.PI * 2)
    c.fill()
  }
  for (const f of frame.food) if (f.stock > 0) dot(f, f.r, colors[f.pure ? 2 : f.channel])
  for (const q of frame.brood) if (q.stage !== 5) dot(q, 1, '#986133')
  frame.flies.forEach(({ pose: v }, i) => {
    if (i === selected) dot(v, 2.6, 'white')
    dot(v, 1.65, v.alive ? (v.sex === 'M' ? '#116054' : '#a23867') : '#666')
  })
}
let suggestedPanel = null
let worker,
  stage,
  epoch = 0,
  selected = 0,
  series = null,
  wide = false,
  closeUp = false
const msg = (m) => worker?.postMessage({ epoch, ...m })
function setCamera(all, detail = false) {
  wide = all
  closeUp = detail
  $('mouthView').setAttribute('aria-pressed', String(detail))
  text('mouthView', detail ? '全身' : '口器')
  stage?.reset(wide, closeUp)
  text('overview', wide ? '跟随' : '全景')
}
let loading,
  loaded = false
let connection = null
async function graphMessage(m) {
  if (m.cns === 'part') {
    try {
      if (!/^(nodes|part[0-9]{2})-[0-9a-f]{12}\.gz$/.test(m.path)) throw Error('神经数据路径无效')
      const response = await fetch(new URL('cns/' + m.path, location.href))
      const raw = await readBlock(response, m.length)
      worker.postMessage({ cns: 'bytes', id: m.id, data: raw }, [raw])
    } catch (e) {
      worker.postMessage({ cns: 'bytes', id: m.id, error: e.message })
    }
  } else if (m.cns === 'progress') {
    if (!series) text('state', '载入神经连接 ' + Math.round(100 * m.value) + '%')
  } else if (m.cns === 'ready') {
    loaded = true
    document.body.dataset.cns = m.source ?? (m.resident ? 'memory' : 'cache')
    if (m.source === 'peripheral') {
      document.body.dataset.sensoryCells = String(m.stats.cells)
      document.body.dataset.sensoryPairs = String(m.stats.edges)
    }
    document.body.dataset.hits = String(m.hits)
    connection?.resolve()
    connection = null
  } else if (m.cns === 'failed') {
    connection?.reject(Error(m.error))
    connection = null
  }
}
async function transferGraph() {
  if (assets.central || assets.integrated) {
    return new Promise((resolve, reject) => {
      connection = { resolve, reject }
      worker.postMessage({ cns: 'begin' })
    })
  }
  const index = await fetch(new URL('cns/index.json', location.href))
  if (!index.ok) throw Error('无法读取 MaleCNS 索引')
  const graph = await connectome(
    await index.json(),
    async (name) => {
      const res = await fetch(new URL('cns/' + name, location.href))
      if (!res.ok) throw Error('无法读取 MaleCNS 连接表')
      const bytes = await res.arrayBuffer()
      return new Uint8Array(bytes)[0] === 31 ? unpack(bytes) : bytes
    },
    (f) => {
      if (!series) text('state', '载入神经连接 ' + Math.round(100 * f) + '%')
    },
  )
  worker.postMessage({ graph }, [
    ...new Set(
      Object.values(graph)
        .filter(ArrayBuffer.isView)
        .map((a) => a.buffer),
    ),
  ])
  loaded = true
}
let guide
async function reset() {
  msg({ active: false })
  epoch++
  selected = 0
  suggestedPanel = null
  series = null
  updateAtlas(null)
  text('state', '准备中')
  text('badge', '')
  text('brood', '')
  $('start').disabled = true
  guide?.reset()
  setCamera(!!guide && $('scene').value.startsWith('ball'))
  link.searchParams.set('scene', $('scene').value)
  if (location.protocol !== 'file:') history.replaceState(null, '', link)
  const startEpoch = epoch
  const cfg = presets.find(([id]) => id === $('scene').value)[2]
  if (assets.integrated) stage.rail(cfg.rails?.[0])
  if (!loaded && (assets.central || cfg.flies.length + (cfg.brood?.length ?? 0) > 1)) {
    text('state', '载入神经连接')
    try {
      await (loading ??= transferGraph())
    } catch (e) {
      loading = null
      if (epoch === startEpoch) fail(e)
      return
    }
    if (epoch !== startEpoch) return
  }
  msg({ reset: $('scene').value, rate: Number($('speed').value), visible: !document.hidden })
}
const fmt = (x) => (x > 0 && x < 0.01 ? volume(x) : x.toFixed(2) + ' nL')
const cause = { energy: '能量耗尽', water: '失水', heat: '热损伤', age: '寿命终点' }
function show() {
  if (!series) return
  const { frame: f, active, cursor, end, first } = series
  selected = Math.min(selected, Math.max(0, f.flies.length - 1))
  const a = f.flies[selected]
  guide?.update(f, a)
  if (
    $('fly').options.length !== f.flies.length ||
    $('fly').dataset.scene !== f.flies.map((z) => z.pose.sex).join('')
  ) {
    $('fly').replaceChildren(
      ...f.flies.map((z, i) => new Option((z.pose.sex === 'M' ? '雄' : '雌') + '蝇 ' + z.id, i)),
    )
    $('fly').dataset.scene = f.flies.map((z) => z.pose.sex).join('')
  }
  $('fly').hidden = !a
  $('fly').value = selected
  document.body.classList.toggle('running', active)
  text(
    'state',
    f.done
      ? '已结束'
      : active
        ? cursor < end
          ? '回放'
          : f.live
            ? '运行中'
            : '发育快进'
        : !cursor
          ? '待启动'
          : '已暂停',
  )
  text(
    'climate',
    (f.light ? '明期' : '暗期') +
      ' · ' +
      f.temperature.toFixed(1) +
      ' °C · ' +
      f.humidity.toFixed(0) +
      '% RH',
  )
  text('time', when(f.ms))
  text('start', active ? '暂停' : f.done ? '重新开始' : cursor ? '继续' : '启动')
  $('position').min = first
  $('position').max = end
  $('position').value = cursor
  $('start').disabled = false
  $('prev').disabled = cursor <= first
  $('next').disabled = f.done
  $('live').disabled = cursor === end
  const female = a?.pose.sex === 'F'
  document.body.classList.toggle(
    'rivalSignals',
    !!a && !female && f.flies.some((v) => v.id !== a.id && v.alive && v.pose.sex === 'M'),
  )
  const names = [$('phys').children[7], $('signals').children[12], $('signals').children[13]]
  const labels = !a
    ? ['发育激素', '调节信号', '求偶回路']
    : female
      ? ['20E 合成', 'LK 信号', 'pC1']
      : ['JHB3', '多巴胺', 'pCd']
  names.forEach((el, i) => {
    const span = el.querySelector('span')
    if (span.textContent !== labels[i]) span.textContent = labels[i]
  })
  const canSee = !!a && !female && (assets.central || f.flies.length > 1)
  $('mouthView').disabled = !a || !stage.gl
  if (!a && closeUp) setCamera(false)
  $('channel').hidden = !a
  const channel = $('channel')
  for (const item of channel.options) {
    const local = [
      'auto',
      'basic',
      'optic',
      'drinking',
      'margin',
      'taste',
      'common',
      'atlas',
      'circuit',
      'maintenance',
      'flightCells',
      'airCells',
      'oralCells',
      'waterCells',
      'tractCells',
      'contactCells',
      'wingCells',
      'court',
      'displayCells',
    ].includes(item.value)
    const lacksSignal=['airCells','flightCells','court','displayCells','oralCells','waterCells','tractCells','contactCells','wingCells'].includes(item.value)&&!a?.[item.value]
    item.disabled = item.hidden = lacksSignal || (!local && !canSee)
  }
  if (channel.selectedOptions[0]?.disabled) channel.value = 'auto'
  if (closeUp && channel.value === 'auto') suggestedPanel = assets.drops ? 'taste' : 'drinking'
  if (!suggestedPanel && assets.drops && f.food.some((q) => q.cap)) suggestedPanel = 'taste'
  const probe = f.rails.length > 0 || f.disks.length > 0
  const which =
    assets.integrated && channel.value === 'auto' && !suggestedPanel && !probe
      ? ($('scene').value.startsWith('life') ? 'oralCells'
        : $('scene').value.startsWith('dust') ? 'maintenance'
        : a?.court && f.flies.length>1 ? (f.flies.some(v=>v!==a && v.pose?.sex==='M')?'displayCells':'court')
        : 'circuit')
      : channel.value === 'auto'
        ? (suggestedPanel ?? (f.disks.length>1 && a?.airCells ? 'airCells' : probe ? 'optic' : 'auto'))
        : channel.value
  const optics = !!a && which === 'optic'
  const mapShown = updateAtlas(which, a, series.spatial?.[selected])
  const detail = updateFeedback(which, a) || mapShown
  $('optic').hidden = !optics
  $('signals').hidden = optics || detail
  if (optics) vision(a)
  const native =
    canSee &&
    !optics &&
    !detail &&
    (which === 'auto' ? document.body.classList.contains('rivalSignals') : which !== 'basic')
  const showVoltage = native && which === 'voltage'
  $('signals').classList.toggle('voltage', showVoltage)
  const subset = which === 'foot' ? footView : which === 'odor' || which === 'auto' ? odorView : null
  for (const [i, row] of Array.from($('signals').children).entries()) {
    row.hidden = native ? i < 14 || !!(subset && !subset.has(signals[i - 14][0])) : i >= 14
  }
  $('relay').hidden = !canSee || optics || detail
  if (canSee) {
    $('localP1').parentElement.hidden = !native
    $('spikeP1').parentElement.hidden = native
    text('spikeP1', (a.neural[14 + signals.findIndex((q) => q[0] === 'pC1cluster')] ?? 0) + ' 次')
    text('pnHz', (a.relay?.mean ?? 0).toFixed(2) + ' Hz')
    text('localP1', a.neural[6].toFixed(3))
  }
  $('coat').hidden = !a
  for (const [j, el] of levels.entries()) el.textContent = a ? a.surface[j].toFixed(1) : '—'
  for (const [j, row] of Array.from($('phys').children).entries())
    if (j >= 8 && j < 12) row.hidden = !a || f.flies.length <= 1
  body(a?.body)
  brain(a?.neural, showVoltage ? (a?.voltage ?? signals.map(() => -52)) : null)
  text('ate', a ? fmt(a.food) : '—')
  text('drank', a ? fmt(a.water) : '—')
  text('flights', a ? String(a.air) : '—')
  text('writes', a ? String(a.written) : '—')
  text('plastic', a ? String(a.changed) : '—')
  const brood = f.brood.reduce((acc, x) => {
    acc[x.stage] = (acc[x.stage] ?? 0) + 1
    return acc
  }, {})
  text(
    'brood',
    Object.entries(brood)
      .map(([k, v]) => stages[k] + ' × ' + v)
      .join('　'),
  )
  const label = a?.pose.sex === 'M' ? '转出精子' : '产卵'
  const val = a?.pose.sex === 'M' ? a.received : a?.laid
  if ($('sexinfo').dataset.label !== label) {
    $('sexinfo').innerHTML = '<span>' + label + '</span><b id="repro"></b>'
    $('sexinfo').dataset.label = label
  }
  text('repro', a ? String(val) : '—')
  let facts = []
  if (a) {
    if(f.disks.length>1) facts.push('第二盘 · 距中心 '+f.disks[1].depth.toFixed(0)+' mm')
    else if (f.disks.length) facts.push('箱外暗盘 · 距中心 ' + f.disks[0].depth.toFixed(0) + ' mm')
    else if (f.rails.length) facts.push('箱外球 · X ' + f.rails[0].x.toFixed(1) + ' mm')
    else if (a.age < 3900)
      facts.push(
        '羽化后 ' + (a.age / 60).toFixed(1) + ' 分',
        '翅长 ' + (100 * a.pose.wingRatio).toFixed(1) + '%',
      )
    else facts.push('日龄 ' + (a.age / day).toFixed(2))
    if (closeUp && a.feedback) {
      const { jaw, meal } = a.feedback
      const amount = jaw?.amount ?? 0
      if (amount > 0) facts.push((meal?.type === 'water' ? '取水 ' : '取食 ') + volume(amount))
      if (meal?.food > 0) facts.push('吞食 ' + volume(meal.food))
      if (meal?.water > 0) facts.push('吞水 ' + volume(meal.water))
      if (!amount && !meal?.food && !meal?.water) {
        if (meal?.volume > 0) facts.push('口中 ' + volume(meal.volume))
        else if (jaw?.valve) facts.push('取液前姿态')
        else if (jaw) facts.push('感觉采样')
      }
    }
    if (a.feedback?.taste?.gap < 0) facts.push('头胸可能沾液')
    if (!a.alive) facts.push(cause[a.reason] ?? '死亡')
    else {
      if (a.sites.length)
        facts.push(
          [...new Set(a.sites.map((x) => feet[x.leg]))].join('、') +
            '接触' +
            (a.sites.some((x) => x.hd > 0) ? ' 7,11-HD' : ' 7-T'),
        )
      if (a.asleep) facts.push('休息')
      if (a.flight) facts.push('飞行')
      if (a.contact > 0) facts.push('接合')
      if (a.pose.song > 0.2) facts.push('振翅鸣唱')
      if (a.pose.sex === 'F') facts.push('储精 ' + a.sperm, '子宫卵 ' + a.uterus)
      facts.push('高度 ' + a.pose.z.toFixed(1) + ' mm')
    }
  } else facts.push('无活成虫时仅推进发育时钟')
  if (!stage.gl) facts.push('俯视')
  text('badge', facts.join(' · '))
  if ($('log').open) events()
  stage.draw(f, selected)
  map(f, selected)
}
function fail(e) {
  text('state', '计算暂停')
  text('badge', e.message ?? String(e))
  $('start').disabled = true
  console.error(e)
}
async function init() {
  if (assets.drops) {
    $('channel').add(new Option('味觉与口器', 'taste'), 1)
    const roomTitle = assets.integrated ? '统一果蝇观察室' : assets.central ? '多感官观察室' : '液滴观察室'
    document.querySelector('.brand strong').textContent = roomTitle
    document.title = roomTitle + ' · Cyber-Fruitfly'
    $('notes').classList.add('hasDrops')
    if (assets.integrated) {
      $('channel').add(new Option('感觉与运动', 'circuit'), 1)
      $('channel').add(new Option('停步与取食', 'oralCells'), 2)
      $('channel').add(new Option('六足与飞行', 'flightCells'), 2)
      $('channel').add(new Option('求偶与接合', 'court'), 3)
      $('channel').add(new Option('同伴与展翅', 'displayCells'), 4)
      $('channel').add(new Option('清洁与姿态', 'maintenance'), 5)
      $('channel').add(new Option('水感与体液', 'waterCells'), 3)
      $('channel').add(new Option('起跳与着陆', 'airCells'), 4)
      $('channel').add(new Option('吞咽与吸收', 'tractCells'), 4)
      $('channel').add(new Option('翅感与停振', 'wingCells'), 6)
      $('channel').add(new Option('口器与触觉', 'contactCells'), 4)
      $('channel').add(new Option('局部神经空间图（连续活动）', 'atlas'), 2)
      document.querySelector('.dropsHelp p').textContent =
        presets.length + ' 个场景共用同一个体模型，每步 10 毫秒。局部神经图显示连续活动，数值不等于放电次数。点「怎么看」查看本场景的刺激和观察指标。灰尘、食物和水只有在发生实际接触后才可能转移。'
      document.querySelector('.links a').href =
        'https://github.com/MegaGimen/Cyber-Fruitfly/blob/main/results/integrated/README.md'
      if (!link.searchParams.has('scene')) link.searchParams.set('scene', 'screen')
    }
    if (assets.central) {
      $('notes').classList.add('merged')
      $('channel').add(new Option('中枢空间图', 'atlas'), 1)
      $('channel').add(new Option('中枢放电', 'common'), 1)
    }
  }
  const trials = document.createElement('optgroup')
  trials.label = '接触复验'
  const scents = document.createElement('optgroup')
  scents.label = '同伴气味对照'
  const visionGroup = document.createElement('optgroup')
  visionGroup.label = '复眼与起跳'
  const solo = document.createElement('optgroup')
  solo.label = '独处对照'
  for (const [id, name, cfg] of presets) {
    const group =
      cfg.rails || cfg.disks
        ? visionGroup
        : id.endsWith('Solo')
          ? solo
          : id.startsWith('contact')
            ? trials
            : id.startsWith('scent')
              ? scents
              : $('scene')
    group.append(
      new Option(
        id === 'deposited'
          ? '留存受精卵 · 分养'
          : assets.integrated
            ? name.replace('外轨球', '箱外黑球')
            : name,
        id,
      ),
    )
  }
  $('scene').append(visionGroup, solo, scents, trials)
  if (presets.some(([id]) => id === link.searchParams.get('scene')))
    $('scene').value = link.searchParams.get('scene')
  const requested = link.searchParams.get('channel')
  if (assets.integrated && Array.from($('channel').options).some(item => item.value===requested))
    $('channel').value=requested
  const src = await unpack(assets.worker)
  delete assets.worker
  const [mesh, lod] = await Promise.all([assets.mesh, assets.lod].map(unpack))
  delete assets.mesh
  delete assets.lod
  stage = viewer($('world'), assets, mesh, lod)
  const script = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))
  worker = new Worker(script)
  worker.onerror = (e) => {
    connection?.reject(Error(e.message || '无法载入计算程序'))
    connection = null
    fail(e)
  }
  worker.onmessage = ({ data: m }) => {
    if (m.cns) {
      graphMessage(m)
      return
    }
    if (m.epoch !== epoch) return
    if (m.error) return fail(m.error)
    URL.revokeObjectURL(script)
    series = m
    show()
    if (m.ticket) requestAnimationFrame(() => msg({ ack: m.ticket }))
  }
  $('scene').disabled = false
  $('scene').onchange = reset
  $('channel').onchange = () => {
    if (assets.integrated) {
      const selectedChannel = $('channel').value
      if (selectedChannel === 'auto') link.searchParams.delete('channel')
      else link.searchParams.set('channel',selectedChannel)
      if (location.protocol !== 'file:') history.replaceState(null,'',link)
    }
    suggestedPanel = null
    show()
    $('neural').scrollTop = 0
    $('channel').blur()
  }
  $('fly').onchange = () => {
    suggestedPanel = null
    selected = Number($('fly').value)
    show()
    $('fly').blur()
  }
  $('reset').onclick = reset
  $('start').onclick = () => {
    if (!series) return
    if (series.frame.done) {
      reset()
      msg({ active: true })
      return
    }
    msg({ active: !series.active })
  }
  $('prev').onclick = () => msg({ step: -1 })
  $('next').onclick = () => msg({ step: 1 })
  $('position').oninput = () => msg({ seek: Number($('position').value) })
  $('live').onclick = () => msg({ seek: series.end })
  $('speed').onchange = () => msg({ rate: Number($('speed').value) })
  $('in').onclick = () => stage.zoom(1.35)
  $('out').onclick = () => stage.zoom(1 / 1.35)
  $('overview').onclick = () => {
    setCamera(!wide)
    suggestedPanel = null
    show()
  }
  $('mouthView').hidden = !stage.gl
  $('mouthView').onclick = () => {
    setCamera(false, !closeUp)
    $('neural').scrollTop = 0
    suggestedPanel = null
    show()
    $('mouthView').blur()
  }
  $('panels').onclick = () => {
    if (innerWidth <= 530) document.body.classList.toggle('mobileRead')
    else document.body.classList.toggle('minimal')
  }
  document.addEventListener('visibilitychange', () => msg({ visible: !document.hidden }))
  document.addEventListener('keydown', (e) => {
    if ($('sceneGuide').open || e.target.tagName === 'SELECT' || $('notes').open || $('log').open) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      $(e.key === 'ArrowLeft' ? 'prev' : 'next').click()
    }
    if (e.key === ' ') {
      e.preventDefault()
      $('start').click()
    }
  })
  if (assets.integrated) guide = installGuide(presets, () => msg({ active: false }))
  reset()
}
$('help').onclick = () => {
  msg({ active: false })
  $('notes').showModal()
}
$('close').onclick = () => $('notes').close()
init().catch(fail)

function events() {
  const list = $('history')
  list.replaceChildren()
  if (!series?.log.length) {
    list.textContent = '还没有记录到事件。'
    return
  }
  for (const item of series.log) {
    const b = document.createElement('button')
    b.textContent = when(item.ms) + '　' + item.label
    if (item.index === series.cursor) b.setAttribute('aria-current', 'time')
    b.disabled = item.index < series.first
    b.onclick = () => {
      if (item.subject != null) {
        selected = item.subject
        suggestedPanel = null
        $('neural').scrollTop = 0
        if ($('channel').value === 'auto' && /接触 |AN05B|PPN1|前足 |mAL|vAB3|LgAG1/.test(item.label))
          suggestedPanel = 'foot'
        if ($('channel').value === 'auto' && /中足蹬地|中足跳肌/.test(item.label)) suggestedPanel = 'optic'
        if ($('channel').value === 'auto' && /v2LN36|VA1v|il3LN6/.test(item.label)) suggestedPanel = 'odor'
        if ($('channel').value === 'auto' && /翅缘|WG1 |AN05B102d |ANXXX151 /.test(item.label))
          suggestedPanel = 'margin'
        if (
          $('channel').value === 'auto' &&
          /触水|水首次进入|吞下独立水源|吞下食物|液盘取液/.test(item.label)
        )
          suggestedPanel = assets.drops ? 'taste' : 'drinking'
        if (assets.drops && $('channel').value === 'auto' && /糖液|MN9|Fdg|液滴/.test(item.label))
          suggestedPanel = 'taste'
      }
      msg({ seek: item.index })
      $('log').close()
    }
    list.append(b)
  }
}
$('events').onclick = () => {
  msg({ active: false })
  events()
  $('log').showModal()
}
$('back').onclick = () => $('log').close()
