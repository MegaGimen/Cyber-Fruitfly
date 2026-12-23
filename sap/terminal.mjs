// Relative calcium at the labellar sweet-GRN terminals. No behavioral
// frequencies, targets, thresholds, actions or scene identifiers appear here.
import calcium from './calcium.json' with { type: 'json' }
const unit = calcium['4A-F-fed'].control.at(-1)
export function terminal(panel, dose, mutant = false) {
  const q = calcium[panel]
  if (!Number.isFinite(dose) || dose < 0 || dose > q.levels.at(-1)) throw Error('蔗糖浓度超出取数范围')
  const values = mutant ? q.treated : q.control
  const i = q.levels.findIndex((v) => v >= dose)
  if (!i) return ((dose / q.levels[0]) * values[0]) / unit
  const part = Math.log(dose / q.levels[i - 1]) / Math.log(q.levels[i] / q.levels[i - 1])
  return (values[i - 1] + part * (values[i] - values[i - 1])) / unit
}
export const panels = Object.keys(calcium)
export const doses = calcium[panels[0]].levels
export function scaleGraph(g, ids, gain) {
  const sign = Float64Array.from(g.sign)
  for (const i of ids) {
    if (!g.sensory[i] || g.motor[i]) throw Error('不应调制该细胞')
    sign[i] *= gain
  }
  return { ...g, sign }
}
