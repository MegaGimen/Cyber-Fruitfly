// Independent observation only. Freeze all arrays before the next step.
import { Record } from '../unified/record.mjs'
import { instrument } from '../radial/record.mjs'
import { release } from './scenes.mjs'
import { EmergenceRoom } from '../emergence/room.mjs'
import probes from './panel.json' with { type: 'json' }
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length
function sensory(w, f) {
  instrument(w, f)
  for (const [i, a] of w.flies.entries()) {
    const q = f.flies[i],
      b = a.brain,
      m = b.environment,
      h = a.rival.skin.field,
      n = a.rival.core,
      s = a.stimulus
    // Keep the physical size in the frame even at the moment of eclosion
    // before any subsequent sensory step. Rewind must restore exactly this size.
    q.pose.wingRatio = a.deployment?.r ?? 1
    const ready = q.alive && f.dt === 10 && a.optics.ready
    if (!ready) {
      q.feedback = null
      continue
    }
    const edge = Uint8Array.from(h.load, (x) => +(x > 0))
    const counts = n
      ? Object.fromEntries(
          Object.entries(probes).map(([tag, group]) => [
            tag,
            group.reduce((sum, [j, body]) => {
              if ((n.localInputs ? n.bodyId(j) : n.graph.ids[j]) !== body) throw Error('触角或翅部观察编号不符')
              return sum + n.spikes[j]
            }, 0),
          ]),
        )
      : null
    q.feedback = {
      edge,
      counts,
      coverage: Float32Array.from(h.cover),
      humidity: Array.from(s.humidity),
      moist: Array.from(m.rate.slice(6, 8)),
      dry: Array.from(m.rate.slice(4, 6)),
      ir8: [...m.ir8a],
      foot: s.waterFoot,
      lips: Array.from(s.waterLips),
      water: a.digest.pureNL,
      pharynx: b.feeding.aqueous.instant,
      in1: mean(b.feeding.in1),
      entry: b.feeding.entry,
      waterNL: a.stats.waterNL,
    }
    if (a.jaw) {
      const cue = a.jaw.last
      const amount = cue && cue.index >= 0 ? a.stats.intakeBySource[cue.index] - cue.before : 0
      if (amount > 0 && !cue.hit.includes(cue.index)) throw Error('未接触液体却发生取液')
      q.feedback.jaw = cue
        ? {
            at: cue.at,
            low: cue.low,
            hit: cue.hit.slice(),
            source: cue.index,
            amount,
            pose: cue.pose,
            valve: cue.valve ?? null,
          }
        : null
    }
  }
}
export class Observation extends Record {
  constructor(id, Room = EmergenceRoom, prepare = release) {
    super(id, Room, prepare, sensory)
    this.firsts = new Set()
  }
  next() {
    const k = this.end
    super.next()
    if (k === this.end) return
    for (const [i, a] of this.frame.flies.entries()) {
      const f = a.feedback
      if (!f) continue
      const note = (key, label) => {
        const x = a.id + '/' + key
        if (this.firsts.has(x)) return
        this.firsts.add(x)
        const member = (a.pose.sex === 'F' ? '雌' : '雄') + '蝇 ' + a.id
        this.log.unshift({ index: this.end, subject: i, ms: this.frame.ms, label: member + ' ' + label })
      }
      if (f.coverage[6]) note('wingL', '左翅缘首次触碰')
      if (f.coverage[7]) note('wingR', '右翅缘首次触碰')
      for (const tag of ['WG1', 'AN05B102d', 'ANXXX151']) if (f.counts?.[tag]) note(tag, tag + ' 首次放电')
      if (f.jaw?.amount > 0) note('draw', '首次从液盘取液')
      if (f.foot > 0) note('wetFoot', '前足首次触水')
      if (f.lips.some((x) => x > 0)) note('wetLips', '唇瓣首次触水')
      if (f.water > 0) note('liquid', '水首次进入口腔')
    }
    if (this.log.length > 64) this.log.length = 64
  }
}
