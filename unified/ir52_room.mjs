import {wingPosture} from './wing_posture.mjs'
// The experimental chamber differs only at sensory inputs. Transforms are
// prepared once using the shared body pose, before *any* actor moves.
import { LensRoom } from '../radial/active.mjs'
import { Exposure, wingFrame } from './ir52_touch.mjs'
import { Ir52 } from './ir52_receptor.mjs'
import { Peripheral } from './tarsal_input.mjs'
class Receptor extends Peripheral {
  constructor(cfg) {
    super()
    this.field = new Exposure()
    this.option = cfg
    this.channel = new Ir52(cfg.hz)
  }
  reset(s) {
    super.reset(s)
    this.field.reset()
  }
  sample(s, a, b, d, blocked) {
    super.sample(s, a, b, d, blocked)
    if (!blocked) this.field.sample(a.exposedSkin, b.exposedSkin, b.coat.extract ?? 1)
  }
  drive(n, s, a, cut, dt) {
    super.drive(n, s, a, cut, dt)
    this.channel.drive(
      n,
      this.option.cover ? this.field.cover : this.field.peak,
      { ...cut, ...this.option.cut },
      dt,
    )
  }
}
export class IrRoom extends LensRoom {
  constructor(cfg, option) {
    super(cfg)
    this.protocol = option
    for (const a of this.flies) a.rival.skin = new Receptor(option)
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.protocol) a.rival.skin = new Receptor(this.protocol)
    return a
  }
  expose() {
    if (this.flies.length > 1)
      for (const a of this.flies)
        if (a.alive) {
          const { body: p, reproductive: r, rival: q } = a
          const pose = {
            beat: p.beats,
            ratio: a.deployment?.r,
            wingL: p.left,
            wingR: p.right,
            displays: r.song ? [Math.max(r.song.left, q.left), Math.max(r.song.right, q.right)] : [0, 0],
          }
          if(a.thirstCandidate?.direction)wingPosture(pose)
          a.exposedSkin = wingFrame(pose, a.cuticle, a.exposedSkin)
        }
    super.expose()
  }
}
