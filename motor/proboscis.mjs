import { gain, project as P, vector, types, side, clip, settle, mean } from './connect.mjs'
const { max, tanh } = Math
// Parallel LB3b/c and Fdg pathways. Anatomical bridges are candidates.
// Labellar torque is grouped: the mesh has one actuator per labellar side.
export class Proboscis {
  constructor() {
    this.taste = vector('taste')
    this.fdg = vector('fdg')
    this.primary = vector('tasteIN')
    this.secondary = vector('fdgIN')
    this.motor = vector('proboscis')
    this.input = vector('proboscis')
    this.lab = [0, 0]
    this.hinge = 0
    this.open = 0
    this.pump = 0
  }
  update(sweet, extension, cut, oral, water) {
    const { taste, fdg, primary, secondary, motor, input, lab } = this
    taste.fill(sweet)
    P['taste>fdg'](taste, fdg.fill(0), 1 / 10)
    for (let i = 0; i < fdg.length; i++) fdg[i] = cut.Fdg ? 0 : tanh(fdg[i])
    P['taste>tasteIN'](taste, primary.fill(0), 0.05)
    P['fdg>fdgIN'](fdg, secondary.fill(0), 0.02)
    for (let i = 0; i < primary.length; i++) primary[i] = tanh(primary[i] * gain.tasteIN[i])
    for (let i = 0; i < secondary.length; i++) secondary[i] = tanh(secondary[i] * gain.fdgIN[i])
    P['tasteIN>proboscis'](primary, input.fill(0))
    P['fdgIN>proboscis'](secondary, input, 0.68)
    if (water) for(let i=0;i<input.length;i++) input[i] += water[i]
    // Local motor time scale (20 ms). Saturating muscle activation.
    settle(motor, input, 0.39347, 1 / 17)
    let jaw = 0,
      rostrum = 0
    lab.fill(0)
    for (let i = 0; i < motor.length; i++) {
      const t = types.proboscis[i]
      if (cut[t]) motor[i] = 0
      if (t === 'MN9') rostrum += motor[i]
      else if (t === 'MN4a' || t === 'MN4b') jaw += motor[i]
      else lab[side.proboscis[i]] += motor[i]
    }
    this.pump = extension * clip(rostrum)
    this.hinge = this.pump * tanh(jaw * 1.15)
    // Tarsal taste can recruit extension. Lobe spreading additionally
    // depends on the proboscis touching the liquid surface in the arena.
    for (let i = 0; i < 2; i++) lab[i] = this.pump * tanh(lab[i] * 0.76) * (oral?.gate ?? 1)
    this.open = clip(1.4 * max(0, this.hinge * mean(lab)))
  }
  write(u) {
    u.pump = this.pump
    u.hinge = this.hinge
    u.labL = this.lab[0]
    u.labR = this.lab[1]
  }
}
