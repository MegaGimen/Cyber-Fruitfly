// TTMn threshold and left/right remap have already been applied. One
// upward crossing can elicit one muscle excitation. A 10-ms rate step
// cannot identify more spikes within that volley. No second neural relay.
import { twitchMs } from '../motor/jump.mjs'

// Furuya et al. MEMS 2016 Fig 8, boxed interval. tools/jump_force.py
// estimates the integral of the whole-fly trace, including support.
// Treat the measured magnitude as a conservative axial-force estimate,
// split equally between both legs. Only the COM projection is vertical.
const shortenedMs = 7.611940298507463
const transmission = 0.24926963737834873
const peakUN = 101
const alphaArea = (ms) => Math.E * twitchMs * (1 - (1 + ms / twitchMs) * Math.exp(-ms / twitchMs))
export const singleImpulse = peakUN * transmission * alphaArea(shortenedMs)
const decay = Math.exp(-10 / twitchMs)
const supportDecay = Math.pow(0.9, 10)
export function tdtContraction(a, mech, drive, silent, dt, mass) {
  if (dt !== 0.01) throw Error('Expected 10 ms body interval')
  const muscle = mech.tdt,
    stance = mech.stance
  const L = muscle.spikes[0],
    R = muscle.spikes[1]
  for (let j = 0; j < 2; j++) {
    const input = drive.twitch[j]
    muscle.pads[j] = mech.foot * stance.contact[j]
    const event = !silent && input > 0 && muscle.voltage[j] <= 0
    muscle.voltage[j] = input
    muscle.spikes[j] += +event
    // Exact 10 ms update for the isometric alpha response. Refractoriness
    // (1–4 ms under paired stimulation) ends before the next possible onset.
    if (event || muscle.calcium[j] || muscle.activation[j]) {
      const transient = Math.min(1, muscle.calcium[j] + +event)
      muscle.calcium[j] = transient * decay
      muscle.activation[j] = Math.min(
        1,
        decay * (muscle.activation[j] + (Math.E * transient * 10) / twitchMs),
      )
    }
  }
  const load = Math.sqrt(muscle.pads[0] * muscle.pads[1])
  muscle.support = load + (muscle.support - load) * supportDecay
  const loaded = stance.transmitted(a, muscle.spikes, L, R)
  // A single freely shortening response transfers its integral in this
  // sample. Persisting isometric tension is not another ground impulse.
  // 1 microNewton millisecond / mg = 1 mm/s. Body gravity acts separately.
  return (singleImpulse * loaded * mech.foot * drive.capacity) / mass
}
