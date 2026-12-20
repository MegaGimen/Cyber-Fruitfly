// Candidate ORN_DM5 -> DM5_lPN projection. Compare each PN against its
// own response to the bilateral mean. Unknown root sides give no contrast.
import db from './dm5.json' with { type: 'json' }
const maximum = Math.max(...db.w.map((r) => r.reduce((a, b) => a + b, 0)))
const weights = db.w.map((row, i) => {
  const sum = row.reduce((a, b) => a + b, 0)
  const delta = row.reduce((a, b, j) => a + (db.side[j] === null ? 0 : 1 - 2 * db.side[j]) * b, 0)
  const n = db.pnSide.filter((s) => s === db.pnSide[i]).length
  return { sum: sum / maximum, delta: delta / maximum, gain: (1 - 2 * db.pnSide[i]) / n }
})
export const dm5Afferents = db.src.map((id, i) => [id, db.side[i]])
const response = (x) => x ** 3 / (0.5 ** 3 + x ** 3)
export function dm5(s, insulin, cut) {
  const gain = cut.DTKR ? 1 : Math.max(0, Math.min(1, insulin))
  const left = gain * response(s.dm5L),
    right = gain * response(s.dm5R)
  const mean = (left + right) * 0.5,
    contrast = (left - right) * 0.5
  let bias = 0
  for (const w of weights)
    bias += w.gain * (Math.tanh(w.sum * mean + w.delta * contrast) - Math.tanh(w.sum * mean))
  return { left, right, bias }
}
