// Time here is sampled at 10 ms. The browser clock controls only how
// rapidly frames are requested. One arena; no rewinding the live state.
import { install as withFeedback } from '../../reproduction/burrow/probe.mjs'
import { LocalCord } from '../../reproduction/detachment.mjs'
import { ReproductivePair } from '../../reproduction/arena.mjs'
import { release, preload } from '../../reproduction/presets.mjs'
import { mean } from '../../motor/connect.mjs'
const { min, max, hypot } = Math
export const length = 1201
import { cases, permitted, shearAt } from './config.mjs'
export function create(name, seed, arm) {
  if (!permitted(name, arm) || !Number.isInteger(seed) || seed < 0 || seed > 4294967295)
    throw RangeError('无效的试验初态')
  const { single, held, probe, mated } = cases[name]
  const cut = arm === 'intact' ? {} : { [arm]: true }
  const cfg = single
    ? {
        seed,
        cut,
        food: [],
        flies: [{ sex: 'F', x: 0, y: 0, yaw: 0.43, energy: 0.86, water: 0.94 }],
        female: { ripe: 1 },
        substrates: [
          { x: 15.1, y: 0, r: 15, compliance: 1, sucrose: 0 },
          { x: -15.1, y: 0, r: 15, compliance: 1, sucrose: 500 },
        ],
      }
    : held
      ? release(4.3, seed, 0.34, -0.07, arm in shearAt ? 'intact' : arm)
      : name === 'different'
        ? release(3, seed, 0, 0, arm)
        : release(5, seed, -0.48, 0.04, arm)
  if (name === 'altered') cfg.female.preFluid = 1
  if (!single) cfg.substrates = [{ x: 0, y: 0, r: 65, compliance: 1, sucrose: 0 }]
  const w = new ReproductivePair(cfg)
  if (w.male && arm !== 'original') w.male.reproductive.cord = new LocalCord()
  if (probe) withFeedback(w)
  if (single) preload(w.female, w.female.reproductive.tract, !!mated, cut)
  return w
}
function pose(a) {
  const b = a.brain,
    f = b.legs,
    c = a.reproductive
  const leg = new Float32Array(32)
  leg.set(f.phase)
  leg.set(f.recruit, 6)
  leg.set(f.stride, 12)
  leg.set(f.extension, 18)
  leg.set(f.lean, 24)
  leg.set(f.rev, 26)
  const q = a.body
  return {
    x: a.x,
    y: a.y,
    z: a.z,
    yaw: a.yaw,
    turn: a.turn,
    v: a.speed,
    leg,
    sex: a.sex,
    alive: a.alive,
    wingL: q.left,
    wingR: q.right,
    beat: q.beats / 27.25,
    pitch: q.pitch,
    jump: q.strain,
    lift: q.lift,
    hinge: b.mouth.hinge,
    labL: b.mouth.lab[0],
    labR: b.mouth.lab[1],
    pump: b.mouth.pump,
    gulp: b.feeding.swallow,
    bolus: b.feeding.fill,
    groom: b.grooming,
    song: a.muscle.song ?? 0,
    displays: c.song ? [c.song.left, c.song.right] : [0, 0],
    flexion: c.sensor?.angle ?? c.engagement?.curl ?? 0,
    health: [a.e, a.thermal.water, a.h.insulin, a.h.akh],
    attitude: a.physical.support,
  }
}
function snapshot(w) {
  const a = w.male,
    f = w.female,
    b = f.brain.banc,
    p = f.reproductive,
    t = p.tract,
    s = a?.reproductive.cord,
    l = w.link,
    m = a?.reproductive.engagement
  const male = a
    ? [
        a.brain.retina,
        a.brain.P1,
        a.brain.pip,
        a.muscle.song,
        m.current,
        w.combs.grasp,
        l.seal,
        s.population,
        s.ssft,
        s.activity,
        s.request ?? s.release,
        s.localGaba ?? 0,
        s.release,
      ]
    : null
  return {
    tick: w.ms / 10,
    t: w.t,
    poses: w.flies.map(pose),
    male,
    female: [
      f.stimulus.sound ?? 0,
      b.aperture,
      b.extrusion,
      mean(b.spsn),
      mean(b.sag),
      mean(b.pC1),
      mean(b.oviIN),
      b.decision,
      mean(b.interneuron),
      ...b.cmu,
    ],
    state: [t.peptide + t.bound, t.ovulin, t.OA, t.Lgr3, t.tension, b.contraction, p.sensor.indent],
    cell: a ? [mean(s.calmodulin), mean(s.camp), s.tau, a.h.satiety] : null,
    touch: p.sensor.contact?.index ?? null,
    shear: w.shear,
    probe: b.ascending
      ? [mean(b.ascending), b.amplitude, b.stroke, p.sensor.strain, p.sensor.penetration]
      : null,
    tip: [p.sensor.x, p.sensor.y, p.sensor.z],
    extension: p.sensor.angle,
    gap: a ? l.separation : null,
    locked: Boolean(l.engaged),
    duration: l.duration,
    stored: t.stored,
    transferred: t.spermReceived,
    used: t.used,
    lost: t.lost,
    residual: a?.reproductive.store.sperm ?? null,
    liquid: t.received,
    ovulated: t.ovulated,
    ripe: t.ripe,
    uterus: !t.uterus ? '空' : t.uterus.fertilized ? '受精卵' : '未受精卵',
    eggs: t.eggs.map((q) => ({ x: q.x, y: q.y, fertilized: q.fertilized, index: q.site })),
    mass: t.free + t.lost + t.used + t.stored - t.spermReceived,
    distance: a ? hypot(a.x - f.x, a.y - f.y, a.z - f.z) : null,
  }
}
export class Record {
  constructor(name, seed, arm) {
    this.w = create(name, seed, arm)
    this.shearAt = shearAt[arm] ?? Infinity
    this.current = this.end = 0
    this.frames = new Array(length)
    this.frames[0] = snapshot(this.w)
  }
  get first() {
    return max(0, this.end - length + 1)
  }
  read() {
    return { frame: this.frames[this.current % length], first: this.first, end: this.end }
  }
  seek(t) {
    this.current = min(this.end, max(this.first, t | 0))
  }
  advance() {
    if (this.current < this.end) {
      this.current++
      return
    }
    this.w.stepPair(+(this.w.t >= this.shearAt))
    this.current = ++this.end
    this.frames[this.end % length] = snapshot(this.w)
    if (this.end % 100 === 0) this.w.female.reproductive.tract.check()
  }
}
