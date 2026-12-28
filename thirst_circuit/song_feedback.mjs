// Ascending corollary discharge. One time series per physical AN axon,
// shared with the courtship and terminal networks. The full incoming load
// includes axons not yet modelled. They contribute no invented current.
import db from './song_feedback.json' with { type: 'json' }
import motor from '../reproduction/male.json' with { type: 'json' }
import { readCourtPool } from './court_projection.mjs'
const { tanh, max, expm1 } = Math
const target = db.target.map((id, i) => {
  if (motor.groups.an[i] !== id) throw Error('Song AN compartment mismatch')
  return db.cells[id]
})
function reader(k) {
  const [state, field] = k.split('.')
  switch (state) {
    case 'middle':
      return (a) => a.thirstCandidate.court.convergence.membrane
    case 'landing':
      return (a) => a.thirstCandidate.wingPower.feedback.cells
    case 'wing':
      return (a) => a.thirstCandidate.wingPower[field]
    case 'care':
      return (a) => a.thirstCandidate.circuit.maintenance[field]
    case 'song':
      return (a) => a.thirstCandidate.court.wing[field]
    case 'terminal':
      return (a) => a.reproductive.engagement.terminal[field]
    case 'flight':
      return (a) => a.brain.wings[field]
    default:
      return (a) => readCourtPool(a, k)
  }
}
const inputs = Object.entries(db.edges).map(([key, rows]) => ({
  key,
  read: reader(key),
  size: max(...rows.map((e) => e[0])) + 1,
  projections: rows.map(([slot, dest, contacts, id]) => {
    const [body, type, sign] = db.cells[id]
    return { slot, dest, body, type, weight: contacts * sign }
  }),
}))
export function feedbackCurrent(a, buffer, cut, ids, partition) {
  buffer.fill(0)
  // Read all ten previous AN values before writing any recurrent update.
  for (const group of inputs) {
    const key = group.key
    const source = group.read(a)
    if (!source || source.length < group.size) throw Error('Missing AN inputs ' + key)
    const block = cut.anInput === key
    const part = partition && (partition[key] = new Float64Array(target.length))
    if (block) continue
    for (const p of group.projections) {
      if (ids?.has(p.body) || cut[p.type]) continue
      const value = source[p.slot] * p.weight
      buffer[p.dest] += value
      if (part) part[p.dest] += value
    }
  }
  return buffer
}
export function updateFeedback(a, cut, ids, dt) {
  const e = a.reproductive.engagement
  const current = feedbackCurrent(a, e.terminal.ascending, cut, ids)
  const alpha = -expm1(-dt / 0.32)
  for (let i = 0; i < target.length; i++) {
    const [body, type] = target[i]
    const next = max(0, tanh(current[i] / db.full[i]))
    e.an[i] = cut.songAN || cut[type] || ids?.has(body) ? 0 : e.an[i] + alpha * (next - e.an[i])
  }
}
