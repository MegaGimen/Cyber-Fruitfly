import { Observation as Body } from '../meniscus/record.mjs'
import { join, readCord } from './room.mjs'
export class Observation extends Body {
  constructor(id, pores = null) {
    super(id)
    join(this.w, pores)
    this.merged()
  }
  merged() {
    for (const [j, f] of this.frame.flies.entries()) {
      const a = this.w.flies[j]
      f.central = readCord(a)
      const field = a.central.field
      if (field) {
        f.central.pores = {wet: field.wet.slice(), below:field.below.slice(),
          sweet:a.palate.primary.tastePores.slice(), water:a.palate.primary.wetPores.slice(),
          frame: field.atlas.frame, deg: field.atlas.deg, I: field.atlas.I}
      }
      f.pose.lipPitch = f.central.bend.slice()
      if (f.feedback?.taste) {
        const t = f.feedback.taste
        t.water = f.central.water
        t.count.LB3a = f.central.water
      }
    }
    // An MN9 pulse can originate anywhere in the combined preparation.
    for (const item of this.log)
      if (item.index === this.end && item.label.includes('甜味通路 MN9'))
        item.label = item.label.replace('甜味通路 MN9', '中枢 MN9')
  }
  next() {
    const previous = this.end
    super.next()
    if (this.end !== previous) this.merged()
  }
}
