// Local antagonists confer an independent failure mode: a male can
// initiate dismount and still be attached. The target classes are broad
// abdominal nerve candidates, not identified dsx types.
import db from './grip.json' with { type: 'json' }
import { vec, mean, clip } from '../motor/connect.mjs'
import { AbdominalCord } from './abdominal.mjs'
import { mix } from '../endocrine/brain.mjs'
const { tanh, max } = Math
const cell = (key) => vec(db.groups[key].length)
const matrix = {}
for (const [k, e] of Object.entries(db.edges)) {
  const n = new Float64Array(e)
  matrix[k] = (x, out, scale = 1) => {
    for (let j = 0; j < n.length; j += 3) out[n[j]] += n[j + 2] * scale * x[n[j + 1]]
  }
}
// The shared pressure input is identical for all afferent candidates.
// Summing their weights once is exact, without an edge cutoff.
const afferents = cell('sensory').fill(1),
  inhibition = cell('inhibitory'),
  excitation = cell('clasp')
matrix['sensory>inhibitory'](afferents, inhibition, 1 / 308)
matrix['sensory>clasp'](afferents, excitation, 1 / 35)
export class LocalCord extends AbdominalCord {
  constructor() {
    super()
    this.sensory = this.request = this.localGaba = this.localMotor = this.detach = 0
    this.gad = cell('inhibitory')
    this.gadBias = cell('inhibitory')
    this.force = cell('clasp').fill(1)
    this.command = cell('clasp')
    this.cancel = cell('clasp')
  }
  step(pressure, alarm, cut, dt = 0.01) {
    // Only applied pressure may excite the afferents. The area over which
    // material flows is a separate quantity used by the physical seal.
    const signal = cut.genitalPiezo ? 0 : clip((cut.linearPressure ? 1 : 1.8) * pressure)
    this.sensory = mix(this.sensory, signal, 0.022, dt)
    this.release = this.request
    super.step(cut.linearPressure ? pressure : this.sensory, alarm, cut, dt)
    this.request = this.release
    const { gad, gadBias, force, command, cancel, sensory, request, cdn } = this
    // Mechanosensory input to local GABAergic cells and the motor pool.
    // Disinhibition of the local reflex as persistence declines is a
    // functional gain hypothesis. The direct CDN contacts inhibit both.
    matrix['cdn>inhibitory'](cdn, gadBias.fill(0), 1 / 52)
    for (let j = 0; j < gad.length; j++) {
      const current = max(0, sensory * inhibition[j] - gadBias[j])
      gad[j] = mix(gad[j], cut.Gad1 ? 0 : tanh(current), 0.075, dt)
    }
    matrix['inhibitory>clasp'](gad, cancel.fill(0), 1 / 710)
    matrix['cdn>clasp'](cdn, command.fill(0), 1 / 34)
    let active = 0
    for (let j = 0; j < force.length; j++) {
      const closer = 1 + 0.32 * tanh(excitation[j] * sensory)
      const antagonist = (cut.Gad1 ? 0 : cancel[j]) * (0.04 + 2.8 * request)
      const depolarization = closer - antagonist - 0.07 * tanh(command[j])
      const tonic = cut.tonicGlu ? 1 : clip(depolarization)
      force[j] = mix(force[j], tonic, 0.041, dt)
      active += force[j]
    }
    this.localMotor = active / force.length
    this.localGaba = mean(gad)
    const relief = clip(1 - this.localMotor)
    this.detach = mix(this.detach, relief, 0.14, dt)
    this.release = request + (this.detach - request) * sensory
    return this
  }
}
