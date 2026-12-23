import { Habitat } from '../habitat/world.mjs'
import { install } from '../wake/field.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { halfDirect } from '../dimming/half.mjs'
import { innervate } from '../visceral/path.mjs'
import { transduce } from '../moisture/response.mjs'
export function preparation(cfg, options = {}) {
  const w = halfDirect(install(new Habitat(structuredClone(cfg)), lock.parameters))
  for (const a of w.flies) {
    if (!options.noPharynx) innervate(a, options.glu ?? 0)
    if (!options.noSacculus) transduce(a, options.projection ?? null)
  }
  return w
}
