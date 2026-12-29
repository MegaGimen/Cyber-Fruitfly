// Wang et al. Neuron 2020 Figs. 1, 2, 4. The volume reference for
// manual inflation is different from the meal-size experiment.
// Population membership of these particular MaleCNS cells is unknown.
import cells from './crop_receivers.json' with { type: 'json' }
import { mealNL } from '../endocrine/hydration.mjs'
export const inflation = { onsetNL: 200, observedNL: 250, positive: [6, 7], negative: 14 }
export const meal = { wildNL: 133, wildSpreadNL: 33, mutantNL: 374, mutantSpreadNL: 35 }
const { max, min, exp } = Math
export function cropState(g) {
  const ids = g.endocrineLocal.ipc
  if (
    ids.length !== cells.cells.length ||
    cells.cells.some(
      ([j, idx, body, nt], k) =>
        ids[k] !== j || g.nodes[j].idx !== idx || g.nodes[j].bodyId !== body || nt !== 0,
    )
  )
    throw Error('Unregistered insulin-producing cells')
  return { volumeNL: 0, distention: 0, opening: 0, increment: new Float64Array(ids.length), samples: 0 }
}
// The two observed volumes constrain the endpoints only. The smooth,
// monotone interpolation and unit maximum are transducer hypotheses.
// No fitting to the behaviour of any simulated animal.
export function distention(volumeNL) {
  const x = max(0, min(1, (volumeNL - inflation.onsetNL) / (inflation.observedNL - inflation.onsetNL)))
  return x * x * (3 - 2 * x)
}
export function senseCrop(q, a, cut = {}) {
  q.samples++
  q.increment.fill(0)
  q.volumeNL = (a?.digest?.crop ?? 0) * mealNL
  q.distention = distention(q.volumeNL)
  const [low, high] = inflation.positive
  const count = cut.sixPiezoIPC ? low : cut.sevenPiezoIPC ? high : 0.5 * (low + high)
  q.opening =
    cut.Piezo || cut.ipcStretch || cut.oldCropGate ? 0 : q.distention * (count / (count + inflation.negative))
}
export function ipcInflation(q, j, base) {
  // Average the maximally responsive subpopulation and the unchanged
  // subpopulation. This is a normalized membrane drive, not deltaF/F.
  const add = (1 - base) * q.opening
  q.increment[j] = add
  return base + add
}
// Historical intervention only. Distension does not directly silence
// the labellar taste cells or set a hunger score in the default circuit.
export function oldStretch(s, cut) {
  if (!cut.oldCropGate || !s.native || cut.Piezo) return 0
  return 1 / (1 + exp(-(((s.crop ?? 0) * mealNL) / 374 - 0.36) * 18))
}
// Conservative hydraulic limit for comparison with earlier runs. It is
// NOT measured organ capacity. Isolate its influence in sensitivity arms.
export function hydraulicLimit(cut = {}) {
  return meal.mutantNL + (cut.highStorage ? 1 : cut.lowStorage ? -1 : 0) * meal.mutantSpreadNL
}
