import { bindLife, guard, rhythm } from '../../physiology/embodiment.mjs'
import { reserves } from '../../endocrine/reserves.mjs'
import { hydration } from '../../endocrine/hydration.mjs'
import { Notum } from '../../motor/notum.mjs'
import { Grooming } from '../../motor/grooming.mjs'
import { Recovery } from '../../motor/recovery.mjs'
import { Grasp } from '../../motor/grasp.mjs'
import {Attachment} from '../../motor/attachment.mjs'
import { FeedbackGrip } from '../../motor/traction.mjs'
import { Fluctuation } from '../../motor/reorient.mjs'
import { WaterDemand } from '../../motor/thirst.mjs'
import { LocalSearch } from '../../motor/local-search.mjs'
import { OdorHistory } from '../../motor/odor-history.mjs'
import { Initiation } from '../../motor/initiation.mjs'
import { FlightModulation, extractCircuit } from '../../motor/maintenance.mjs'
import { OralFeedback } from '../../motor/oral.mjs'
import { JumpMuscle } from '../../motor/jump.mjs'
import { SensorimotorNetwork, eye } from './whole.mjs'
import { ChamberImage, cube, isCube, permitsCube } from './chamber.mjs'
import { FlightRecord } from './flights.mjs'
import { Retina } from './retinal.mjs'
import { Volatiles } from './volatiles.mjs'
import { Hinge } from './effector.mjs'
import { create, scenes } from '../scenes.mjs'
import { Solver } from './solver.mjs'
import { EnvironmentCircuit, CourtshipWings, WindCircuit } from '../../motor/periphery.mjs'
import { weather, ambient, antennae, thermalBody, heat, temperatureAt, sweepLoad } from './weather.mjs'
import { dt } from '../../endocrine/life.mjs'
const { sin, cos, min, max, hypot, abs, exp } = Math
function source(w, x, y, z) {
  return w.food.find((f) => f.amount > 0 && hypot(x - f.x, y - f.y) < f.r && z < 0.25)
}
function prepare(a, rig) {
  const q = rig.sensors(),
    h = rig.d.xmat,
    j = rig.rig.bodyID * 9
  const { x, y, z, yaw, rotation, speed, contact } = q
  const p = a.body
  Object.assign(a, { x, y, z, yaw, turn: rotation, speed, vz: rig.d.qvel[2] * 10 })
  p.vx = rig.d.qvel[0] * 10
  p.vy = rig.d.qvel[1] * 10
  p.rot = rotation
  a.physical ??= { wingHits: 0, bumps: 0, meet: new Set(), flights: new FlightRecord() }
  Object.assign(a.physical, {
    senses: q,
    pads: contact,
    up: h[j + 8],
    pose: rig.d.qpos,
    roll: h[j + 7],
    thZ: rig.d.qpos[2] * 10,
  })
  const model = rig.rig
  const xyz = (i) => Array.from(rig.d.geom_xpos.subarray(i * 3, i * 3 + 3), (t) => t * 10)
  if(a.notum)a.physical.localFrame=h.slice(j,j+9)
  a.physical.arista = model.antennaGeom.map(xyz)
  a.physical.tail = xyz(model.tailGeom)
  a.physical.head = xyz(model.frontGeom)
  const r = rig.reflex.state
  Object.assign(a.physical, {
    pitchRate: r.p,
    rollRate: r.r,
    bank: r.ir,
    pitch: r.ip,
    haltere: rig.rig.parts.map((x) => rig.d.qpos[x[0]]),
  })
}
function taste(w, a, q) {
  let mouth = null,
    sweet = 0,
    texture = 0
  const tarsal = [0, 0, 0, 0, 0, 0]
  const waterLips = [0,0]
  let waterFoot = 0
  const lipTouch = [0, 0]
  for (const [j, v] of q.lips.entries()) {
    const food = source(w, ...v)
    if (food) {
      if (food.pure) waterLips[j] = 1
      lipTouch[j] = 1
      if (!food.dry) mouth = food
      sweet = max(sweet, food.sweetness)
      texture = 1
    }
  }
  for (const [i, v] of q.pads.entries()) {
    const food = source(w, ...v)
    if (food && q.contact[i] > 0) {
      if (food.pure && i < 2) waterFoot = max(waterFoot, Math.sqrt(min(1,q.contact[i])))
      tarsal[i] = food.sweetness * Math.sqrt(min(1, q.contact[i]))
      texture = 1
    }
  }
  return { mouth, sweet, texture, tarsal, lipTouch, waterLips, waterFoot }
}

export class Embodiment {
  constructor(runtime, w, cfg = {}) {
    this.runtime = runtime
    this.world = w
    this.options = cfg
    this.env = ambient({ windX: w.wind, windY: w.windY, ...cfg.env })
    this.air = weather(this.env, 0)
    const scented = w.food.filter(f => !f.pure && !f.dry)
    this.volatiles = scented.length && !w.cut.staticOdor ? new Volatiles(scented, w.boxes, this.air) : null
    this.solver = new Solver(
      { ...runtime, G: { ...runtime.G, stroke_gain: cfg.gain ?? 1.09 } },
      w.flies,
      w.boxes,
      w.enclosed,
      null,
      w.bounds,
    )
    this.flex = w.cut.rigidWings ? 0 : (cfg.flex ?? 0.00056)
    this.solver.membrane(this.flex)
    this.solver.trace = !!cfg.trace
    this.solver.fullContact = !!cfg.fullContact
    this.solver.passiveWalls = w.variant === 'passive'
    this.windTravel = [0, 0]
    this.count = 0
    this.shadow = scenes[cfg.id]?.shadow
    if (cfg.startRoll) {
      // Initial condition for the optional dorsal contact test, once
      // before binding any controller. Angles are in degrees.
      const q = this.solver.flies[0].d.qpos
      const G = runtime.G,
        half = (cfg.startRoll * Math.PI) / 360
      const yaw = w.flies[0].yaw / 2
      q[2] = 0.111
      q[3] = cos(yaw) * cos(half)
      q[4] = cos(yaw) * sin(half)
      q[5] = sin(yaw) * sin(half)
      q[6] = sin(yaw) * cos(half)
      for (const k of G.idx) q[k] = G.override.qpos_spring[k]
      runtime.mj.mj_forward(this.solver.m, this.solver.d)
    }
    this.bind()
  }
  bind() {
    const { world: w, runtime, options: cfg } = this
    for (const [i, a] of w.flies.entries()) {
      const rig = this.solver.flies[i]
      if (a.physical) {
        prepare(a, rig)
        continue
      }
      a.hinge = Object.assign(new Hinge(runtime.G), cfg.effector)
      if (cfg.prelimit) a.hinge.prelimit = true
      if (!w.cut.oldOral) a.oral = new OralFeedback()
      if (cfg.tdt) a.tdt = new JumpMuscle(w.cut)
      if (w.cut.protraction) a.hinge.protraction = 0
      if (w.cut.shortening) a.hinge.shortening = 0
      for (const cut in w.cut) if (w.cut[cut]) rig.reflex.configure(cut)
      a.eye = new Retina(cfg.frontAdapt)
      if(cfg.pulvilli)a.attachment=new Attachment(cfg.pulvilli)
      if (w.bounds) a.chamber = new ChamberImage(cfg.habitat, runtime.graph ? eye : [])
      a.court = new CourtshipWings()
      if (scenes[cfg.id]?.debris !== undefined) a.dust = scenes[cfg.id].debris
      a.care = new Grooming()
      const regional=cfg.regional??scenes[cfg.id]?.regional
      if(regional){
        a.dust=regional.head
        a.notum=new Notum(regional.back)
      }
      a.windSense = new WindCircuit()
      a.recovery = Object.assign(new Recovery(), cfg.recovery)
      if (cfg.grip === true || cfg.grip === 'firm') a.grip = new Grasp()
      else if (cfg.grip === undefined || cfg.grip === 'feedback') a.grip = new FeedbackGrip(w.cut)
      if (runtime.graph) {
        a.cord = new SensorimotorNetwork(runtime.graph, w.cut, cfg.network)
        a.cord.rostrum = runtime.G.rostrum
      }
      a.brain.environment = new EnvironmentCircuit()
      a.brain.environment.flight = Object.assign(new Initiation(), cfg.launch)
      if (cfg.history) a.brain.environment.flight.history = new OdorHistory()
      if (cfg.spatial) a.brain.searchMap = new LocalSearch(!w.cut.noPFNBalance)
      if(cfg.fluctuation)a.brain.tonicNoise=new Fluctuation(cfg.seed??w.seed,a.id)
      if(cfg.osmotic)a.demand=new WaterDemand()
      if (a.cord && w.cut.slowPAM) {
        a.brain.environment.flight.maintenance = new FlightModulation(
          a.cord.core,
          extractCircuit(runtime.graph),
        )
      }
      bindLife(w,a,{...cfg,clock:cfg.clock??scenes[cfg.id]?.clock})
      a.thermal = thermalBody(a, temperatureAt(this.env, a.x, a.y))
      const initialWater = cfg.initialWater ?? scenes[cfg.id].initialWater
      if (initialWater !== undefined) {
        hydration(a.thermal, initialWater)
        reserves(a)
      }
      prepare(a, rig)
      antennae(w, a, {}, this.air)
    }
  }
  grow() {
    const previous = this.solver,
      w = this.world
    const next = new Solver(previous.runtime, w.flies, w.boxes, w.enclosed, previous)
    for (const flag of ['fullContact', 'trace', 'passiveWalls']) next[flag] = previous[flag]
    next.membrane(this.flex)
    this.solver = next
    this.bind()
    previous.dispose()
  }
  change(env) {
    this.env = env
    this.air = weather(env, this.world.t)
    for (const a of this.world.flies) {
      a.thermal.air = temperatureAt(env, a.x, a.y, a.z)
      antennae(this.world, a, {}, this.air)
    }
    this.world.wind = this.air.windX
    this.world.windY = this.air.windY
  }
  before() {
    const w = this.world
    if (this.shadow && w.t >= this.shadow.time) {
      w.loom(this.shadow.x, this.shadow.y)
      this.shadow = null
    }
    const env = (this.air = weather(this.env, w.t))
    this.windTravel[0] += dt * env.windX
    this.windTravel[1] += dt * env.windY
    w.wind = env.windX
    w.windY = env.windY
    if(this.solver.moving){
      for(const b of w.boxes)if(b.motion){
        const {cy,half,frequency,amplitude,phase}=b.motion
        const y=cy+amplitude*sin(2*Math.PI*frequency*w.t+phase)
        b.vy=(y-.5*(b.bottom+b.top))/dt
        b.bottom=y-half
        b.top=y+half
      }
      this.volatiles?.obstruct(w.boxes)
    }
    this.volatiles?.advance(env, dt)
    for (const a of w.flies) if(a.alive){ heat(a, env, w.cut, dt, this.options.localVapour?w.food:null); guard(w,a,dt) }
    this.solver.weather(w.cut.noAir ? { ...env, rho: 0, mu: 0 } : env)
  }
  sense(a, s) {
    const w = this.world,
      q = a.physical.senses
    const { sweet, texture, mouth, tarsal, lipTouch, waterLips, waterFoot } = taste(w, a, q)
    if (a.thermal.fluid) Object.assign(s,{waterLips,waterFoot,biT:a.endocrine.prwIn[0]})
    s.lipTouch = lipTouch
    s.oral = a.oral
    a.oral?.input(s, w.cut)
    // In an ACV-like blend the same odor field stimulates another receptor.
    // No coordinates or patch labels pass to the brain.
    const blend = this.options.vinegar ?? scenes[this.options.id].vinegar
    if (blend) {
      s.dm5L = s.left
      s.dm5R = s.right
    }
    s.sweet = sweet
    s.texture = texture
    s.tarsal = tarsal
    a.physical.tastePads = tarsal
    s.pads = q.contact
    s.foot = q.contact.reduce((v, x) => x + v, 0) / 6
    a.physical.mouth = mouth
    s.native = 1
    s.groomReflex = a.care.input(s, w.cut)
    if(a.notum){
      s.wingDeflection=w.wingDeflection??0
      s.odorAccess=1-.7*min(1,a.dust)
      s.left*=s.odorAccess
      s.right*=s.odorAccess
      if(s.dm5L!==undefined){s.dm5L*=s.odorAccess;s.dm5R*=s.odorAccess}
      if(s.odorL)for(const field of [s.odorL,s.odorR])for(let j=0;j<field.length;j++)field[j]*=s.odorAccess
      s.groomReflex=max(s.groomReflex,a.notum.input(s,s.groomReflex,w.cut))
    }
    s.crop = a.digest.crop
    s.pressure *= a.physical.pressure || 0
    const p = a.physical
    if(a.brain.searchMap){
      // Receptor approximation for translation along and across the body.
      // All components are measured before neural update.
      const f=cos(a.yaw),l=sin(a.yaw)
      s.forward=p.stepFwd??(f*a.body.vx+l*a.body.vy)
      s.slip=p.stepSide??(f*a.body.vy-l*a.body.vx)
      s.pathRotation=p.stepTurn??s.rotation
    }
    s.sweepSpeed = p.sweepSpeed
    s.sweepLoad = sweepLoad(this.air.rho, a.thermal.wbf)
    s.dorsal = p.dorsal || [0, 0]
    a.recovery.sense(s.dorsal, w.cut, s.noise)
    s.recovery = a.recovery.tone
    s.touch = p.meet.size > 0 ? 1 : 0
    s.bristleL = max(s.bristleL || 0, p.anterior?.[0] || 0)
    s.bristleR = max(s.bristleR || 0, p.anterior?.[1] || 0)
    if(this.options.measuredBristles){
      s.bristleL=p.anterior?.[0]??0
      s.bristleR=p.anterior?.[1]??0
    }
    if (w.cut.bristle) s.bristleL = s.bristleR = 0
    a.eye.sense(w, a, s)
    a.chamber?.sense(a, s)
    // The simulated body carries both mechanoreceptors. Their input includes
    // self-motion. The slower compass receives compensated ambient flow.
    const [l, r] = p.arista
    const heading = Math.atan2(r[0] - l[0], l[1] - r[1])
    const u = (p.velX || 0) - this.air.windX,
      v = (p.velY || 0) - this.air.windY
    const signal = [heading + 0.78, heading - 0.78].map((z) => u * cos(z) + v * sin(z))
    s.windSense = a.windSense
    a.windSense.sample(signal, s.stroke, w.cut)
    if (w.cut.JOwind) s.driftL = s.driftR = 0
    s.tempo = a.thermal.tempo
    antennae(w, a, s, this.air)
    a.demand?.step(s,a.h,dt,w.cut)
    rhythm(w,a,s,dt)
    a.physical.olfactory = [s.left, s.right]
    a.physical.stimulus = s
  }
  actuate(a) {
    const w = this.world
    if (!a.alive || a.vital.coma) {
      a.cord?.stop()
      a.tdt?.relax(this.solver.flies[w.flies.indexOf(a)])
      a.grip?.relax(this.solver.flies[w.flies.indexOf(a)])
      a.body.frequency = a.body.left = a.body.right = a.body.stroke = 0
      a.intake = a.muscle.song = 0
      return { passive: true }
    }
    const u = a.command,
      p = a.body,
      l = a.brain.legs
    a.court.update(a.brain, w.cut)
    a.care.update(a.brain, a.physical.stimulus)
    a.notum?.update(a.brain,a.physical.stimulus)
    const wings = []
    for (let k = 0; k < 10; k++) {
      p.millisecond(
        u['spike' + k] || 0,
        u,
        this.air.rho / 1.28,
        w.cut,
        a.thermal.wbf * (1 - 0.028 * a.windSense.speed),
      )
      wings.push([p.frequency, p.left, p.right])
    }
    p.legWork = min(1, l.impulse.reduce((v, x) => v + abs(x), 0) / 75)
    const drive = {
      wings,sky:this.sky,
      tdt: a.tdt,
      liftInterneurons: a.brain.wings.raise,
      sweepGain: a.brain.wings.sweepGain,
      phase: l.phase,
      stride: l.stride,
      recruit: l.recruit,
      reverse: l.rev,
      extension: l.extension,
      coxa: [u.coxaL, u.coxaR],
      jump: [u.ttmL, u.ttmR],
      opening: u.pump,
      hinge: u.hinge,
      fill: u.suction,
      lab: [u.labL, u.labR],
    }
    a.hinge.link(a, drive, this.solver.flies[w.flies.indexOf(a)],w.cut)
    if (a.cord) {
      a.cord.update(a.physical.stimulus, this.solver.flies[w.flies.indexOf(a)], a)
      a.cord.output(drive)
    }
    if (this.inspectWing || a.hinge.prelimit) {
      const transfer = 0.5 * (p.modulation(u, 0) + p.modulation(u, 1))
      if (a.hinge.prelimit) drive.transmission = transfer
      if (this.inspectWing) drive.inspectSweep = this.inspectWing(a, transfer)
    }
    return drive
  }
  advance() {
    const w = this.world
    const commands = w.flies.map((a) => this.actuate(a))
    const fast = commands.every(
      (u) =>
        u.passive ||
        (u.wings.every((w) => w[1] < 0.07 && w[2] < 0.07) && u.jump[0] < 0.07 && u.jump[1] < 0.07),
    )
    const N =
      this.options.substeps || (fast ? (this.options.groundSteps ?? 8) : (this.options.wingSteps ?? 20))
    if (!Number.isInteger(N) || N < 4 || N % 4 !== 0) throw RangeError('关节子步必须为 4 的正整数倍')
    const { info, micro } = this.solver.advance(commands, N)
    this.count += 10 * N
    for (const [i, a] of w.flies.entries()) {
      const p = a.physical,
        r = this.solver.flies[i]
      const last = p.senses
      const frame = info[i]
      p.micro = micro?.[i] || null
      prepare(a, r)
      if(a.brain.searchMap&&!w.cut.pointSample){
        // Average the path covered in the previous 10 ms. Instantaneous
        // velocity at a single leg impact aliases the stance cycle.
        const f=cos(a.yaw), l=sin(a.yaw)
        const dx=a.x-last.x,dy=a.y-last.y,q=a.yaw-last.yaw
        p.stepFwd=(f*dx+l*dy)/dt
        p.stepSide=(f*dy-l*dx)/dt
        p.stepTurn=Math.atan2(sin(q),cos(q))/dt
      }
      p.support = frame.support
      p.meet = frame.meet
      p.anterior = frame.anterior
      p.dorsal = frame.dorsal
      p.brush = frame.brush
      p.abdominal = frame.abdominal
      p.pressure = frame.meet.size ? 1 : (p.pressure || 0) * 0.79
      p.wingHits += frame.wing
      p.wingDepth = max(p.wingDepth || 0, frame.wingDepth)
      p.airForce = frame.airForce
      p.sweepSpeed = frame.sweepSpeed
      p.sweepGain = frame.sweepGain ?? 1
      p.rim = frame.rim
      p.bumps += +(frame.rim > 0)
      a.body.lift = frame.airForce[2]
      if (w.boxes && i === 0) this.wallEvents(a, last, frame)
      a.dist += hypot(a.x - last.x, a.y - last.y)
      p.cleaning = a.alive && !a.vital.coma ? a.care.measure(p) : 0
      if(a.notum && a.alive && !a.vital.coma){
        a.notum.measure(this.solver,r,w.cut)
        // Use instantaneous relative motion, not the filtered display value.
        p.cleaning=max(...a.care.contact)*a.care.level
      }
      if (a.alive) { if(a.vital.coma)w.expend(a);else w.finish(a) }
      const signal = max(a.court.left, a.court.right)
      const actual = max(0, min(1, (1.5 - min(r.d.qpos[r.rig.idx[0]], r.d.qpos[r.rig.idx[3]])) / 0.78))
      a.muscle.song = a.alive ? signal * actual * max(0, 1 - a.body.stroke * 2) : 0
      p.display = a.muscle.song
      p.freeTime = p.support ? 0 : (p.freeTime || 0) + dt
      p.flights.update(Math.round(w.t / dt), p.thZ, p.support, a.body.stroke, a.alive, p.airForce[2])
      p.airborne = p.flights.airborne
      p.speed = (p.speed || 0) + 0.12 * (a.speed - (p.speed || 0))
      const wt = 1 - exp(-dt / 0.055)
      p.velX = (p.velX || 0) + wt * (a.body.vx - (p.velX || 0))
      p.velY = (p.velY || 0) + wt * (a.body.vy - (p.velY || 0))
      p.travel = hypot(p.velX, p.velY)
    }
  }
  wallEvents(a, old, frame) {
    const w = this.world
    for (const [i, box] of w.boxes.entries()) {
      const st = w.stats[i]
      const next = frame.walls[i] > 0
      if (next && !st.touch) st.collisions++
      st.touch = next
      if (a.x < box.left - 1) {
        st.front = 1
        st.floor = null
        st.cross = false
      }
      if (a.x >= box.left && a.x < box.right && a.y >= box.bottom && a.y <= box.top) {
        st.floor = min(st.floor ?? Infinity, a.z - box.height)
        st.cross = true
      }
      if (a.x >= box.right + 1 && st.front) {
        if (st.cross) {
          if (st.floor > 0.2) st.over++
          else st.top = (st.top || 0) + 1
          st.minClearance = st.floor
        } else st.around++
        st.front = 0
      }
    }
  }
  // Removing the source stops emission and surface contact. Keep every
  // patch object, plume, mouth load, sensor and internal state in place.
  setFoodAside(away) {
    const w = this.world
    if (!w.food.length || !!this.heldFood === away) return false
    if (away) {
      if (!w.food.some((f) => f.amount > 0)) return false
      this.heldFood = w.food.map((f) => f.amount)
      for (const f of w.food) f.amount = 0
    } else {
      w.food.forEach((f, i) => {
        f.amount = this.heldFood[i]
      })
      this.heldFood = null
    }
    this.foodChange = { tick: Math.round(w.t / dt), away }
    return true
  }
  snapshot() {
    const w = this.world
    return {
      engine: 'MuJoCo',
      ...(w.bounds ? { bounds: w.bounds, habitat: this.options.habitat } : {}),
      ...(this.foodChange
        ? { foodChange: { ...this.foodChange }, heldFood: this.heldFood?.slice() ?? null }
        : {}),
      scent: this.volatiles?.image(),
      windTravel: [...this.windTravel],
      air: { ...this.air },
      steps: this.count,
      dtMs: this.solver.opt.timestep * 1000,
      shadow: w.threat ? { ...w.threat, radius: min(18, (w.t - w.threat.start) * 90) } : null,
      elapsed: w.t,
    }
  }
  dispose() {
    this.solver.dispose()
  }
}
export function createPhysical(runtime, id, seed = 495, cfg = {}, prior = null, swap = false) {
  if (
    cfg.startRoll !== undefined &&
    (!Number.isFinite(cfg.startRoll) || (cfg.startRoll !== 0 && (cfg.startRoll < 90 || cfg.startRoll > 270)))
  )
    throw RangeError('翻身初态角度错误')
  const w = create(id, seed, prior, swap, cfg.initialEnergy)
  if (cfg.habitat && cfg.habitat !== 'room') {
    if (!permitsCube(id) || !isCube(cfg.habitat) || w.food.length || w.boxes?.length)
      throw RangeError('飞行箱只适用于空场和自由活动')
    w.bounds = cube
  }
  if (cfg.portion !== undefined) {
    if (!Number.isFinite(cfg.portion) || cfg.portion < 0 || cfg.portion > 10) throw RangeError('食源体积越界')
    for (const f of w.food) f.initial = f.amount = cfg.portion
  }
  if (cfg.cut && cfg.cut !== 'intact') w.cut[cfg.cut] = true
  if (w.cut.slowPAMnoDNa10) {
    w.cut.slowPAM = true
    w.cut.DNa10 = true
  }
  if (cfg.customize) cfg.customize(w)
  w.rig = new Embodiment(runtime, w, { id, ...cfg, env: { ...scenes[id].climate, ...cfg.env } })
  return w
}
