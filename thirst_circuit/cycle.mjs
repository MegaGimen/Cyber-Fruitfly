// Adult sensorimotor tick for CandidateRoom. The earlier Brain.update
// remains available to archived experiments only. Input origin, bilateral
// signs and the old pulse clocks are retained. No action label is read.
import { preparePosture } from './leg_posture.mjs'
import { flightInputs } from './flight_inputs.mjs'
import { settleTouch } from './recruitment.mjs'
import net from '../ecology/circuits.json' with { type: 'json' }
import extra from '../endocrine/extra.json' with { type: 'json' }
import { clip, mean } from '../motor/connect.mjs'
import { mix } from '../endocrine/brain.mjs'
import { dm5 } from '../motor/dm5.mjs'
const { tanh, exp, abs, max } = Math
const dt = 0.01
const normal = (row) => {
  const total = row.reduce((v, x) => v + abs(x), 0) || 1
  return row.map((v) => v / total)
}
const optic = net.optic.w.map((row) => normal(row).flatMap((w, i) => (w ? [[i, w]] : [])))
const dmChannels = net.smell.w.map((row) => normal(row).reduce((s, w, i) => s + w * net.smell.left[i], 0))
const va = extra.male.pheromone.src
const firing = (v, offset, slope = 12) => 1 / (1 + exp(-slope * (v - offset)))
function chemistry(a, s, h, cut = {}, seconds = dt) {
  const b = this
  // Tonic receptor and endocrine state. Parameters are carried over
  // as physiological estimates, not direct calibrations of firing rate.
  b.snpfr = mix(b.snpfr, cut.sNPF ? 0 : 1 - h.insulin, 0.36, seconds)
  b.akhr = mix(b.akhr, cut.AKHR ? 0 : firing(h.akh - 0.52 * h.insulin, 0.15, 7), 0.13, seconds)
  b.ast = mix(b.ast, cut.Dh31R ? 0 : h.dh31, 0.14, seconds)
  b.crz = mix(b.crz, cut.Dh31R ? 0 : h.dh31, 0.2, seconds)
  const gain = cut.smell ? 0 : 0.33 + 1.32 * b.snpfr
  const l = gain * s.left,
    r = gain * s.right
  b.senseL = mix(b.senseL, dmChannels[0] * l + (1 - dmChannels[0]) * r, 0.022, seconds)
  b.senseR = mix(b.senseR, dmChannels[1] * l + (1 - dmChannels[1]) * r, 0.022, seconds)
  b.pn = 0.5 * (b.senseL + b.senseR)
  b.dm5 = s.dm5L !== undefined && !cut.DM5 && !cut.smell ? dm5(s, h.insulin, cut) : null
  // Use spike counts of the actual VA1v PNs, as in unified/va_input.
  // A second mean pC1 cell and a second pIP10 drive are not needed.
  const state = a.scentRelay
  if (state) {
    const n = a.rival.core
    let total = 0
    for (let i = 0; i < va.length; i++) {
      const count = n && !cut.pheromone && !cut.smell ? n.spikes[va[i]] : 0
      total += count
      state.rates[i] = mix(state.rates[i], count / (seconds * state.reference), 0.055, seconds)
    }
    state.active = total
    b.chem = mean(state.rates)
  }
  // Feedback from the last peripheral taste event. No common gain
  // from a scalar drive enters the taste terminals or mouth muscles.
  const q = a.thirstCandidate.circuit.gustation
  b.gustatory = mix(b.gustatory, cut.taste ? 0 : max(...q.tarsal, ...q.sweet), 0.018, seconds)
  b.tyrR = mix(
    b.tyrR,
    firing(0.85 * b.akhr + 0.35 * b.pn + 0.6 * b.gustatory - 0.81 * h.tyramine - 0.5 * b.ast, 0.12, 9),
    0.064,
    seconds,
  )
  const stretch = s.native && !cut.Piezo ? firing((s.crop * 150) / 374, 0.36, 18) : 0
  b.hunger = mix(
    b.hunger,
    firing(-0.96 * stretch + 0.9 * b.akhr + 0.8 * b.tyrR - 0.48 * b.ast, 0.57, 8),
    0.07,
    seconds,
  )
  return { stretch }
}
function courtingState(b, h, cut) {
  b.pCd = mix(b.pCd, b.male * firing(0.56 * b.pCd + 0.48 + 0.36 * h.tyramine - 1.55 * h.satiety, 0.5, 8), 0.62)
  b.dopamine = mix(b.dopamine, cut.dopamine ? 0 : b.male * b.pCd * firing(0.78 - h.satiety, 0.21, 10), 0.12)
}
function adult(a, s, h, cut = {}) {
  const b = this,
    l = b.legs,
    field = b.environment
  const { stretch } = b.chemistry(s, h, cut)
  b.retina = b.pursuit.update(b, s, cut)
  for (let i = 0; i < 4; i++) {
    const gated = i < 2 ? b.pursuit.gains[i] : 1
    let current = 0
    if (!cut.blind && !cut.track && !(i < 2 ? cut.AOTU019 : cut.AOTU025)) {
      const row = optic[i]
      for (let j = 0; j < row.length; j++) current += row[j][1] * b.lc[row[j][0]]
    }
    b.v[i] = mix(b.v[i], gated * current, 0.012)
  }
  b.pressure = mix(b.pressure, s.pressure, 0.045)
  b.contact = mix(b.contact, s.touch, 0.052)
  b.sound = mix(b.sound, cut.hearing ? 0 : s.sound, 0.105)
  // The female BANC and male abdominal cord are already evaluated once
  // by the enclosing world. Copy their current states without advancing
  // a shadow reproductive controller or using its thresholded commands.
  if (b.banc) {
    const c = b.banc
    b.sag = mean(c.sag)
    b.spr = c.receptor
    b.oviIN = mean(c.oviIN)
    b.ovi = c.bend
    b.vpo = mean(c.vpo)
    b.eggSignal = c.urge
    b.eject = c.contraction
  } else {
    courtingState(b, h, cut)
    const cord = a.reproductive.cord
    b.vCrz = cord.population
    b.ssft = cord.ssft
    b.copGABA = cord.activity
    b.release = cord.release
  }
  const junction = a.thirstCandidate.wingPower.takeoff
  junction.legacy = !!cut.twoJumpPools
  junction.blockMuscle = !!cut.noTDT
  junction.oldTdtPose = !!(cut.oldTdtPose || cut.axLocalLoad)
  if (junction.legacy) b.wings.afferents(s, l, cut)
  else flightInputs.call(b.wings, a, s, l, cut)
  b.gf = mean(b.wings.gf)
  b.jump = mean(b.wings.jump)
  b.alarm = mix(b.alarm, clip(1.95 * b.wings.startle + 0.81 * b.alarm), 0.046)
  // Also advances shared oral, courtship, sensory and steering cells.
  b.oral(s, stretch, cut)
  b.spontaneous = mix(b.spontaneous, s.noise, 0.22)
  b.wander = mix(b.wander, s.diffuse, 0.16)
  b.fatigue = mix(b.fatigue, b.advance, 2.8)
  b.halt = a.thirstCandidate.circuit.gng458
  field.sense(s, cut)
  field.premotor(b, s, cut)
  l.tempo = s.tempo
  b.memory?.sample(s, h, cut, dt)
  b.searchMap?.orient(s, cut, dt)
  b.compass.step(s, b.pn, cut)
  b.searchMap?.guide(s, b, cut, dt)
  b.tonicNoise?.step(s, dt, cut)
  b.wings.recruit(b, s, cut)
  settleTouch(a)
  b.jump = mean(b.wings.jump)
  b.wings.thoracic(cut)
  b.flight = mean(b.wings.drive)
  b.power = mean(b.wings.power.rate)
  l.touchDrive(s, cut)
  preparePosture(a,cut)
  l.update(0, 0, 0, s.pads ?? clip(s.foot + mean(l.extension) * 0.2), cut)
  b.phase = l.phase[0]
  b.activity = l.activity
  b.visual = b.v[6] - b.v[7]
  return b.output(cut)
}
// Only the sensor filters used by the current physiology. Historical
// summed motivation, pause, sugar-turn and common gait decisions are
// not calculated on this preparation.
export function senseContext(env, b, s) {
  const aroma = clip(b.pn * 5)
  env.social += 0.15 * (clip(12 * s.social) - env.social)
  env.moving += 0.09 * (s.motion - env.moving)
  env.landing += 0.22 * (clip(s.near + 0.75 * s.surface) * clip(s.stroke) - env.landing)
  env.delay += 0.018 * (aroma - env.delay)
  env.offset += 0.054 * (clip((env.delay - aroma) * 3) - env.offset)
  env.pace += 0.026 * (s.noise - env.pace)
  env.arousal += 0.058 * (s.diffuse - env.arousal)
  env.fatigue += 0.007 * (b.activity - env.fatigue)
}
const initial = new WeakMap()
export function bindCycle(a) {
  const b = a.brain
  if (!initial.has(b)) initial.set(b, Object.hasOwn(b, 'chemistry') ? b.chemistry : null)
  b.chemistry = chemistry.bind(b, a)
  b.update = adult.bind(b, a)
}
export function unbindCycle(a) {
  const b = a.brain
  const prior = initial.get(b)
  if (prior) b.chemistry = prior
  else delete b.chemistry
  initial.delete(b)
  delete b.update
}
