// Historical physical inputs. Only offline reference calculations import this.
import { legContact } from './leg_surface.mjs'
class PointSource {
  sample(s, a, b, d, blocked) {
    s.social += b.plume * Math.exp(-d / 11)
    if (!blocked && b.coat.tricosene > 0 && a.cuticle && b.cuticle)
      legContact(a.cuticle, b.cuticle, s.coating, b.coat.tricosene, s.sites)
  }
}
export function uncouple(a) {
  if (!a.scentRelay) return
  a.brain.chemistry = a.scentRelay.original
  delete a.scentRelay
}
export function archiveSkin(w) {
  for (const a of w.flies) {
    uncouple(a)
    const v = +(a.sex === 'M')
    a.coat = { cva: a.coat.levels?.cva ?? v, tricosene: a.coat.levels?.tricosene ?? v }
    a.rival.skin = new PointSource()
  }
  return w
}

// Matched early contact trials used the same 25-unit stimulus as LgAG1.
export function sustainedCurrent(a) {
  a.rival.skin.endings = {
    excite(n, cells, dose) {
      for (const i of cells) n.inject(i, 25 * Math.min(1, Math.max(0, dose)))
    },
  }
}
