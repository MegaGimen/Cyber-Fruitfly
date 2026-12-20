// Isolated, quasistatic kinematic measurements. The table stores distal
// position and minimum gap only. It cannot decide to groom or remove dust.
import { loadRuntime } from '../observe/world/node.mjs'
import { Grooming } from '../motor/grooming.mjs'
import { Notum } from '../motor/notum.mjs'
import { writeFile } from 'node:fs/promises'
const { mj, G } = await loadRuntime(false)
const m = mj.MjModel.from_xml_string(G.xml.replace(/<size [^>]*\/>/, '<size memory="4M" nkey="1"/>'))
for (const [k, v] of Object.entries(G.override)) m[k].set(v)
const d = new mj.MjData(m)
const { abs, asin, atanh, tanh, PI, min, max } = Math
const addr = G.legs.map((i) => m.actuator_trnid[2 * i])
const cycle = 24,
  amplitude = 21,
  sweep = 7
const phases = Array.from({ length: cycle }, (_, i) => (i * 2 * PI) / cycle)
const levels = Array.from({ length: amplitude }, (_, i) => i / (amplitude - 1))
const target = new Float64Array(42),
  pads = new Float64Array(6)
const head = new Grooming(),
  back = new Notum()
function sample(front) {
  const q = d.qpos
  q.set(m.qpos0)
  q[2] = 1
  for (let k = 0; k < target.length; k++) {
    const j = addr[k]
    q[m.jnt_qposadr[j]] = min(m.jnt_range[j * 2 + 1], max(m.jnt_range[j * 2], target[k]))
  }
  mj.mj_kinematics(m, d)
  const from = front ? G.firstLegGeom : G.midLegGeom + 16
  const foot = G.pads[front ? 0 : 4]
  const ref = front ? G.frontGeom : 1
  const l = d.geom_xpos,
    p = d.xpos
  const tip = [0, 1, 2].map((i) => 10 * (p[foot * 3 + i] - l[ref * 3 + i]))
  let gap = 1
  for (let k = front ? 2 : 3; k < 8; k++) {
    if (front) {
      for (const to of [ref, ...G.antennaGeom])
        gap = min(gap, 10 * mj.mj_geomDistance(m, d, to, from + k, 0.09, null))
    } else {
      const pos = [0, 1, 2].map((i) => 10 * (l[3 * (from + k) + i] - q[i]))
      if (pos[2] < -0.05 || pos[0] > 0.4 || pos[0] < -0.63 || pos[1] < 0) continue
      gap = min(gap, 10 * mj.mj_geomDistance(m, d, ref, from + k, 0.09, null))
    }
  }
  return [...tip, gap].map((x) => +x.toFixed(6))
}
try {
  mj.mj_setConst(m, d)
  const anterior = [],
    posterior = []
  head.load.fill(1)
  for (let j = 0; j < sweep; j++) {
    head.slow = asin(atanh(tanh(2.5) * ((2 * j) / (sweep - 1) - 1)) / 2.5)
    anterior.push(
      levels.map((k) =>
        phases.map((phi) => {
          head.fast = phi
          head.level = k / 1.49
          head.reach(target.fill(0), pads)
          return sample(true)
        }),
      ),
    )
  }
  for (const k of levels) {
    back.level.fill(k)
    posterior.push(
      phases.map((phi) => {
        back.phase = phi
        back.reach(target.fill(0), pads)
        return sample(false)
      }),
    )
  }
  for (const k of [0, 8, 12, 16, 18, 19, 20]) {
    const a = anterior.flatMap((s) => s[k].map((x) => x[3]))
    const b = posterior[k].map((x) => x[3])
    console.log(levels[k], min(...a), max(...a), min(...b), max(...b))
  }
  await writeFile(
    new URL('surfaces.json', import.meta.url),
    JSON.stringify({ cycle, amplitude, sweep, anterior, posterior }) + '\n',
  )
} finally {
  d.delete()
  m.delete()
}
