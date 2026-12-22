import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { develop, stages } from './time.mjs'
import { daytime } from '../physiology/sleep.mjs'
import { mean, clip } from '../motor/connect.mjs'
const { max, min, PI } = Math
const size = 1201
function snapshot(a) {
  const b = a.brain,
    s = a.stimulus,
    p = a.body,
    r = a.reproductive,
    u = a.drive,
    m = a.mech,
    t = r.tract
  const leg = new Float32Array(32)
  const step = clip(u.gait ?? 0)
  for (let i = 0; i < 6; i++) {
    leg[i] = m.swing + ([1, 2, 5].includes(i) ? PI : 0)
    leg[i + 6] = step
    leg[i + 12] = clip(1 - 0.48 * (i & 1 ? -1 : 1) * ((u.left ?? 0) - (u.right ?? 0)), 0.45, 1.4)
    leg[i + 18] = a.thorax.flex
    leg[i + 26] = clip(3 * (u.reverse ?? 0))
  }
  return {
    id: a.id,
    age: a.age,
    alive: a.alive,
    reason: a.vital.cause,
    nativeSpikes: { ...a.rival.sum },
    pose: {
      unfold: [a.rival.left, a.rival.right],
      x: a.x,
      y: a.y,
      z: a.z,
      yaw: a.yaw,
      turn: a.turn,
      sex: a.sex,
      alive: a.alive,
      leg,
      wingL: p.left,
      wingR: p.right,
      beat: p.beats,
      pitch: p.pitch,
      jump: m.tension,
      hinge: a.proboscis,
      pump: b.mouth.pump,
      labL: a.command.labL ?? 0,
      labR: a.command.labR ?? 0,
      gulp: b.feeding.swallow,
      bolus: b.feeding.fill,
      groom: b.grooming,
      song: a.muscle.song,
      displays: r.song ? [max(r.song.left, a.rival.left), max(r.song.right, a.rival.right)] : [0, 0],
      flexion: t ? r.sensor.angle : r.engagement.curl,
    },
    body: [
      a.e,
      a.thermal.water,
      a.h.insulin,
      a.h.akh,
      a.h.tyramine,
      a.h.itp ?? 0,
      a.sleep.pressure,
      a.maturation.jh ?? a.maturation.e20,
      a.stimulus.cva ?? 0,
      a.stimulus.tricosene ?? 0,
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
      ...['DA1_lPN', 'DL3_lPN', 'Tk', 'AIP', 'DNpe050', 'DNp60', 'left', 'right'].map(
        (k) => a.rival.counts[k] ?? 0,
      ),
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
  constructor(id) {
    this.w = new Community(setup(id))
    this.id = id
    this.end = this.current = 0
    this.frames = new Array(size)
    this.frames[0] = capture(this.w, 0)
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
      log: this.log.filter((r) => r.index <= this.current),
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
    const event = (label) => this.log.unshift({ ms: w.ms, index: this.end, label })
    for (const [i, a] of f.flies.entries()) {
      const b = old.flies[i]
      const name = (a.pose.sex === 'M' ? '雄' : '雌') + '蝇 ' + a.id
      if (!b) {
        event(name + ' 羽化')
        continue
      }
      if (!a.alive && b.alive) event(name + ' 生命结束')
      for (const key of ['Tk', 'AIP', 'DNpe050', 'DNp60'])
        if (a.nativeSpikes[key] && !b.nativeSpikes[key]) event(name + ' ' + key + ' 首次放电')
      if (a.air > b.air) event(name + ' 离地')
      if (a.alive && b.flight && !a.flight) event(name + ' 落地')
      if (a.food > 0 && !b.food) event(name + ' 首次吞下食物')
      if (a.water > 0 && !b.water) event(name + ' 首次吞下独立水源的水')
      if (a.asleep && !b.asleep) event(name + ' 连续静息达到 5 分钟')
      if (a.written && !b.written) event(name + ' 首次更新气味记忆')
      if (a.pose.song > 0.2 && b.pose.song <= 0.2 && this.log.every((e) => e.label !== name + ' 鸣唱'))
        event(name + ' 鸣唱')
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
