// World coordinates at the observation boundary are millimetres. The physical
// model uses centimetres, grams, seconds and free 6-DOF root joints.
import { Body } from '../../native_fly/web/plant.mjs'
import { W, H } from '../../endocrine/life.mjs'
const { min, max, abs, hypot, atan2, cos, sin } = Math
export const roof = 40
function block(name, x, y, z, a, b, c) {
  return (
    '<geom name="' +
    name +
    '" type="box" pos="' +
    [x / 10, y / 10, z / 10].join(' ') +
    '" size="' +
    [a / 10, b / 10, c / 10].join(' ') +
    '" friction="0.68" solref=".0002 1"/>'
  )
}
function prefix(fragment, index) {
  if (!index) return fragment
  return fragment.replace(
    /\b(name|joint|site|body|body1|body2|tendon|target|geom|geom1|geom2)="([^"]+)"/g,
    (_, attr, value) => attr + '="fly' + index + '_' + value + '"',
  )
}
function assemble(base, flies, walls, closed, bounds) {
  let arena = ''
  if (closed) {
    const x = bounds?.x ?? W,
      y = bounds?.y ?? H,
      height = bounds?.roof ?? roof
    for (const i of [-1, 1]) {
      arena += block('x' + i, (x + 1) * i, 0, height / 2, 1, y + 2, height / 2)
      arena += block('y' + i, 0, (y + 1) * i, height / 2, x + 2, 1, height / 2)
    }
    arena += block('canopy', 0, 0, height + 1, x + 2, y + 2, 1)
  }
  const fixed = closed ? 5 : 0
  // MuJoCo assigns world-body geoms first. If a single obstacle moves
  // give *all* obstacles a kinematic body to keep their ordering stable.
  const kinematic = walls.some((w) => w.motion)
  for (const [i, w] of walls.entries()) {
    const x = (w.left + w.right) / 2,
      y = (w.top + w.bottom) / 2
    if (kinematic)
      arena += '<body name="screen' + i + '" mocap="true" pos="' + [x / 10, y / 10, 0].join(' ') + '">'
    arena += block(
      'wall' + i,
      kinematic ? 0 : x,
      kinematic ? 0 : y,
      w.height * 0.5,
      (w.right - w.left) * 0.5,
      (w.top - w.bottom) * 0.5,
      w.height * 0.5,
    )
    if (kinematic) arena += '</body>'
  }
  const duplicate = (part) => Array.from({ length: flies }, (_, i) => prefix(part, i)).join('\n')
  let xml = base.replace(
    /(<worldbody>[\s\S]*?<geom name="floor".*?\/>)([\s\S]*?)(<\/worldbody>)/,
    (_, floor, part, end) => floor + arena + duplicate(part) + end,
  )
  xml = xml.replace(
    /<(contact|tendon|actuator|sensor)>([\s\S]*?)<\/\1>/g,
    (_, tag, part) => '<' + tag + '>' + duplicate(part) + '</' + tag + '>',
  )
  xml = xml.replace(/<size [^>]*\/>/, '<size memory="' + max(4, flies * 3) + 'M" nkey="1"/>')
  return { xml, fixed, extra: fixed + walls.length }
}

function solveModel(mj, G, flies, walls, closed, bounds) {
  const { xml, extra, fixed } = assemble(G.xml, flies, walls, closed, bounds)
  const m = mj.MjModel.from_xml_string(xml)
  try {
    for (const k of ['nq', 'nv', 'nu']) if (m[k] !== flies * G[k]) throw Error(k + ' 多个身体的自由度不匹配')
    if (m.nbody !== 1 + m.nmocap + (G.nbody - 1) * flies) throw Error('多身体顺序不匹配')
    for (const [key, values] of Object.entries(G.override)) {
      if (m[key].length !== values.length * flies) throw Error('模型表不匹配 ' + key)
      for (let i = 0; i < flies; i++) m[key].set(values, i * values.length)
    }
    m.opt.timestep = G.dt
    const d = new mj.MjData(m)
    mj.mj_setConst(m, d)
    const geom = (m.ngeom - 1 - extra) / flies
    if (!Number.isInteger(geom)) throw Error('接触几何索引错误')
    return { m, d, fixed, extra, geom }
  } catch (e) {
    m.delete()
    throw e
  }
}

// MuJoCo owns the state. These are non-owning typed array views.
function localView(d, m, G, k, geoms, bi, gi, start) {
  const section = (a, n) => a.subarray(k * n, (k + 1) * n)
  const body = (field, n) => d[field].subarray(bi * n, (bi + G.nbody) * n)
  const geometry = (field, n) => d[field].subarray(gi * n, (gi + geoms + 1) * n)
  return {
    qpos: section(d.qpos, G.nq),
    qvel: section(d.qvel, G.nv),
    ctrl: section(d.ctrl, G.nu),
    start,
    get time() {
      return d.time - start
    },
    get xpos() {
      return body('xpos', 3)
    },
    get xipos() {
      return body('xipos', 3)
    },
    get xmat() {
      return body('xmat', 9)
    },
    get geom_xpos() {
      return geometry('geom_xpos', 3)
    },
    get geom_xmat() {
      return geometry('geom_xmat', 9)
    },
    get sensordata() {
      return section(d.sensordata, m.nsensordata / (m.nq / G.nq))
    },
  }
}

export class Solver {
  constructor(runtime, flies, walls = [], closed = true, prior = null, bounds = prior?.bounds) {
    this.runtime = runtime
    this.walls = walls
    this.moving = walls.some((w) => w.motion)
    this.closed = closed
    const { mj, G } = runtime
    this.bounds = bounds
    Object.assign(this, solveModel(mj, G, flies.length, walls, closed, bounds))
    const { d, m, geom, extra } = this
    if (prior) {
      // Adding a free body changes MuJoCo topology. Retain every existing
      // generalized coordinate and the dynamic state of its actuators.
      for (const key of ['qpos', 'qvel', 'act', 'ctrl', 'qacc_warmstart']) d[key].set(prior.d[key])
      d.time = prior.d.time
    }
    this.flies = flies.map((fly, k) => {
      const offG = extra + k * geom,
        offB = m.nmocap + k * (G.nbody - 1)
      const previous = prior?.flies[k]
      const view = localView(d, m, G, k, geom, offB, offG, previous?.d.start ?? d.time)
      const props = {
        gain: m.actuator_gainprm.subarray(k * G.nu * 10, (k + 1) * G.nu * 10),
        bias: m.actuator_biasprm.subarray(k * G.nu * 10, (k + 1) * G.nu * 10),
        geom_size: m.geom_size.subarray(offG * 3, (offG + geom + 1) * 3),
        qaddr: G.legs.map((id) => m.jnt_qposadr[m.actuator_trnid[id * 2]]),
      }
      const b = new Body(mj, props, G, null, view)
      if (previous) {
        b.s = previous.s
        b.reflex = previous.reflex
        b.halteres = previous.halteres
      } else {
        const q = view.qpos
        q[0] = fly.x * 0.1
        q[1] = fly.y * 0.1
        q[2] = G.neutral
        q[3] = cos(fly.yaw / 2)
        q[6] = sin(fly.yaw / 2)
      }
      b.offG = offG
      b.offB = offB
      return b
    })
    mj.mj_forward(m, d)
    this.wing = G.wingIds
    this.opt = m.opt
    this.iterations = 20
    this.fullContact = false
    this.trace = false
  }
  membrane(compliance) {
    const { m, flies } = this
    const { G } = this.runtime
    // Only the membrane may flex. No change to collision masks, hinge
    // contact, substrate, root or leg contacts.
    if (!compliance) return
    for (const fly of flies)
      for (const geom of G.wingIds) {
        if (!G.membranes.includes(geom)) continue
        const i = geom + fly.offG
        m.geom_priority[i] = 1
        m.geom_solref[2 * i] = compliance
        m.geom_solref[2 * i + 1] = 1
        m.geom_solimp[5 * i] = 0.46
        m.geom_solimp[5 * i + 1] = 0.96
        m.geom_solimp[5 * i + 2] = 0.005
      }
  }
  dispose() {
    if (this.d) {
      this.d.delete()
      this.m.delete()
      this.d = null
    }
  }
  weather({ rho, mu, windX = 0, windY = 0, windZ = 0 }) {
    if (![rho, mu, windX, windY, windZ].every(Number.isFinite)) throw Error('空气参数无效')
    this.opt.density = rho * 0.001
    this.opt.viscosity = mu * 10
    const wind = this.opt.wind
    wind[0] = windX / 10
    wind[1] = windY / 10
    wind[2] = windZ / 10
  }
  touch(frame, index, part, point) {
    const fly = this.flies[index],
      G = fly.rig
    const q = fly.d.qpos
    const x = point[0] - q[0],
      y = point[1] - q[1]
    const forward = (1 - 2 * (q[5] ** 2 + q[6] ** 2)) * x + 2 * (q[4] * q[5] + q[3] * q[6]) * y
    const lateral = 2 * (q[4] * q[5] - q[3] * q[6]) * x + (1 - 2 * (q[4] ** 2 + q[6] ** 2)) * y
    // A contact on the head, antennae or a foreleg reaches the anterior
    // mechanosensory channel. The abdomen and wings have separate fields.
    const frontLeg = part >= G.firstLegGeom && part < G.midLegGeom
    if (forward > 0.035 && (part <= G.antennaGeom[1] || frontLeg)) {
      const strength = frontLeg ? 0.58 : 1
      frame.anterior[0] = max(frame.anterior[0], strength * min(1, max(0, 1 + 22 * lateral)))
      frame.anterior[1] = max(frame.anterior[1], strength * min(1, max(0, 1 - 22 * lateral)))
    }
    if (part >= G.tailGeom - 2 && part <= G.tailGeom) frame.abdominal++
  }
  contact(info) {
    const { d, extra, geom } = this
    if (!d.ncon) return
    const contacts = d.contact
    for (let i = 0, n = d.ncon; i < n; i++) {
      const contact = contacts.get(i)
      let a = contact.geom1,
        b = contact.geom2
      if (b < a) {
        const tmp = a
        a = b
        b = tmp
      }
      const j = Math.floor((b - 1 - extra) / geom)
      if (j >= 0) {
        const s = info[j]
        const part = b - this.flies[j].offG
        if (a <= extra) {
          const plane = a === 0
          // MuJoCo normals point from geom1 to geom2, independent of
          // numeric ID ordering. Orient them toward the animal before
          // deciding whether *this contact* can support its weight.
          const sign = contact.geom1 === a ? 1 : -1
          const supporting = plane || (sign * contact.frame[2] > 0.65 && a > this.fixed)
          if (supporting) s.support = 1
          if (supporting && (part < 4 || this.flies[j].wingIds.has(part))) {
            // Contact normal relative to the dorsal cuticle, sampled only
            // during actual substrate contact. No global tilt threshold.
            const fly = this.flies[j],
              i = fly.rig.bodyID * 9,
              h = fly.d.xmat,
              r = contact.frame
            const pressure = max(0, -sign * (h[i + 2] * r[0] + h[i + 5] * r[1] + h[i + 8] * r[2]))
            if (pressure) {
              const x = contact.pos,
                q = fly.d.qpos
              const side = (x[0] - q[0]) * h[i + 1] + (x[1] - q[1]) * h[i + 4] + (x[2] - q[2]) * h[i + 7]
              s.dorsal[0] = max(s.dorsal[0], pressure * min(1, max(0, 1 + side * 12)))
              s.dorsal[1] = max(s.dorsal[1], pressure * min(1, max(0, 1 - side * 12)))
            }
          }
          if (this.flies[j].wingIds.has(part)) {
            s.wing++
            s.wingDepth = max(s.wingDepth, -contact.dist * 10)
          }
          if (!plane) {
            if (a === this.fixed && this.onCanopy)
              this.onCanopy(d.time, part, this.flies[j].wingIds.has(part), max(0, -contact.dist * 10))
            if (abs(contact.frame[2]) < 0.65 && (a <= this.fixed || !this.passiveWalls))
              this.touch(s, j, part, contact.pos)
            if (a > this.fixed) s.walls[a - this.fixed - 1]++
            else s.rim++
          }
        } else {
          const k = Math.floor((a - 1 - extra) / geom)
          if (k === j) {
            const g = this.flies[j].rig,
              head = a - this.flies[j].offG
            if (head === g.frontGeom || g.antennaGeom.includes(head)) {
              const side = part >= g.firstLegGeom + 8 ? 1 : 0
              const joint = part - g.firstLegGeom - 8 * side
              if (joint >= 2 && joint <= 7) s.brush[side]++
            }
          } else {
            if (this.observePair) this.observePair(j, k, part, a - this.flies[k].offG, contact.dist * 10)
            s.meet.add(k)
            info[k].meet.add(j)
            this.touch(s, j, part, contact.pos)
            this.touch(info[k], k, a - this.flies[k].offG, contact.pos)
          }
        }
      }
      contact.delete()
    }
    contacts.delete()
  }
  advance(commands, N = this.iterations) {
    const {
      d,
      m,
      flies,
      runtime: { mj, G },
    } = this
    this.opt.timestep = 0.001 / N
    const info = commands.map((u) =>
      Object.assign(u, {
        support: 0,
        rim: 0,
        wing: 0,
        wingDepth: 0,
        brush: [0, 0],
        dorsal: [0, 0],
        anterior: [0, 0],
        abdominal: 0,
        walls: new Int32Array(this.walls.length),
        meet: new Set(),
        airForce: [0, 0, 0],
        sweepSpeed: [0, 0],
      }),
    )
    const mocap = this.moving ? d.mocap_pos : null
    const path = mocap
      ? this.walls.map((b, i) => [
          mocap[i * 3],
          mocap[i * 3 + 1],
          (b.left + b.right) * 0.05,
          (b.bottom + b.top) * 0.05,
        ])
      : null
    const controls = flies.map((b, i) => b.control(info[i], null, N))
    const micro = this.trace ? flies.map(() => new Float32Array(20 * G.nq)) : null
    for (let n = 0; n < N * 10; n++) {
      for (const controller of controls) if (controller.next().done) throw Error('关节驱动提前结束')
      if (n % (N / 4) === 0 && !d.ctrl.every(Number.isFinite)) throw Error('非有限肌肉输入')
      if (path)
        for (let i = 0; i < path.length; i++) {
          const [x, y, u, v] = path[i],
            alpha = (n + 1) / (N * 10)
          mocap[3 * i] = x + alpha * (u - x)
          mocap[3 * i + 1] = y + alpha * (v - y)
        }
      mj.mj_step(m, d)
      if (this.supportProbe) this.supportProbe(d, N)
      if (this.fullContact || n % (N / 4) === N / 4 - 1) this.contact(info)
      if (n % (N / 2) === N / 2 - 1) {
        const index = Math.floor(n / (N / 2))
        const fluid = d.qfrc_fluid
        for (let k = 0; k < flies.length; k++) {
          if (micro) micro[k].set(flies[k].d.qpos, index * G.nq)
          for (let i = 0; i < 3; i++) info[k].airForce[i] += fluid[G.nv * k + i] * 0.5
          const vel = flies[k].d.qvel
          info[k].sweepSpeed[0] += abs(vel[G.wl]) / 20
          info[k].sweepSpeed[1] += abs(vel[G.wr]) / 20
        }
      }
    }
    for (const s of info)
      for (let i = 0; i < 2; i++) s.brush[i] = min(1, s.brush[i] / (this.fullContact ? 10 * N : 40))
    for (const controller of controls) if (!controller.next().done) throw Error('力学步长未对齐')
    return { info, micro }
  }
}
