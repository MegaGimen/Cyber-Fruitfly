import { ContactRoom } from '../labella/room.mjs'
import { respirometry } from './budget.mjs'
export class CalorimetryRoom extends ContactRoom {
  constructor(cfg, params = {}) {
    super(cfg)
    this.exchangeHeat = respirometry(params)
  }
}
