import {lplcState,advanceLPLC4,writeLPLC4} from './lplc4.mjs'
const retinalHooks=new WeakMap()
import { frontalState, advanceFrontal } from './frontal_vision.mjs'
// Both sexes sample the same optical image used by the looming pathway.
// The courtship modulation uses the shared male pC1 pool only when present.
// All geometric projection and occlusion occurs in the eye, before this step.
import { project as P, clip, settle } from '../motor/connect.mjs'
import { freshVisual, sampleMotion, alphaLC } from './retinal_motion.mjs'
const { max } = Math
import anatomy from '../motor/projections.json' with { type: 'json' }
import social from './social.json' with { type: 'json' }
const ids = (name) => anatomy.groups[name].map((i) => anatomy.cells[i][0])
const smpIds = ids('smp'),
  ttuIds = ids('tutu'),
  lcIds = ids('lc')
export function bindRetina(a) {
  const q = a.thirstCandidate
  q.objectMotion ??= freshVisual()
  if (q.court) q.court.front ??= frontalState()
  q.lplc4??=lplcState(!!q.court)
  const wings=a.brain.wings
  if (!retinalHooks.has(wings)) {
    const prior=wings.retinalInput
    if(!prior)throw Error('Missing common retinal input')
    retinalHooks.set(wings,prior)
    wings.retinalInput=(out,cut)=>{
      prior(out,cut)
      writeLPLC4(a.thirstCandidate.lplc4,out,cut)
    }
  }
  const p = a.brain.pursuit
  p.update = visualUpdate.bind(p, a)
}
export function unbindRetina(a) {
  const wings=a.brain.wings
  if(retinalHooks.has(wings)){
    wings.retinalInput=retinalHooks.get(wings)
    retinalHooks.delete(wings)
  }
  delete a.brain.pursuit.update
}
function visualUpdate(a, b, _s, cut) {
  const blocked = cut.bodyIds ? new Set(cut.bodyIds) : null
  const state = this.corticalInput
  const { lc } = b
  const { tutu, pc, smp, gate } = this
  const u = this.depolarization
  for (let i = 0; i < pc.length; i++) {
    const ix = social.views.pcVisual[i]
    const id = social.cells[social.groups.pc[ix]][0]
    pc[i] = !state || cut.P1 || blocked?.has(id) ? 0 : state[ix]
  }
  P['pc1vis>smp'](pc, u.fill(0), 1 / 340)
  settle(smp, u, 0.16, cut.SMP054 ? 0 : 1)
  if (blocked) for (let i = 0; i < smp.length; i++) if (blocked.has(smpIds[i])) smp[i] = 0
  P['lc>tutu'](lc, u.fill(0.33), 1 / 2150)
  P['smp>tutu'](smp, u, 1 / 860)
  settle(tutu, u, 0.32, cut.TuTu ? 0 : 1)
  if (blocked) for (let i = 0; i < tutu.length; i++) if (blocked.has(ttuIds[i])) tutu[i] = 0
  P['tutu>lc'](tutu, gate.fill(0), 1 / 100)
  advanceFrontal(a, cut, blocked)
  advanceLPLC4(a,cut,blocked)
  const motion = sampleMotion(a.thirstCandidate.objectMotion, a.optics.camera.pixels, cut)
  let peak = 0
  for (let i = 0; i < lc.length; i++) {
    const silent = cut.blind || cut.LC10a || blocked?.has(lcIds[i])
    const response = motion[i] * clip(1.21 + gate[i], 0.25, 1.25)
    lc[i] = silent ? 0 : lc[i] + alphaLC * (response - lc[i])
    peak = max(peak, lc[i])
  }
  // AOTU reads these physical motion responses through the original
  // synapses. There is no second, estimated target velocity signal.
  this.gains[0] = this.gains[1] = 1
  return peak
}
