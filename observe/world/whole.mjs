// Experimental recurrent branch for the entire traced MaleCNS graph.
// Sensory current and optional input from identified local *nonmotor* cells.
// Only spikes of mapped motor pools in this branch can modulate the plant.
import { dpReceptors } from '../../motor/hygro.mjs'
import { posteriorAfferents } from '../../motor/notum.mjs'
import { dm5Afferents } from '../../motor/dm5.mjs'
import { waterIDs } from '../../motor/water.mjs'
import { NerveCord } from './cns.mjs'
import map from '../../fly-brain/public/data/bodymap.json' with { type: 'json' }
import local from '../../ecology/circuits.json' with { type: 'json' }
import movement from '../../motor/projections.json' with { type: 'json' }
import cleaning from '../../motor/grooming.json' with { type: 'json' }
import takeoff from '../../motor/initiation.json' with { type: 'json' }
import rapid from '../../motor/thermal.json' with { type: 'json' }
import field from '../../motor/periphery.json' with { type: 'json' }
import oral from '../../motor/oral.json' with { type: 'json' }
import { cells } from '../activity.mjs'
const { min, max, abs, tanh, exp } = Math
const clip = (x) => min(1, max(0, x))
const legs = ['T1_left', 'T1_right', 'T2_left', 'T2_right', 'T3_left', 'T3_right']
const jointIndex = ['coxa', 'coxa_abduct', 'coxa_twist', 'femur', 'femur_twist', 'tibia', 'tarsus']
const joints = legs.flatMap((leg) => jointIndex.map((k) => k + '_' + leg))
const receptor = field.groups.receptors.map((i) => {
  const [_, type, side] = field.cells[i]
  return [i, field.channels.indexOf(type), side - 1]
})
const sense = map.sensors.map((s) => ({
  ...s,
  side: s.name.endsWith('right') ? 1 : 0,
  leg: legs.findIndex((x) => (s.site || s.joint || s.sensor || '').endsWith(x)),
}))
const slices = map.muscles
  .filter((x) => joints.includes(x.actuator))
  .map((x) => [joints.indexOf(x.actuator), x.dir, x.idx])
export const eye = map.eyes.flatMap((v) =>
  v.idx.map((id, i) => [id, Math.min(179, max(0, Math.floor((v.az[i] + 180) / 2))), v.el[i]]),
)
const g = movement.groups
const reported = Array.from(
  new Set([...slices.flatMap((s) => s[2]), ...g.ifm, ...g.jump, ...local.taste[1].dst]),
)
// Azevedo et al. (2020) measured 150/300/700 MΩ in fast/intermediate/slow
// front tibia flexor examples. Structural size only ranks candidate cells.
// No assertion that these are the recorded cells or that all pools share it.
const resistance = new Map()
for (const side of [1, 2]) {
  const ids = g.legMN
    .filter((i) => {
      const [, type, l, , , segment] = movement.cells[i]
      return type === 'Ti flexor MN' && segment === 0 && l === side
    })
    .sort((i, j) => movement.cells[j][4] - movement.cells[i][4])
  for (const [k, id] of ids.entries()) {
    const r = (2 * k) / (ids.length - 1)
    resistance.set(id, r <= 1 ? 150 + 150 * r : 300 + 400 * (r - 1))
  }
}
export { resistance }
// Inverse current-frequency curve for the uncoupled model. Chemical input
// from the graph can raise or lower the resulting rate. No spike is forced.
function current(hz) {
  return hz < 3 ? 0 : 7 / (1 - exp(-(1000 / min(180, hz) - 2.1) / 20))
}
const relays = [
  [movement.rhythm.src, (a) => a.brain.legs.state, 1],
  [g.pre, (a) => a.brain.legs.pre, 1],
  [g.lc, (a) => a.brain.lc, 55],
  [g.loom, (a) => a.brain.wings.expanding, 42],
  [g.fdg, (a) => a.brain.mouth.fdg, 55],
  [field.groups.pip, (a) => a.court.pip, 40],
  [field.groups.pmp, (a) => a.court.pmp, 40],
  ...['oct', 'drive', 'lower', 'inhibit'].map((k) => [
    takeoff.groups[k],
    (a) => a.brain.environment.flight[k],
    k === 'oct' ? 26 : 45,
  ]),
  ...['drive', 'gf', 'bank', 'long', 'land', 'flow', 'steerIN', 'raise'].map((k) => [
    g[k],
    (a) => a.brain.wings[k],
    45,
  ]),
]
const motorIDs = new Set(reported)
const bodyId = (c) => movement.cells[c] || field.cells[c] || takeoff.cells[c] || local.cells[c]
const norm = (a, z) => {
  let total = 0
  for (const i of a) total += z[i]
  return total / a.length
}

// MaleCNS AVLP476 body IDs in left/right order. Leave the usual full
// network input intact. This pair gets no extra activity or motor shortcut.
export const meanderIDs = [529811, 10898]
export function meanderRows(graph) {
  const rows = meanderIDs.map((body) => graph.ids.indexOf(body))
  if (rows.some((i) => i < 0 || graph.sensory[i] || graph.motor[i])) throw Error('AVLP476 注释不一致')
  return rows
}
export function silenceMeander(core) {
  for (const i of meanderRows(core.graph)) core.silent[i] = 1
}

export class SensorimotorNetwork {
  constructor(graph, cut = {}, tuning = {}) {
    this.core = new NerveCord(graph, tuning.gain ?? 0.275, tuning.load ?? 2000, tuning.depression ?? 0.15)
    this.cut = cut
    if (cut.recurrent) this.core.gain = 0
    if (cut.meander) silenceMeander(this.core)
    const n = this.core
    for (const i of rapid.groups.output)
      if (graph.motor[i] || motorIDs.has(i)) throw Error('温感中继不可是运动神经元')
    if (!cut.homogeneous) {
      for (let i = 0; i < graph.n; i++) if (graph.motor[i]) n.efficacy[i] *= tuning.motorGain ?? 4
      for (const [id, R] of resistance) n.efficacy[id] *= R / 300
    }
    for (const [ids] of relays)
      for (const id of ids)
        if (graph.motor[id] || motorIDs.has(id)) throw Error('运动细胞不能接受外加中继电流')
    for (const key of ['ifm', 'legMN', 'gf', 'long', 'mdn', 'loom', 'pre'])
      if (cut[key === 'mdn' ? 'MDN' : key]) for (const i of g[key]) n.silent[i] = 1
    for (const [i, c] of Object.entries(movement.cells)) if (c[1] && cut[c[1]]) n.silent[+i] = 1
    this.touch = new Float32Array(6)
    this.legs = new Float32Array(42)
    this.trace = new Float32Array(graph.n)
    this.photo = new Float32Array(eye.length)
    this.facet = new Uint8Array(180)
    this.stepCount = 0
    this.total = 0
    this.wingSpikes = this.gfcSpikes = this.jumpSpikes = 0
    this.max = 0
    this.energy = 0
    this.pn = 0
    for (const i of cells) {
      const c = bodyId(i)
      if (c && c[0] !== graph.ids[i]) throw Error('标本序号不匹配')
    }
  }
  update(s, r, a) {
    const n = this.core,
      C = this.cut
    const foot = s.pads
    const contact = a.physical.rim || a.physical.meet.size
    for (let j = 0; j < 6; j++) this.touch[j] = max(foot[j], this.touch[j] * 0.54)
    for (const sensor of sense) {
      const { kind, idx, side, leg } = sensor
      let drive = 0
      switch (kind) {
        case 'odor':
          if (sensor.glomerulus === 'DM1' && !C.smell) drive = 30 * tanh((side ? s.right : s.left) * 2.1)
          else if (sensor.glomerulus === 'VA1v' && !C.pheromone) drive = 20 * s.social
          break
        case 'joint_angle': {
          const j = joints.indexOf(sensor.joint)
          if (j >= 0 && leg >= 0 && !C.proprioception) {
            const adr = r.m.qaddr[j]
            drive = 14 * clip(abs(r.d.qpos[adr]) / 0.98)
          }
          break
        }
        case 'load':
          if (leg >= 0 && !C.proprioception) drive = 14 * foot[leg]
          break
        case 'contact':
          if (leg >= 0 && !C.bristle) drive = 16 * this.touch[leg]
          break
        case 'body_contact':
          if (!C.bristle)
            drive = 14 * max(s.dorsal[side], contact ? 1 : 0, (side ? s.bristleR : s.bristleL) || 0)
          break
        case 'gyro':
          if (!C.haltere) drive = 13 * tanh(abs(r.halteres?.[side] || 0) * 0.09)
          break
        case 'antenna_wind':
          continue
        case 'sound':
          drive = C.hearing ? 0 : 15 * clip(s.sound)
          break
        // Ligand identities of the entire tarsal and pharyngeal arrays
        // are incomplete. Do not assume they all respond to sugar.
        default:
          continue
      }
      for (const i of idx) n.inject(i, drive)
    }
    for (let j = 0; j < cleaning.groups.sensory.length; j++)
      n.inject(cleaning.groups.sensory[j], 28 * a.care.sensory[j])
    for (let j = 0; j < field.groups.jo.length; j++) {
      const id = field.groups.jo[j]
      n.inject(id, max(n.current[id], 21 * s.windSense.jo[j]))
    }
    if (s.waterLips) for (const [id,side] of dpReceptors)
      n.inject(id,25*a.brain.environment.ir8a[side])
    if(a.notum)for(const [i,id] of posteriorAfferents.entries())n.inject(id,28*a.notum.notum[i])
    if(a.brain.dm5){
      const {left,right}=a.brain.dm5
      for(const [id,side] of dm5Afferents)n.inject(id,30*(side===null?(left+right)/2:side?right:left))
    }
    if (a.brain.water) waterIDs.forEach((id,j)=>n.inject(id,28*a.brain.water.afferent[j]))
    for (const i of local.taste[0].src) n.inject(i, C.taste || C.labellar ? 0 : 28 * s.sweet)
    if (a.oral) {
      for (const k of ['bristle', 'pharynx']) {
        const ids = oral.groups[k]
        for (let j = 0; j < ids.length; j++) n.inject(ids[j], current(42 * a.oral[k][j]))
      }
    }
    for (const [id, fieldNo, side] of receptor)
      n.inject(id, 25 * a.brain.environment.rate[fieldNo * 2 + side])
    // A separate input to the full graph from the last measured wing
    // motion. Neither GFC2 nor the two TTMns receive injected currents.
    if (a.tdt && !C.tdtCord && !C.wingCS)
      for (let j = 0; j < g.wingCS.length; j++) n.inject(g.wingCS[j], current(62 * a.tdt.wingCS[j]))
    this.facet.fill(0)
    for (const i of s.pixels) this.facet[i] = 1
    // Fast receptor adaptation. These spiking equivalents do not model
    // graded photoreceptor physiology or spectral tuning.
    for (let j = 0; j < eye.length; j++) {
      const [id, col, el] = eye[j]
      const hit = this.facet[col] && abs(el - s.elevation[col]) < s.radius[col] + 1
      const light =
        (s.chamberLight ? s.chamberLight[j] : el > 0 ? 1 : 0.39) * (hit ? 0.09 : 1) * (1 - 0.94 * s.expansion)
      if (!this.stepCount) this.photo[j] = light
      const contrast = light - this.photo[j]
      this.photo[j] += 0.092 * contrast
      const hz = clip(0.24 * light + 0.9 * contrast) * 88
      const input = C.blind ? 0 : current(hz)
      // Uncoupled tonic emitters would otherwise all fire on the same tick
      // in uniform daylight. Use dispersed phases for the steady field.
      if (!this.stepCount && input > 7) {
        const phase = (id * 0.61803398875) % 1
        n.v[id] = input * (1 - exp((-phase * (1000 / hz - 2.1)) / 20))
      }
      n.inject(id, input)
    }
    if (!C.afferentOnly) {
      for (let j = 0; j < rapid.groups.output.length; j++)
        n.inject(rapid.groups.output[j], current(25 * a.brain.environment.thermal.output[j]))
      for (const [ids, read, gain] of relays) {
        const input = read(a)
        if (input.length !== ids.length) throw Error('中继信号维数不匹配')
        for (let i = 0; i < ids.length; i++) n.inject(ids[i], current(gain * input[i]))
      }
    }
    n.advance()
    this.stepCount++
    this.total += n.fired
    for (const i of g.wingCS) this.wingSpikes += n.spikes[i]
    for (const i of g.gfc) this.gfcSpikes += n.spikes[i]
    for (const i of g.jump) this.jumpSpikes += n.spikes[i]
    this.max = max(this.max, n.fired)
    for (const i of reported) {
      const signal = 1 - exp(-n.spikes[i] * 1.4)
      this.trace[i] += 0.35 * (signal - this.trace[i])
    }
    this.legs.fill(0)
    this.energy = 0
    for (const [j, dir, ids] of slices) this.legs[j] += dir * norm(ids, this.trace)
    for (const x of this.legs) this.energy += abs(x)
    this.pn = norm(local.smell.dst, n.spikes)
    this.ifm = norm(movement.groups.ifm, this.trace)
    this.mn = norm(local.taste[1].dst, this.trace)
  }
  output(drive) {
    if (this.cut.cordOut || this.cut.recurrent) return
    // The additional gain can modulate an existing input without replacing
    // or independently starting the bilateral command.
    if (drive.tdt && !this.cut.tdtCord && !this.cut.tdtReturn && !this.cut.TTMn) {
      for (const i of g.jump) {
        const side = movement.cells[i][2] - 1
        drive.jump[side] = min(1, drive.jump[side] * (1 + 0.06 * this.trace[i]))
      }
    }
    const adjust = drive.adjust
    drive.adjust = (target, pads, ctrl, state) => {
      adjust?.(target, pads, ctrl, state)
      if (!this.cut.legMN && !this.cut.proprioception)
        for (let j = 0; j < target.length; j++) target[j] += 0.04 * tanh(this.legs[j])
      if (!this.cut.MN9) ctrl[this.rostrum] -= 0.065 * this.mn
    }
    if (!this.cut.ifm)
      for (const r of drive.wings) {
        r[1] *= 1 + 0.06 * this.ifm
        r[2] *= 1 + 0.06 * this.ifm
      }
  }
  stop() {
    const n = this.core
    for (let i = 0; i < n.nEmitted; i++) n.spikes[n.emitted[i]] = 0
    n.nEmitted = n.fired = n.afferents = n.efferent = n.visited = 0
    this.mn = this.pn = this.ifm = this.energy = 0
  }
  snapshot() {
    const n = this.core
    return {
      clock: n.clock,
      fired: n.fired,
      motor: n.efferent,
      sensory: n.afferents,
      edges: n.visited,
      total: this.total,
      wingSpikes: this.wingSpikes,
      gfcSpikes: this.gfcSpikes,
      jumpSpikes: this.jumpSpikes,
      active: n.distinct,
      mn: this.mn || 0,
      ifm: this.ifm || 0,
      legSignal: this.energy,
      dm1: this.pn,
    }
  }
  spikes() {
    return Uint8Array.from(cells, (i) => this.core.spikes[i])
  }
}
