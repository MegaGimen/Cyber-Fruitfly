// This configuration only changes the physical deployment of young wings.
import { SensesRoom } from '../perception/room.mjs'
import { WingExpansion, last, deployDisk } from './size.mjs'
export class EmergenceRoom extends SensesRoom {
  emerge(initial) {
    const a = super.emerge(initial)
    if (a.age < last) {
      a.deployment = new WingExpansion(this.cfg.seed, a.id)
      a.deployment.update(a.age)
      deployDisk(a.mech.floorField)
    }
    return a
  }
}
