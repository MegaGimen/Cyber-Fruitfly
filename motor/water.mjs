import db from './water.json' with { type: 'json' }
import { projectors } from './subgraph.mjs'
import { clip, types } from './connect.mjs'
const { vec, P, groups, cells } = projectors(db)
export const waterIDs = groups.water
const sides = waterIDs.map((i) => cells[i][2] - 1)
export class WaterTaste {
  afferent = vec('water')
  relay = vec('relay')
  input = vec('motor')
  sample(s, cut) {
    const { afferent, relay, input } = this
    for (let i = 0; i < afferent.length; i++)
      afferent[i] = cut.ppk28 || cut.labellar || cut.taste ? 0 : s.waterLips[sides[i]]
    P['water>relay'](afferent, relay.fill(0), 0.05)
    for (let i = 0; i < relay.length; i++) relay[i] = cut.waterRelay ? 0 : Math.tanh(relay[i])
    P['relay>motor'](relay, input.fill(0))
    // Tarsal PER is supported behaviorally. Its central path is unresolved.
    // A separate functional drive reaches the two extension pools, never labellar afferents.
    const foot = cut.tarsus || cut.taste ? 0 : s.waterFoot
    let extension = 0
    for (let i = 0; i < input.length; i++) {
      if (types.proboscis[i].startsWith('MN4')) input[i] += 17 * foot
      if (types.proboscis[i] !== 'MN9') continue
      input[i] += 17 * foot
      extension += Math.max(0, Math.tanh(input[i] / 17))
    }
    return clip(extension)
  }
}
