import { ambient, air, limits, temperatureAt } from './world/weather.mjs'
import { scenes } from './catalog.mjs'
import { cube, isCube, permitsCube } from './world/chamber.mjs'
const $ = (id) => document.getElementById(id)
const defaultFront = 'l2'
const round = (v, d = 1) => Number(v.toFixed(d))
const fields = [
  ['temperature', '气温', '°C', 0.1],
  ['humidity', '相对湿度', '%', 1],
  ['pressure', '气压', 'kPa', 0.001],
  ['gradient', '南北温差', '°C', 0.5],
  ['windX', '东西风速', 'mm/s', 1],
  ['windY', '南北风速', 'mm/s', 1],
  ['gust', '阵风幅度', 'mm/s', 1],
]
export function panel(mode, send, freeze, settings) {
  const physical = mode !== 'fast'
  if (location.protocol === 'file:') {
    for (const option of $('clockMode').options) option.disabled = option.value !== 'fast'
    $('clockMode').title = '完整模拟需要通过 HTTP 访问'
  }
  const dialog = $('climate')
  let env,
    wasRunning,
    locked = false,
    defaults,
    energy = 58,
    initialWater, waterDefault,
    portion = 3.4,
    foodAway = false,
    movable = false,
    startRoll = 0,
    grip = 'feedback',
    vision = defaultFront,
    habitat = 'room',
    prelimit = false,
    tdt = physical
  const read = () => ambient(Object.fromEntries(fields.map(([key]) => [key, +$(key).value])))
  const update = () => {
    if (!$('weatherForm').checkValidity()) return
    const v = read(),
      props = air(v.temperature, v.humidity, v.pressure)
    $('gas').textContent = props.rho.toFixed(3) + ' kg/m³'
    $('mu').textContent = (props.mu * 1e6).toFixed(2) + ' µPa·s'
    const roomY = isCube($('habitat').value) ? cube.y : 32
    $('difference').textContent = v.gradient
      ? '南 ' + round(temperatureAt(v, 0, -roomY)) + '°　北 ' + round(temperatureAt(v, 0, roomY)) + '°'
      : '均温'
  }
  const fill = (v) => {
    for (const [key] of fields) $(key).value = v[key]
    update()
  }
  for (const [key, label, unit, step] of fields) {
    const node = document.createElement('label')
    const [lo, hi] = limits[key]
    node.innerHTML =
      '<span>' +
      label +
      '</span><input required type="number" id="' +
      key +
      '" min="' +
      lo +
      '" max="' +
      hi +
      '" step="' +
      step +
      '" aria-label="' +
      label +
      '"><small>' +
      unit +
      '</small>'
    $('weatherFields').append(node)
    $(key).oninput = update
  }
  $('weatherFields').append($('reserveRow'), $('hydrationRow'))
  function warning() {
    $('waterText').textContent = $('initialWater').value + '%'
    $('reserveText').textContent = $('reserve').value + '%'
    const reset =
      $('clockMode').value !== mode ||
      Number($('reserve').value) !== energy ||
      (initialWater !== undefined && Number($('initialWater').value) !== initialWater) ||
      Number($('portion').value) !== portion ||
      Number($('startRoll').value) !== startRoll ||
      $('grip').value !== grip ||
      $('frontMode').value !== vision ||
      $('habitat').value !== habitat ||
      ($('limitMode').value === 'power') !== prelimit ||
      ($('jumpMode').value === 'tdt') !== tdt
    $('weatherWarning').textContent = locked
      ? '回看中。返回最新帧后可改变环境。'
      : reset
        ? '将用相同种子重开。已学习的记忆会清空。'
        : ''
  }
  $('initialWater').oninput = $('reserve').oninput = warning
  $('portion').oninput = warning
  $('jumpMode').onchange = warning
  $('startRoll').onchange = warning
  $('grip').onchange = warning
  $('limitMode').onchange = warning
  $('frontMode').onchange = warning
  $('habitat').onchange = () => {
    warning()
    update()
  }
  function applyQuery(url) {
    for (const [key] of fields) url.searchParams.set(key, env[key])
    url.searchParams.set('mode', mode)
    if (initialWater !== undefined) url.searchParams.set('hydration',initialWater)
    if (energy !== 58) url.searchParams.set('energy', energy)
    if (portion !== 3.4) url.searchParams.set('portion', portion)
    if (startRoll) url.searchParams.set('roll', startRoll)
    if (grip !== 'feedback') url.searchParams.set('grip', grip)
    url.searchParams.set('jump', tdt ? 'tdt' : 'graded')
    url.searchParams.set('vision', vision)
    if (prelimit) url.searchParams.set('limit', 'power')
    if (habitat !== 'room') url.searchParams.set('habitat', habitat)
    if ($('showOdor').checked) url.searchParams.set('scent', '1')
  }
  function close() {
    dialog.close()
    if (wasRunning) freeze(true)
  }
  $('weather').onclick = () => {
    wasRunning = freeze(false)
    fill(env)
    $('clockMode').value = mode
    $('jumpMode').value = tdt ? 'tdt' : 'graded'
    $('startRoll').value = String(startRoll)
    $('grip').value = grip
    $('frontMode').value = vision
    $('habitat').value = habitat
    update()
    $('habitat').disabled = !physical || locked || $('spaceRow').hidden
    $('frontMode').disabled = !physical || locked
    $('limitMode').value = prelimit ? 'power' : 'combined'
    $('limitMode').disabled = !physical || locked
    $('posture').open = !!startRoll || grip !== 'feedback' || prelimit
    $('startRoll').disabled = $('grip').disabled = !physical || locked
    $('portion').value = portion
    $('portion').disabled = !physical || locked || $('portionRow').hidden
    $('jumpMode').disabled = !physical || locked
    if(initialWater!==undefined) $('initialWater').value = initialWater
    $('reserve').value = energy
    $('reserve').disabled = !physical || locked
    warning()
    $('vibrate').disabled = $('shadowNow').disabled = locked || !physical
    $('moveFood').disabled = locked || !physical || !movable
    $('weatherFields').disabled = !physical || locked
    $('resetWeather').disabled = locked || !physical
    $('applyWeather').disabled = locked
    dialog.showModal()
    $('weatherScroll').scrollTop = 0
  }
  $('clockMode').onchange = () => {
    $('weatherFields').disabled = locked || $('clockMode').value === 'fast'
    $('reserve').disabled = locked || $('clockMode').value === 'fast'
    $('jumpMode').disabled = locked || $('clockMode').value === 'fast'
    $('limitMode').disabled = locked || $('clockMode').value === 'fast'
    $('frontMode').disabled = locked || $('clockMode').value === 'fast'
    $('habitat').disabled = locked || $('clockMode').value === 'fast' || $('spaceRow').hidden
    $('startRoll').disabled = $('grip').disabled = locked || $('clockMode').value === 'fast'
    $('portion').disabled = locked || $('clockMode').value === 'fast' || $('portionRow').hidden
    $('moveFood').disabled = locked || $('clockMode').value !== mode || !movable
    warning()
  }
  $('weatherClose').onclick = close
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  $('resetWeather').onclick = () => {
    fill(defaults)
    if(waterDefault!==undefined) $('initialWater').value=waterDefault
    $('reserve').value = 58
    $('jumpMode').value = 'tdt'
    $('startRoll').value = '0'
    $('grip').value = 'feedback'
    $('limitMode').value = 'combined'
    $('frontMode').value = defaultFront
    $('habitat').value = 'room'
    update()
    $('portion').value = 3.4
    warning()
  }
  $('moveFood').onclick = () => {
    if (locked || !physical || !movable) return
    $('moveFood').disabled = true
    send({ foodAway: !foodAway })
    close()
  }
  $('vibrate').onclick = () => { send({shake:true}); close() }
  $('shadowNow').onclick = () => {
    send({ shadow: true })
    close()
  }
  $('weatherForm').onsubmit = (e) => {
    e.preventDefault()
    if (locked) return
    const target = $('clockMode').value
    const water = initialWater === undefined ? undefined : Number($('initialWater').value)
    const next = Number($('reserve').value)
    const nextPortion = Number($('portion').value)
    const nextJump = target !== 'fast' && $('jumpMode').value === 'tdt'
    const nextRoll = target === 'fast' ? 0 : Number($('startRoll').value)
    const nextGrip = target === 'fast' ? 'feedback' : $('grip').value
    const nextLimit = target !== 'fast' && $('limitMode').value === 'power'
    const nextVision = target === 'fast' ? defaultFront : $('frontMode').value
    const nextHabitat = target === 'fast' || $('spaceRow').hidden ? 'room' : $('habitat').value
    const restart =
      next !== energy || water !== initialWater ||
      nextJump !== tdt ||
      nextPortion !== portion ||
      nextRoll !== startRoll ||
      nextVision !== vision ||
      nextLimit !== prelimit ||
      nextHabitat !== habitat ||
      nextGrip !== grip
    startRoll = nextRoll
    grip = nextGrip
    vision = nextVision
    prelimit = nextLimit
    habitat = nextHabitat
    initialWater = water
    energy = next
    portion = nextPortion
    tdt = nextJump
    if (target !== 'fast') env = read()
    if (target !== mode) {
      const url = settings()
      applyQuery(url)
      url.searchParams.set('mode', target)
      location.assign(url.href)
      return
    }
    if (physical && restart) {
      dialog.close()
      send({ restart: true })
      return
    }
    if (physical) send({ env })
    close()
  }
  return {
    setup(id, args) {
      waterDefault = physical && scenes[id].water ? Math.round(scenes[id].initialWater*100) : undefined
      initialWater = waterDefault
      $('hydrationRow').hidden = waterDefault===undefined
      const water = Number(args?.get('hydration'))
      if(waterDefault!==undefined && Number.isInteger(water) && water>=40 && water<=100) initialWater=water
      portion = 3.4
      $('spaceRow').hidden = !physical || !permitsCube(id)
      if ($('spaceRow').hidden) habitat = 'room'
      else if (args) habitat = isCube(args.get('habitat')) ? args.get('habitat') : 'room'
      $('habitat').value = habitat
      if (args) {
        tdt = physical && args.get('jump') !== 'graded'
        prelimit = physical && args.get('limit') === 'power'
        vision = physical && ['static', 'l2'].includes(args.get('vision')) ? args.get('vision') : defaultFront
        grip = physical && ['firm', 'basic'].includes(args.get('grip')) ? args.get('grip') : 'feedback'
        const roll = Number(args.get('roll'))
        if (physical && roll >= 90 && roll <= 270) {
          startRoll = roll
          if (![120, 180, 230].includes(roll))
            $('startRoll').add(new Option('侧倾 ' + roll + '°', String(roll)))
        }
        const dose = Number(args.get('portion') ?? NaN)
        if ((scenes[id].food || scenes[id].water) && physical && dose >= 0 && dose <= 10) portion = Math.round(dose * 100) / 100
        $('showOdor').checked = args.get('scent') === '1'
        const start = Number(args.get('energy'))
        if (Number.isInteger(start) && start >= 5 && start <= 100) energy = start
      }
      $('scentRow').hidden = !physical || !scenes[id].food
      $('portionRow').hidden = $('sourceRow').hidden = !physical || !(scenes[id].food || scenes[id].water)
      movable = foodAway = false
      $('moveFood').disabled = true
      $('available').textContent = ''
      $('portion').value = portion
      const s = scenes[id]
      defaults = ambient({ windX: s.wind || 0, ...s.climate })
      const config = { ...defaults }
      if (args)
        for (const [k, [lo, hi]] of Object.entries(limits)) {
          if (!args.has(k)) continue
          const v = Number(args.get(k))
          if (Number.isFinite(v) && v >= lo && v <= hi) config[k] = v
        }
      env = ambient(config)
      return env
    },
    update(f, a) {
      const atm = f.physics?.air
      locked = f.tick !== f.end || !!f.part
      if (!atm) {
        $('weatherLabel').textContent = '轻量模型'
        return
      }
      $('scentRow').hidden = !f.physics.scent
      if (f.food.length) {
        foodAway = !!f.physics.heldFood
        const amounts = f.physics.heldFood || f.food
        movable = amounts.some((value) => value > 0)
        $('moveFood').textContent = foodAway ? '放回食源' : movable ? '撤走食源' : '已耗尽'
        $('moveFood').disabled = locked || !movable || (dialog.open && $('clockMode').value !== mode)
        $('available').textContent =
          (foodAway ? '已撤走 ' : '场内剩余 ') + amounts.map((value) => +value.toPrecision(4)).join(' / ')
      }
      const x = atm.windX,
        y = atm.windY
      const v = Math.hypot(x, y)
      $('weatherLabel').textContent = round(a.temperature, 1) + '°C'
      $('weatherSpeed').textContent = round(v, 0) + ' mm/s'
      $('weather').title =
        'MuJoCo · ' + atm.rho.toFixed(3) + ' kg/m³ · ' + Math.round(atm.humidity) + '% RH · 点击调整环境'
      $('bodyT').textContent = round(a.bodyTemperature, 2) + '°C'
      $('fluid').textContent = Math.hypot(...a.airForce).toFixed(2) + ' μN'
      $('localT').textContent = a.antennae.map((v) => v.toFixed(2) + '°').join(' / ')
      $('statusEngine').textContent =
        (isCube(habitat) ? '36 cm · ' : '') +
        'MuJoCo' +
        (tdt ? ' + TDT' : '') +
        (f.actual > 0 ? ' · ' + minRatio(f.actual) + '× 实速' : '')
    },
    get env() {
      return env
    },
    get initialEnergy() {
      return energy / 100
    },
    get tdt() {
      return tdt
    },
    get posture() {
      return { ...(initialWater===undefined ? {} : {initialWater:initialWater/100}), startRoll, grip, frontAdapt: vision === 'l2', habitat, prelimit }
    },
    get portion() {
      return portion === 3.4 ? undefined : portion
    },
    applyQuery,
  }
}
function minRatio(rate) {
  return Math.min(1, rate).toFixed(2)
}
