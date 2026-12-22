import { archiveSkin } from './archive_skin.mjs'
import body from '../fly-brain/public/data/bodymap.json' with { type: 'json' }
import { graph } from './native_node.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
// Offline only. Keep the exact 8dac804 stimulus for regression and paired
// comparisons, without an alternative setting in the room or scene files.
import { groups } from './rivals.mjs'
class ArchivedAntennae {
  reset() {
    this.level = 0
  }
  sample(recipient, donor, coat, d) {
    this.level += coat.cva * Math.exp(-d / 4)
  }
  drive(n, dt, cut) {
    const c = cut.cVA || cut.smell ? 0 : this.level
    for (const i of groups.ORN_DA1) n.inject(i, cut.Or67d ? 0 : (25 * c) / (0.24 + c))
    for (const i of groups.ORN_DL3) n.inject(i, cut.Or65a ? 0 : (25 * c) / (0.2 + c))
  }
}
export function pointCell(w) {
  for (const a of w.flies)
    if (a.sex === 'M') {
      a.rival.core = new NerveCord(graph, 0.275, 2000, 0.15)
      a.rival.photo = new Float32Array(body.eyes.reduce((s, q) => s + q.idx.length, 0))
    }
  return w
}
export function archiveOdor(w) {
  archiveSkin(w)
  for (const a of w.flies) a.rival.nose = new ArchivedAntennae()
  return pointCell(w)
}
