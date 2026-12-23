// Observation only. No recorded stimulus, event, pose or readout is fed
// to the controller. The signal and contact frames precede body motion.
import { Record } from '../unified/record.mjs'
import { LensRoom } from './active.mjs'
import { release } from './scenes.mjs'
import { Camera } from './camera.mjs'
import { family } from '../motor/flight.mjs'
import { side, types } from '../motor/connect.mjs'
const { round, min, max } = Math
const chronological = (v, group) => {
  const row = [0, 0]
  for (let k = 0; k < 2; k++) row[side[group][k]] = v[k]
  return row
}
function unpack(a, photo) {
  const b = a.brain,
    f = b.wings,
    z = a.optics,
    m = a.mech,
    S = m.stance
  const pixels = photo ? Uint8Array.from(photo, (v) => round(255 * min(1, max(0, (v + 1) / 2)))) : null
  const pulse = [0, 0]
  if (z.ready && a.alive)
    for (const mask of f.power.spikes)
      if (mask) for (let i = 0; i < 24; i++) if ((mask >> i) & 1) pulse[family[i] & 1]++
  const coxa = (t) => [...f.long].filter((_, i) => types.long[i] === t)
  return {
    pixels,
    lc4: [...z.velocity.max],
    lplc: [...z.max],
    input: chronological(f.buf.gf, 'gf'),
    gf: chronological(f.gf, 'gf'),
    dnp02: coxa('DNp02'),
    dnp11: coxa('DNp11'),
    ttm: chronological(f.jump, 'jump'),
    contact: z.ready ? S.contact.slice() : null,
    tdt: m.tdt.spikes.slice(),
    spikes: m.tdt.spikes[0] + m.tdt.spikes[1],
    impulse: S.impulse,
    force: m.wingForce,
    pulse,
    lip: a.stimulus.waterLips ? max(...a.stimulus.waterLips) : 0,
    mouth: b.mouth.pump,
    support: !!a.physical.support,
    local: true,
  }
}
export function instrument(w, frame) {
  const sensed = frame.dt === 10 ? max(0, w.t - 0.01) : w.t
  frame.sensedMs = round(1000 * sensed)
  frame.rails = w.objects(sensed)
  frame.disks = w.discs(sensed)
  // Preview the resting optic field before the first nerve update. Separate
  // cameras avoid changing adaptation or the initial neural state.
  let preview
  if (w.flies.some((a) => a.alive && !a.optics.ready))
    preview = w.flies.map((a) => {
      if (!a.alive) return null
      const q = new Camera()
      q.pose(a, w.t, false)
      return q
    })
  for (const [i, a] of w.flies.entries()) {
    const q = a.optics
    const photo = !a.alive
      ? null
      : q.ready
        ? q.camera.image
        : preview[i].capture(w, preview.filter(Boolean), w.objects(), false, w.discs())
    frame.flies[i].optic = unpack(a, photo)
  }
}
export class Observation extends Record {
  constructor(id) {
    super(id, LensRoom, release, instrument)
  }
}
