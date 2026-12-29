import { maskPreviousFlightInputs } from './flight_feedback.mjs'
import {receiveMoonReturns} from './moon_returns.mjs'
import {excludeContact,maskContactIN,maskMoon} from './leg_contact.mjs'
import { gateWing } from './wing_inhibition.mjs'
import {senseWings} from './wing_afferents.mjs'
// The reference motor/flight.mjs is sealed by survival3. The source test
// checks its entire upstream transduction with four antennal inputs
// and two explicit landing convergence sites. Later sections share the existing thoracic membranes.
import { landingVision } from './landing_state.mjs'
import {receiveLanding, landingInterneurons} from './landing_ensemble.mjs'
import { windPool } from './wind_collaterals.mjs'
import {sampleCollaterals, collateralCurrent, blockedIntermediate} from './psi_inputs.mjs'
import {ttmCurrent} from './ttm_inputs.mjs'
import {localLoom} from '../motor/retina.mjs'
import {vector, project as P, clip, types, side, gain, mean, settle, positive} from '../motor/connect.mjs'
import {bodyMask, maskTTM, gfcPool, collectRaise} from './takeoff.mjs'
const {tanh, exp, max} = Math
const relu = (x) => max(0, tanh(x))

export function flightInputs(a, s, legs, cut) {
  const ids = bodyMask(cut)
  maskPreviousFlightInputs(a.thirstCandidate.wingPower,cut,ids)
  const { contact, previous, buf, loom, flow } = this
  this.transient ??= 0
  if (s.native) {
    this.sweepResponse(s, cut)
    this.escapeRaise ??= vector('raise')
    this.raise.set(this.escapeRaise)
  }
  const foot = clip(s.foot)
  const stroke = s.stroke || 0
  this.unload += 0.16 * (1 - foot - this.unload)
  this.ground = foot
  let total = 0
  for (let i = 0; i < 6; i++) {
    const load = s.pads ? s.pads[i] : foot * legs.load[i]
    // Onset on a newly loaded tarsus, followed by sensory adaptation.
    const rise = positive(load - previous[i])
    previous[i] += 0.24 * (load - previous[i])
    contact[i] = cut.bristle ? 0 : clip(2.5 * rise)
    contact[6 + i] = cut.legTouch ? 0 : load
    total += contact[i]
  }
  this.tactile = total / 6
  P['contact>contactIN'](contact, buf.contactIN.fill(0), 1 / 170)
  excludeContact(this,'contactIN',ids,1/170)
  settle(this.contactIN, buf.contactIN, 0.64)
  maskContactIN(this,cut,ids)
  P['contact>moon'](contact, buf.moon.fill(0), 1 / 390)
  excludeContact(this,'moon',ids,1/390)
  P['contactIN>moon'](this.contactIN, buf.moon, 1 / 500)
  receiveMoonReturns(this,a.thirstCandidate.wingPower.descent,cut,ids)
  settle(this.moon, buf.moon, 0.6)
  if (cut.moon) this.moon.fill(0)
  maskMoon(this,cut,ids)
  if (s.native) {
    // The ascending cells integrate contacts from multiple legs. Their
    // influence on thorax damping and the persistence below are inferred.
    const input = mean(this.moon) * (this.tactile + 0.75 * foot)
    const recruitment = clip(5 * input * this.unloaded)
    this.arrest += (recruitment > this.arrest ? 0.53 : 0.025) * (recruitment - this.arrest)
    const free = stroke * exp(-11 * foot)
    this.unloaded += (free > this.unloaded ? 0.22 : 0.09) * (free - this.unloaded)
  }
  for (let i = 0; i < 2; i++) {
    const e = cut.blind ? 0 : ((i ? s.expandR : s.expandL) ?? s.expansion)
    loom[i] = tanh(2.7 * e)
    loom[i + 2] = tanh(4 * e * e + e)
    loom[i + 4] = tanh(2 * e)
    loom[i + 6] = tanh(2.3 * e)
    const rotation = (s.rotation || 0) * (i ? 1 : -1)
    this.haltere[i] = cut.haltere ? 0 : stroke * (0.5 + 0.5 * tanh(0.16 * rotation))
    this.wingCS[i] = cut.wingCS ? 0 : clip(i ? s.wingR || 0 : s.wingL || 0)
  }
  // Downward panoramic retinal flow excites LPT27 and LPT49. Tonic
  // activity also allows disinhibition of lift during upward retinal flow.
  this.vision.update(s.panorama, flow, cut)
  // An expanding edge below the equator favours clearance over
  // extension toward the surface (Straw et al., 2010). Assignment to
  // the landing and vertical gain paths is a testable model choice.
  this.ventral += 0.39 * ((s.ventral || 0) * stroke - this.ventral)
  const underneath = cut.blind || cut.ventral ? 1 : exp(-2.4 * this.ventral)
  localLoom(s.loomAngle ?? 0, loom, this.expanding)
  // A measured-column preparation can replace specific populations
  // before the existing contact matrices. Never sum two copies.
  this.retinalInput?.(this.expanding, cut)
  if (cut.LC4)
    for (let j = 0; j < this.expanding.length; j++) if (types.loom[j] === 'LC4') this.expanding[j] = 0
  // Alternative descending branches are selected by anatomical reach,
  // not experimentally identified as mediators of altitude control.
  for (let i = 0; i < 4; i++) this.motionChange[i] = positive(flow[i] - 0.32)
  P['flow>glide'](this.motionChange, buf.glide.fill(0), 1 / 105)
  P['flow>flowIN'](this.motionChange, buf.flowIN.fill(0), 1 / 194)
  settle(this.glide, buf.glide, 0.56, cut.parallel ? 0 : 1)
  const air=a.thirstCandidate.wingPower.antenna
  windPool(air,'flowIN',buf.flowIN)
  settle(this.flowIN, buf.flowIN, 0.35, cut.parallel ? 0 : 1, gain.flowIN)
  P['loom>gf'](this.expanding, buf.gf.fill(0), 1 / 5200)
  this.retinalRelay?.(this.expanding, buf.gf, cut)
  P['loom>gfDrive'](this.expanding, buf.gfDrive.fill(0), 1 / 130)
  settle(this.gfDrive, buf.gfDrive, 0.61, cut.escape ? 0 : 1)
  P['gfDrive>gf'](this.gfDrive, buf.gf, 1 / 5400)
  windPool(air,'gf',buf.gf)
  // AN08B098 increases excitability of GF axons. The gain below is
  // an inference; v1 chemical counts do not measure axonal conductance.
  P['gfDrive>axo'](this.gfDrive, buf.axo.fill(0), 1 / 145)
  P['long>axo'](this.long, buf.axo, 1 / 85)
  P['gf>axo'](this.gf, buf.axo, 1 / 55)
  settle(this.axo, buf.axo, 0.55, cut.axo ? 0 : 1)
  if (s.native) {
    // In the air the swerve and landing branches can still respond to
    // expansion. Recent startle activity and unloading reduce re-triggering.
    this.transient += 0.021 * (max(this.startle, stroke) - this.transient)
  }
  // Decouple the takeoff response when beating wings and unloaded feet
  // jointly indicate flight. Surface expansion still reaches the swerve
  // and landing populations. This gain is an explicit hypothesis.
  const flyingInput = cut.flightState ? 0 : this.unloaded
  const escapeGain = s.native ? exp(-4.2 * this.transient - 1.7 * stroke - 2.4 * flyingInput) : 1
  const facilitation = P['axo>gf'](this.axo, this.gf.fill(0), 1 / 330)
  P['loom>long'](this.expanding, buf.long.fill(0), 1 / 3700)
  P['loom>swerve'](this.expanding, buf.swerve.fill(0), 1 / 4400)
  for (let i = 0; i < 2; i++) {
    // Short and long paths are parallel. Strong rapid expansion favours GF.
    const z = buf.gf[i] * (1 + facilitation[i]) * escapeGain
    this.gf[i] = cut.escape || cut.gf ? 0 : relu((z - 0.27) * 3.8)
    this.swerve[i] = cut.escape || cut.DNp03 ? 0 : relu(buf.swerve[i] * 2.3) * stroke
  }
  windPool(air,'long',buf.long)
  settle(this.long, buf.long, 0.43, cut.escape || cut.long ? 0 : 2.5 * escapeGain, gain.long)
  if (cut.DNp02 || cut.DNp11) {
    for (let i = 0; i < this.long.length; i++) if (cut[types.long[i]]) this.long[i] = 0
  }
  if (!landingVision(a,this,s,cut)) {
    P['loom>land'](this.expanding, buf.land.fill(0), (stroke * underneath) / 850)
    if (s.lower && !cut.blind && !cut.padImage) {
      // A second local loom is seen in the substrate. Graded in-flight
      // gain is inferred from tarsal unloading and the wing afferents.
      const q = s.lower * this.unloaded ** 2
      const lower = (this.lowerLoom ??= vector('loom'))
      lower.fill(tanh(2.7 * q))
      P['loom>land'](lower, buf.land, stroke / 850)
    }
  }
  P['moon>land'](this.moon, buf.land, 1 / 215)
  P['swerve>suppress'](this.swerve, buf.suppress.fill(0), 1 / 85)
  settle(this.suppress, buf.suppress, 0.61)
  P['suppress>land'](this.suppress, buf.land, 1 / 18)
  P['swerve>land'](this.swerve, buf.land, 1 / 18)
  windPool(air,'land',buf.land)
  receiveLanding(a,this,cut)
  settle(this.land, buf.land, 0.48, cut.landing ? 0 : 1, gain.land)
  landingInterneurons(a,this,cut)
  this.reach = mean(this.land)
  P['flow>vertical'](flow, buf.vertical.fill(0), 1 / 238)
  P['loom>vertical'](this.expanding, buf.vertical, stroke / 900)
  P['land>vertical'](this.land, buf.vertical, 1 / 240)
  if (s.windSense) for (let i = 0; i < 2; i++) buf.vertical[i] += s.windSense.vertical[i]
  const ascentCue = s.lower && !cut.padImage ? exp(-1.25 * s.lower) : 1
  // A contracting overhead gap produces downward peripheral flow,
  // expanding lower-field texture has the opposite effect.
  if ((s.upper || s.canopy) && !cut.blind && !cut.ceilingFlow)
    for (let i = 0; i < 2; i++) buf.vertical[i] += (s.upper ?? 0) * 1.2 + (s.canopy ?? 0) * 1.3
  settle(this.vertical, buf.vertical, 0.65, cut.DNa10 ? 0 : underneath * ascentCue, gain.vertical)
  // Mixed electrical / chemical contacts are known on these two paths.
  P['gf>psi'](this.gf, buf.psi.fill(0), 1 / 16)
  P['gf>gfc'](this.gf, buf.gfc.fill(0), 1 / 27)
  P['long>gfc'](this.long, buf.gfc, 1 / 90)
  senseWings(a.thirstCandidate.wingPower.wingTerminals,this,cut,ids)
  gateWing(a,this,legs,cut,ids)
  gfcPool(a, this, legs, cut, ids)
  const aff = sampleCollaterals(a, this, legs, cut, ids)
  for (let i = 0; i < 2; i++) {
    const chemical = collateralCurrent(aff, i, buf.psi[i])
    this.psi[i] = blockedIntermediate(i,cut,ids) ? 0 : relu(chemical + (cut.fastGap ? 0 : 1.6 * this.gf[1 - side.psi[i]]))
  }
  P['gf>raise'](this.gf, buf.raise.fill(0), 1 / 65)
  P['long>raise'](this.long, buf.raise, 1 / 320)
  collectRaise(a, this, buf, cut, gain.raise, ids)
  P['gf>jump'](this.gf, buf.jump.fill(0), 1 / 105)
  P['long>jump'](this.long, buf.jump, 1 / 48)
  if (!cut.gfcTTM) P['gfc>jump'](this.gfc, buf.jump, 1 / 86)
  if (this.terminal?.shared) for (let i = 0; i < 2; i++) buf.jump[i] += this.terminal.current[i]
  ttmCurrent(a,buf.jump,cut)
  for (let i = 0; i < 2; i++) {
    const depolarization = buf.jump[i] + (cut.fastGap ? 0 : 1.8 * this.gf[i])
    this.jump[i] = cut.TTMn || cut.flight || maskTTM(i, ids) ? 0 : relu(13 * (depolarization - 0.34))
  }
  if (s.native) this.escapeRaise.set(this.raise)
  this.startle = max(mean(this.gf), 0.87 * mean(this.raise), 0.8 * mean(this.jump))
}
