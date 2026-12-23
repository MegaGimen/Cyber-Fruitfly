// Observations never alter the body, network, or stimulus schedule.
import { Observation as Base } from '../labella/record.mjs'
import { DropRoom, gap } from './room.mjs'
import { shape } from './cap.mjs'
import { prepare } from './scenes.mjs'
export class Observation extends Base {
  constructor(id, Room = DropRoom, initial = prepare) {
    super(id, Room, initial)
    this.annotate(null)
  }
  annotate(previous) {
    const w = this.w,
      f = this.frame
    for (const [k, d] of w.food.entries())
      if (d.drop) {
        const p = f.food[k]
        p.cap = shape(d)
        p.prior = previous?.food[k]?.cap ?? p.cap
        p.profile = d.drop.pinned ? 'pinned' : 'similar'
      }
    for (const [i, v] of f.flies.entries()) {
      const q = v.feedback,
        a = w.flies[i]
      if (!q) continue
      const u = a.palate.primary
      const n = (q.taste = {
        count: { ...u.counts },
        drive: Array.from(u.hz),
        gain: Array.from(u.weights),
        release: u.total,
        foot: Array.from(a.palate.legs),
        lipMask: a.jaw.last?.hit.slice() ?? [-1, -1],
        water: a.brain.water.afferent.reduce((s, v) => s + v, 0),
        gap: null,
      })
      if (a.pads.last?.depth[0] != null) {
        for (const d of w.food)
          if (d.drop && d.amount > 0)
            for (const b of a.pads.body.surfaces)
              if (b.name === 'head_collision' || b.name.startsWith('thorax_collision')) {
                n.gap = Math.min(n.gap ?? Infinity, gap(b, d))
              }
      }
      const tag = (key, name, flag) => {
        const x = a.id + ':' + key
        if (!flag || this.firsts.has(x)) return
        this.firsts.add(x)
        this.log.unshift({
          index: this.end,
          subject: i,
          ms: f.ms,
          label: (v.pose.sex === 'F' ? '雌' : '雄') + '蝇 ' + v.id + ' ' + name,
        })
      }
      tag(
        'sugar',
        '足端首次接触糖液',
        n.foot.some((x) => x > 0),
      )
      tag(
        'lip',
        '唇瓣首次接触糖液',
        n.drive.some((x) => x > 0),
      )
      tag('fdg', 'Fdg 首次放电', n.count.GNG588 > 0)
      tag('mn', '甜味通路 MN9 首次放电', n.count.MN9 > 0)
      tag('drop', '头胸碰撞体与液滴重叠', n.gap != null && n.gap < 0)
    }
    if (this.log.length > 64) this.log.length = 64
  }
  next() {
    const last = this.end,
      previous = this.frame
    super.next()
    if (last !== this.end) this.annotate(previous)
  }
}
