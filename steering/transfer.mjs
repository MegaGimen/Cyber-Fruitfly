// This optional instrument replaces ONLY the static wall accumulator during
// the existing premotor sum in habitat/controller.mjs. At the entry and exit
// of that sum, all non-steering uses of the same sensor packet are intact.
import { VisualDrive } from './field.mjs'
const { min, max } = Math
export function installDrive(w, params = {}, cut = {}) {
  for (const a of w.flies) {
    const b = a.brain,
      m = b.environment,
      f = b.wings
    if (!w.cfg.integrated || b.channels) throw Error('Requires one integrated controller')
    const visual = (b.channels = new VisualDrive(params))
    visual.blocks = { ...cut }
    visual.elapsedMS = 0
    visual.lightDrive = 0
    visual.taps = 0
    visual.hold = null
    const sense = m.premotor.bind(m),
      afferents = f.afferents.bind(f)
    m.premotor = (brain, s, block) => {
      sense(brain, s, block)
      const dt = (w.ms - visual.elapsedMS) * 0.001
      visual.elapsedMS = w.ms
      // Sample only the image. Gain falls with loss of tarsal support.
      // The existing flight pathways receive their own visual inputs.
      const unit = visual.signal(s.retina, dt, visual.blocks)
      visual.lightDrive = unit * max(0, min(1, s.foot))
      if (visual.hold !== null) throw Error('Visual packet used twice')
      // The old static contrast term and its priority factor are both zeroed.
      // Use an existing additive port for the new descending current. The
      // pre-existing exploration term is unaltered after the sum.
      visual.hold = [s.wallL, s.wallR, s.front, m.explore]
      s.wallL = s.wallR = s.front = 0
      m.explore += visual.lightDrive
      visual.taps++
    }
    f.afferents = (s, legs, block) => {
      if (!visual.hold) throw Error('Out of phase sensory update')
      ;[s.wallL, s.wallR, s.front, m.explore] = visual.hold
      visual.hold = null
      return afferents(s, legs, block)
    }
  }
  return w
}
