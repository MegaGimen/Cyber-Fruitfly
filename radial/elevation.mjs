// Explicit transfer hypothesis. Identical Na, K and leak currents to
// Hürkey's DLMn model. No measured DVMn gap strengths are assumed.
import { side, types, id } from '../motor/connect.mjs'
import { MembraneBank, weakGap } from '../motor/dlm.mjs'
import { muscleCurrent } from '../motor/flight.mjs'
import { VentralRoom } from './ventral.mjs'
export const sites = Array.from(id.ifm.keys())
  .filter((i) => types.ifm[i].startsWith('DVMn'))
  .sort((a, b) => side.ifm[a] - side.ifm[b])
if (sites.length !== 14 || sites.some((i, j) => side.ifm[i] !== +(j >= 7))) throw Error('DVMn 解剖位置错误')
export class Elevators {
  constructor({ dvmGap = false, substeps = 10, noTransient = false } = {}) {
    this.bank = new MembraneBank(sites.length)
    this.base = new Float64Array(sites.length)
    this.gap = dvmGap ? (weakGap * 4) / 6 : 0
    this.steps = substeps
    this.noTransient = noTransient
  }
  excite(drive, onset, cut) {
    for (let j = 0; j < sites.length; j++) {
      const k = sites[j]
      this.bank.current[j] = muscleCurrent(drive[k], this.noTransient ? 0 : onset[k], this.base, j)
    }
    this.coupling = cut.gap ? 0 : this.gap
  }
  ms() {
    const z = this.bank.ms(this.coupling, this.steps)
    let mask = 0
    for (let j = 0; j < sites.length; j++) if ((z >> j) & 1) mask |= 1 << sites[j]
    return mask
  }
}
export class ElevationRoom extends VentralRoom {
  constructor(cfg, settings = {}) {
    super(cfg, settings)
    for (const a of this.flies) this.installMuscles(a)
  }
  installMuscles(a) {
    if (!this.opticSettings.oldDvm) a.brain.wings.power.elevator = new Elevators(this.opticSettings)
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.opticSettings) this.installMuscles(a)
    return a
  }
}
