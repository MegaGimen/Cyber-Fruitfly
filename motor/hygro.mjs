// Population-level hypothesis for the missing central valence pathway.
// No target location, motor commands or food identity enter this calculation.
import dp from './dp1m.json' with { type: 'json' }
import { clip } from './connect.mjs'
export const dpReceptors = dp.groups.receptors.map((i) => [i, dp.cells[i][2] - 1])
export function humidityOpponent(s, cut, rate, ir8a) {
  const lk = cut.Lkr ? 0 : s.thirst
  for (let i = 0; i < 2; i++) ir8a[i] = cut.hygro || cut.IR8a ? 0 : clip((s.humidity[i] - 40) / 58) * (1 - lk)
  // Behavioral polarity constraint from the T-maze study, not a measured synapse.
  return rate[6] - rate[7] - (ir8a[0] - ir8a[1]) - (rate[4] - rate[5])
}
