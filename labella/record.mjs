import { Observation as Base } from '../perception/record.mjs'
import { ContactRoom } from './room.mjs'
import { mealNL } from '../endocrine/hydration.mjs'
export class Observation extends Base {
  constructor(id, Room = ContactRoom, prepare) {
    super(id, Room, prepare)
  }
  next() {
    const before = this.frame
    const last = this.end
    super.next()
    // Navigation reads a frozen observation, never today's digestive state.
    if (this.end === last) return
    for (const [i, current] of this.frame.flies.entries()) {
      const a = this.w.flies[i],
        previous = before.flies[i]
      const q = current.feedback
      if (!q || !previous) continue
      const remaining = a.digest.volume * mealNL
      const food = current.food - previous.food
      const water = current.water - previous.water
      const lastVolume = previous.feedback?.meal?.volume ?? 0
      const drawn = q.jaw?.amount ?? 0
      if (previous.feedback && Math.abs(remaining + food + water - lastVolume - drawn) > 1e-6)
        throw Error('本帧口中存量与吞咽不一致')
      const source = q.jaw?.source ?? -1
      q.meal = {
        food,
        water,
        volume: remaining,
        type: source < 0 ? null : this.frame.food[source].pure ? 'water' : 'food',
        lips: a.stimulus.sweet,
        foot: Math.max(...a.stimulus.tarsal),
        pump: a.brain.mouth.pump,
      }
    }
  }
}
