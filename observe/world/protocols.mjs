// Durations are simulation seconds. No artificial shadow is added to a
// free-flight trial. Only the explicit repeated-stimulus control has a train.
export const durations = [7, 9, 10, 7, 12, 8, 10, 10, 11, 5, 6, 10, 8, 9, 10, 11, 4, 11, 12, 4]
export const pilotSeeds = [8011, 23917, 40567, 67204, 108327, 318721]
export const protocols = []
function add(trial, scene, t, options = {}) {
  protocols.push({ trial, scene, steps: Math.round(t * 100), seed: 495, ...options })
}
for (const [i, t] of durations.entries()) add('scene-' + i, i, t)
for (const seed of pilotSeeds) add('free-' + seed, 4, 12, { seed })
for (const seed of pilotSeeds.slice(0, 3)) add('breeze-' + seed, 18, 12, { seed })
for (const [cut, scene, t] of [
  ['initiation', 4, 12],
  ['OA', 4, 12],
  ['AN19B001', 4, 12],
  ['AN18B001', 4, 8],
  ['inhibitoryTTM', 4, 8],
  ['initiation', 15, 9],
  ['cordOut', 4, 12],
  ['afferentOnly', 4, 8],
  ['noAir', 4, 8],
  ['haltere', 15, 3],
  ['ifm', 15, 3],
  ['moon', 15, 3],
  ['recurrent', 15, 3],
  ['smell', 1, 9],
  ['MN9', 1, 9],
  ['groom', 19, 4],
  ['song', 3, 7],
  ['thermo', 16, 4],
  ['heatBridge', 16, 4],
  ['hygro', 16, 4],
])
  add(cut + '-' + scene, scene, t, { cut })
add('repeat-shadow', 15, 10, { repeat: true, cut: 'initiation' })
add('body-only', 4, 12, { bodyOnly: true })
add('different-gradient', 16, 4, { env: { gradient: -14 } })
add('uniform', 16, 4, { env: { gradient: 0 } })
for (const temperature of [14, 18, 21, 23.8, 25, 29.1, 32, 36])
  add('t-' + temperature, 15, 2.6, { env: { temperature } })
for (const pressure of [70, 85, 110]) add('p-' + pressure, 15, 2.6, { env: { pressure } })
for (const windX of [-300, -150, -100, 100, 150, 300]) add('wind-' + windX, 15, 2.6, { env: { windX } })
for (const temperature of [23.8, 29.1, 32, 36])
  add('kinetics-' + temperature, 15, 2.6, { env: { temperature }, cut: 'thermalKinetics' })
add('hot-without-gain', 15, 2.6, { env: { temperature: 36 }, cut: 'shortening' })
add('hot-dense-tailwind', 15, 3, { env: { temperature: 34, pressure: 110, humidity: 70, windX: 160 } })
add('humid-headwind', 15, 3, { env: { temperature: 25, pressure: 101, humidity: 90, windX: -150 } })
add('dry-tailwind', 15, 3, { env: { temperature: 25, pressure: 101, humidity: 20, windX: 150 } })
add('sidewind-seed', 15, 3, { env: { temperature: 26, windX: -150 }, seed: 36 })
add('body-walls', 6, 8, { bodyOnly: true })
add('body-social', 3, 7, { bodyOnly: true })
add('denser-steps', 15, 3, { groundSteps: 12, wingSteps: 24 })
add('coarser-steps', 15, 3, { groundSteps: 4, wingSteps: 16 })
add('fed', 4, 12, { initialEnergy: 0.92 })
add('hungry', 4, 12, { initialEnergy: 0.26 })
add('fruit-fed', 1, 9, { initialEnergy: 0.92 })

// After the exploratory runs, add an independent set. Keep the pilot cases
// and the original unattenuated control, including the aerial false alarm.
export const heldOut = [41837, 79939, 128809, 343271, 552449, 842923]
for (const seed of heldOut) add('free-' + seed, 4, 12, { seed })
add('unloaded-control', 4, 12, { seed: 318721, cut: 'flightState' })
add('OA-15', 15, 5, { cut: 'OA' })
add('alternative-launch', 11, 8, { cut: 'OA' })

// Same sensory and physical scene, switch only the visual gain branch.
add('ventral-6', 6, 10, { cut: 'ventral' })
add('ventral-8', 8, 11, { cut: 'ventral' })
// Different seeds, scored on the first two seconds, not on consumption.
for (const seed of [713, 8807, 17053, 55013]) {
  for (const scene of [6, 8]) add('clear-' + scene + '-' + seed, scene, 2, { seed })
}

// Follow the same unscripted animal past the two display ring buffers.
add('long-blank', 4, 75, { seed: 20261217, history: true })

// Matched voluntary and elicited flight controls. A short opportunity is
// not equivalent to the multi-minute light/vinegar assay of Dillon & Frazier.
for (const temperature of [14, 18, 21, 23.8, 25])
  add('fixed-temperature-' + temperature, 15, 2.6, { env: { temperature }, cut: 'sweep' })
for (const pressure of [70, 85])
  add('fixed-pressure-' + pressure, 15, 2.6, { env: { pressure }, cut: 'sweep' })
for (const seed of [8191, 12289, 32771, 131101]) {
  add('cool-shadow-' + seed, 15, 2.6, { seed, env: { temperature: 18 } })
  add('mild-shadow-' + seed, 15, 2.6, { seed, env: { temperature: 23.8 } })
  add('thin-shadow-' + seed, 15, 2.6, { seed, env: { pressure: 85 } })
  add('cool-free-' + seed, 4, 8, { seed, env: { temperature: 18 } })
  add('cool-drive-' + seed, 4, 8, { seed, env: { temperature: 18 }, cut: 'coldDrive' })
  add('room-free-' + seed, 4, 8, { seed })
}
add('thin-cold', 15, 2.6, { env: { temperature: 18, pressure: 65 } })
add('thin-cold-noAir', 15, 2.6, { env: { temperature: 18, pressure: 65 }, cut: 'noAir' })
// Can an animal that has already landed and eaten take off from the patch?
// Only the available volume changes, without removing food on a timer.
add('small-drop', 1, 24, { portion: 0.1 })
add('large-drop', 1, 24, { portion: 3.4 })
for (const scene of [1, 8]) add('oldOral-' + scene, scene, durations[scene], { cut: 'oldOral' })
for (const cut of ['labellarTouch', 'aPhM', 'MN11']) add(cut + '-1', 1, 9, { cut })
// New food encounters, evaluated on both contact and entry after changing
// the labellar feedback. Misses are retained alongside successful meals.
for (const seed of [3623, 15787, 63649]) {
  for (const scene of [1, 8]) add('meal-' + scene + '-' + seed, scene, durations[scene], { seed })
}
add('one-sip', 1, 24, { portion: 0.01 })
// At the centre both gradients have the same temperature. No bearing is
// supplied to the fly. Measure the whole exposure, not just the last frame.
for (const gradient of [-14, 14]) {
  for (const cut of ['slowThermal', 'TLHON']) add(cut + '-' + gradient, 16, 4, { cut, env: { gradient } })
  for (const seed of [2063, 16979, 44741, 90283])
    add('thermal-' + gradient + '-' + seed, 16, 4, { seed, env: { gradient } })
}

// Matched withdrawal experiments. Only the research scripts read these moves.
export const foodTreatments = [
  { name: 'withdraw', portion: 0.1, steps: 2400, move: [800] },
  { name: 'return', portion: 0.1, steps: 2400, move: [800, 1000] },
  { name: 'continuous', portion: 0.1, steps: 7500, move: [] },
  { name: 'tiny', portion: 0.01, steps: 7500, move: [] },
].map((x) => ({ ...x, scene: 1, tdt: true, seed: 495 }))
