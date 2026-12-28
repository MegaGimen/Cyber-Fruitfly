import { membrane, signals, feet } from './nerve_readout.mjs'
import { readout as groups } from './rivals.mjs'
import { skinPose } from './skin_pose.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { develop, stages } from './time.mjs'
import { daytime } from '../physiology/sleep.mjs'
import { mean } from '../motor/connect.mjs'
const { max, min } = Math
const size = 1201
function potential(network, ids, count) {
  if (!network.localInputs) return ids.reduce((sum, i) => sum + membrane(network, i), 0) / count
  if (ids.some(i => !network.includes(i))) return null
  return ids.reduce((sum, i) => sum + network.voltageAt(i), 0) / count
}
function snapshot(a) {
  const b = a.brain,
    s = a.stimulus,
    r = a.reproductive,
    t = r.tract
  return {
    id: a.id,
    age: a.age,
    alive: a.alive,
    reason: a.vital.cause,
    nativeSpikes: { ...a.rival.sum },
    peripheralOnly: Boolean(a.rival.core?.localInputs),
    tc: a.rival.counts.v2LN36 ?? 0,
    surface: [
      a.coat.sevenNg ?? 0,
      a.coat.hdNg ?? 0,
      (a.coat.cvaSurface ?? 0) + (a.coat.outsideNg ?? 0),
      a.coat.tractNg ?? 0,
    ],
    relay: a.scentRelay
      ? { input: b.chem, mean: (a.scentRelay.rates.reduce((t, x) => t + x, 0) * a.scentRelay.reference) / 8 }
      : null,
    sites: a.alive && s.sites ? s.sites.slice() : [],
    voltage: a.rival.core
      ? signals.map(([key, , n]) => potential(a.rival.core, groups[key], n))
      : null,
    pose: skinPose(a),
    body: [
      a.e,
      a.thermal.water,
      a.h.insulin,
      a.h.akh,
      a.h.tyramine,
      a.h.itp ?? 0,
      a.sleep.pressure,
      a.maturation.jh ?? a.maturation.e20,
      (a.rival.nose.left ?? 0) / 50,
      (a.rival.nose.right ?? 0) / 50,
      s.ppkSeven ? max(...s.ppkSeven) : (s.tricosene ?? 0),
      s.hd ? max(...s.hd) : 0,
    ],
    neural: [
      b.hunger,
      s.thirst ?? 0,
      b.mn,
      b.mouth.pump,
      b.wings.tonic,
      b.environment.flight.oa,
      b.P1,
      b.sound,
      b.vpo,
      b.ovi,
      mean(b.legs.mdn),
      a.memory.mb.pam ?? 0,
      t ? a.maturation.lk : b.dopamine,
      t ? mean(b.banc.pC1) : b.pCd,
      ...signals.map(([key]) => a.rival.counts[key] ?? 0),
    ],
    food: a.stats.foodNL,
    water: a.stats.waterNL,
    air: a.thorax.air.total,
    asleep: a.sleep.quiet >= 300,
    motion: a.speed,
    awake: a.sleep.wake,
    flight: !!a.thorax.activeFlight,
    contact: a.socialPressure,
    written: a.memory.writes,
    changed: a.memory.changed,
    sperm: t ? t.stored : r.store.sperm,
    received: t ? t.spermReceived : r.store.ejected,
    laid: t?.eggs.length ?? 0,
    ripe: t?.ripe ?? 0,
    uterus: t?.uterus ? 1 : 0,
    used: t?.used ?? 0,
  }
}
function capture(w, delta) {
  const live = w.flies.some((a) => a.alive)
  const done = !live && !w.brood.some((q) => q.stage < 5)
  return {
    ms: w.ms,
    dt: delta,
    light: w.light,
    flies: w.flies.map(snapshot),
    live,
    done,
    temperature: w.env.temperature,
    rho: w.env.rho,
    humidity: w.env.humidity,
    boxes: w.boxes,
    food: w.food.map((f) => ({
      x: f.x,
      y: f.y,
      r: f.r,
      stock: f.amount * 150,
      initial: f.initial * 150,
      pure: f.pure,
      channel: f.channel,
    })),
    brood: w.brood.map((q) => ({
      x: q.x,
      y: q.y,
      stage: q.stage,
      elapsed: q.elapsed,
      span: q.span,
      child: q.child,
      mother: q.mother,
    })),
    bonds: w.links.filter((l) => l.seal.engaged).map((l) => [l.male.id, l.female.id]),
    error: w.maxError,
  }
}
export class Record {
  constructor(id, Room = Community, release = setup, instrument = null) {
    this.w = new Room(release(id))
    this.instrument = instrument
    this.id = id
    this.end = this.current = 0
    this.frames = new Array(size)
    this.frames[0] = capture(this.w, 0)
    this.instrument?.(this.w, this.frames[0])
    this.log = []
  }
  get first() {
    return max(0, this.end - size + 1)
  }
  get frame() {
    return this.frames[this.current % size]
  }
  seek(i) {
    this.current = min(this.end, max(this.first, Math.round(i)))
  }
  read() {
    return {
      id: this.id,
      end: this.end,
      first: this.first,
      cursor: this.current,
      frame: this.frame,
      log: this.log.slice(),
    }
  }
  next() {
    if (this.current < this.end) {
      this.current++
      return
    }
    if (this.frame.done) return
    const w = this.w,
      before = w.ms
    if (this.frame.live) w.step()
    else {
      // Without a living adult there is no controller to skip. Stop at the
      // first stage boundary or one virtual hour, whichever occurs first.
      let delta = 3600000
      for (const q of w.brood)
        if (q.stage < 5) delta = min(delta, max(1, Math.ceil((q.span - q.elapsed) * 1000)))
      w.ms += delta
      w.t = w.ms / 1000
      w.light = daytime(w.t)
      develop(w, delta / 1000)
    }
    const old = this.frame
    this.current = ++this.end
    this.frames[this.current % size] = capture(w, w.ms - before)
    const f = this.frame
    this.instrument?.(w, f)
    const event = (label, subject) => this.log.unshift({ ms: w.ms, index: this.end, label, subject })
    for (const [i, a] of f.flies.entries()) {
      const b = old.flies[i]
      const name = (a.pose.sex === 'M' ? '雄' : '雌') + '蝇 ' + a.id
      if (!b) {
        event(name + ' 羽化')
        continue
      }
      if (!a.alive && b.alive) event(name + ' 生命结束')
      if (a.tc && !this.tcSeen?.has(a.id)) {
        this.tcSeen ??= new Set()
        this.tcSeen.add(a.id)
        event(name + ' v2LN36 首次放电', i)
      }
      const touches = new Set()
      for (const site of a.sites) {
        const code = site.leg + '-' + site.donor
        if (touches.has(code)) continue
        touches.add(code)
        if (!b.sites.some((q) => q.leg === site.leg && q.donor === site.donor)) {
          const chemistry = [site.seven > 0 ? '7-T' : '', site.hd > 0 ? '7,11-HD' : '']
            .filter(Boolean)
            .join('、')
          event(name + ' ' + feet[site.leg] + ' 接触 ' + chemistry + ' · 来源 ' + site.donor, i)
        }
      }
      for (const side of ['L', 'R']) {
        const key = 'il3LN6_' + side
        if (a.nativeSpikes[key] && !b.nativeSpikes[key])
          event(name + ' il3LN6 ' + (side === 'L' ? '左' : '右') + '侧首次局部输出', i)
      }
      for (const key of [
        'VA1v_adPN',
        'F',
        'M',
        'AN09B017e',
        'AN09B017f',
        'AN09B017g',
        'mAL',
        'pC1cluster',
        'LgAG1',
        'AN05B023a',
        'AN05B102a',
        'SS59911',
        'SS86900',
        'SMP054',
        'Tk',
        'AIP',
        'DNpe050',
        'DNp60',
      ])
        if (a.nativeSpikes[key] && !b.nativeSpikes[key])
          event(name + ' ' + (signals.find((q) => q[0] === key)?.[1] ?? key) + ' 首次放电', i)
      if (a.optic && b.optic) {
        if (a.optic.spikes > b.optic.spikes) event(name + ' 中足跳肌脉冲', i)
        if (a.optic.impulse > 0 && b.optic.impulse <= 0) event(name + ' 中足蹬地', i)
      }
      if (a.air > b.air) event(name + ' 离地')
      if (a.alive && b.flight && !a.flight) event(name + ' 落地')
      // Earlier saved chambers didn't select an eater from the event list.
      const eater = w.checkInlet ? i : undefined
      if (a.food > 0 && !b.food) event(name + ' 首次吞下食物', eater)
      if (a.water > 0 && !b.water) event(name + ' 首次吞下独立水源的水', eater)
      if (a.asleep && !b.asleep) event(name + ' 连续静息达到 5 分钟')
      if (a.written && !b.written) event(name + ' 首次更新气味记忆')
      if (a.pose.song > 0.2 && b.pose.song <= 0.2 && this.log.every((e) => e.label !== name + ' 鸣唱'))
        event(name + ' 鸣唱', i)
      if (a.pose.sex === 'F') {
        if (a.received && !b.received) event(name + ' 开始接收精子')
        if (a.used > b.used) event(name + ' 受精')
        if (a.laid > b.laid) event(name + ' 排出一枚卵')
      }
    }
    for (const [m, v] of f.bonds)
      if (!old.bonds.some(([x, y]) => m === x && v === y)) event(m + ' 与 ' + v + ' 接合')
    for (const [m, v] of old.bonds)
      if (!f.bonds.some(([x, y]) => m === x && v === y)) event(m + ' 与 ' + v + ' 分离')
    for (const [i, b] of f.brood.entries()) {
      if (old.brood[i] && old.brood[i].stage !== b.stage) event('子代 ' + (i + 1) + ' · ' + stages[b.stage])
    }
    if (this.log.length > 64) this.log.length = 64
  }
}
