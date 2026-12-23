// A common sensory preparation for all releases. The controller never
// sees the scene id, a desired motion, the analysis arm or any trajectory.
import { IrRoom } from '../unified/ir52_room.mjs'
import { transduce } from '../moisture/response.mjs'
import { innervate } from '../visceral/path.mjs'
function attach(a) {
  transduce(a)
  innervate(a)
}
export class SensesRoom extends IrRoom {
  constructor(cfg) {
    super(cfg, { hz: 60, cover: true })
    for (const a of this.flies) attach(a)
    this.attached = true
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.attached) attach(a)
    return a
  }
}
