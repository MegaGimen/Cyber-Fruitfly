// The only applied currents are on leg and antennal afferents. No
// downstream cell label or direction is an input to either transducer.
import { legContact, overlap } from './leg_surface.mjs'
import { channel } from './contact_atlas.mjs'
import { receptorCurrent } from './antenna.mjs'
import profile from './chemical_profile.json' with { type: 'json' }
import legs from './leg_ids.json' with { type: 'json' }
const { max, min, exp, log, sqrt } = Math
const forelegs = ['L', 'R'].map((k) => ({
  f: [...channel['LgLG5_' + k], ...channel['LgLG8_' + k]],
  m: [...channel['LgLG6_' + k], ...channel['LgLG7_' + k]],
}))
const pads = ['1L', '1R', '2L', '2R', '3L', '3R'].map((q) => ({
  f: legs.indices['LgLG1b_' + q],
  m: legs.indices['LgLG1a_' + q],
}))
const va = ['L', 'R', 'unknown'].map((k) => channel['ORN_VA1v_' + k])
const decay = log(profile.rangeHz[0] / profile.rangeHz[1]) / 7
export const field = (d) => exp(-d * decay)
export function sensitivity(age, index = 0) {
  const two = profile.palmitoleic['2d'][index],
    seven = profile.palmitoleic['7d'][index]
  return two + (seven - two) * min(1, max(0, (age / 86400 - 2) / 5))
}
export function contactRates(age) {
  const f = min(1, max(0, (age / 86400 - 2) / 5))
  const { hd, seven } = profile.tm4c
  return [hd[0] + f * (hd[1] - hd[0]), seven[0] + f * (seven[1] - seven[0])]
}
class TasteEndings {
  constructor(offset = 0) {
    this.phase = new Map()
    for (const p of [...pads, ...forelegs])
      for (const cells of [p.f, p.m])
        this.phase.set(
          cells,
          Float64Array.from(cells, (i) => (i * 0.61803398875 + offset) % 1),
        )
  }
  excite(n, cells, dose, rate, dt) {
    const phase = this.phase.get(cells)
    const step = rate * dt * min(1, max(0, dose))
    const current = receptorCurrent(dt)
    for (let i = 0; i < cells.length; i++) {
      phase[i] += step
      const on = phase[i] >= 1
      if (on) phase[i]--
      n.inject(cells[i], on ? current : 0)
    }
  }
}
export class Peripheral {
  constructor() {
    this.proximal = true
    this.endings = new TasteEndings()
    this.mask = new Float64Array(6)
    this.sites = []
    this.phase = va.map((ids) => Float64Array.from(ids, (i) => (i * 0.61803398875) % 1))
  }
  reset(s) {
    s.hd ??= new Float64Array(6)
    s.hd.fill(0)
    s.ppkSeven ??= new Float64Array(6)
    s.ppkSeven.fill(0)
    s.paL = s.paR = 0
  }
  sample(s, a, b, d, blocked) {
    const p = a.cuticle,
      q = b.cuticle
    const coat = b.coat
    // Lin et al. S3/S4, short-range ligand shared by the two sexes.
    const center = q.transforms[0].x
    const left = coat.palmitoleic * field(sqrt(p.left.distanceToSquared(center)))
    const right = coat.palmitoleic * field(sqrt(p.right.distanceToSquared(center)))
    s.paL += left
    s.paR += right
    s.social += (left + right) / 2
    if (blocked || (!coat.tricosene && !coat.hd)) return
    this.mask.fill(0)
    this.sites.length = 0
    legContact(p, q, this.mask, 1, this.sites)
    // ppk25 afferents occur throughout the foreleg tarsus (Starostina
    // et al., Fig. 3). Gr32a input stays restricted to the distal sites.
    if (this.proximal)
      for (const pad of p.proximal)
        if (q.surfaces.some((t) => overlap(pad, t))) {
          this.sites.push({
            leg: pad.leg,
            segment: pad.segment,
            x: pad.center.x,
            y: pad.center.y,
            z: pad.center.z,
          })
        }
    for (const site of this.sites) {
      const j = site.leg
      if (site.segment >= 4) s.coating[j] = max(s.coating[j], coat.tricosene)
      s.ppkSeven[j] = max(s.ppkSeven[j], coat.tricosene)
      s.hd[j] = max(s.hd[j], coat.hd)
      s.sites.push({ ...site, donor: b.id, seven: coat.tricosene, hd: coat.hd })
    }
  }
  drive(n, s, a, cut, dt) {
    const dose = sensitivity(a.age)
    const left = cut.Or47b || cut.pheromone || cut.smell ? 0 : min(1, s.paL) * dose
    const right = cut.Or47b || cut.pheromone || cut.smell ? 0 : min(1, s.paR) * dose
    const current = receptorCurrent(dt)
    for (let h = 0; h < va.length; h++) {
      const cells = va[h],
        phase = this.phase[h]
      const step = dt * (h === 0 ? left : h === 1 ? right : (left + right) / 2)
      for (let j = 0; j < cells.length; j++) {
        phase[j] += step
        const on = phase[j] >= 1
        if (on) phase[j]--
        n.inject(cells[j], on ? current : 0)
      }
    }
    const [rateF, rateM] = contactRates(a.age)
    for (let j = 0; j < 6; j++) {
      const hd = cut.taste || cut.ppk23 || cut.ppk25 ? 0 : s.hd[j]
      const seven = cut.taste || cut.ppk23 || cut.no7T ? 0 : s.ppkSeven[j]
      this.endings.excite(n, pads[j].f, hd, rateF, dt)
      this.endings.excite(n, pads[j].m, seven, rateM, dt)
      if (j < 2) {
        this.endings.excite(n, forelegs[j].f, hd, rateF, dt)
        this.endings.excite(n, forelegs[j].m, seven, rateM, dt)
      }
    }
  }
}
