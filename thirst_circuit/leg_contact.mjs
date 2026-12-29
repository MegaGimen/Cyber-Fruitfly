// The contact projector uses twelve bins for speed. A body ID is a
// specimen identifier, not a bin number. A blocked receptor loses only
// its own contact counts. The ordinary no-cut path remains bit exact.
import motor from '../motor/projections.json' with { type: 'json' }
import { pools } from '../motor/connect.mjs'
const { groups, cells, edges } = motor
const units = (k) => groups[k].map((i) => cells[i])
const sensory = units('contact')
const local = units('contactIN')
const ascent = units('moon')
if (
  ascent.length !== 5 ||
  ascent.some((x) => x[1] !== 'AN06B002' || x[3] !== -1) ||
  local.length !== 6 ||
  local.some((x) => x[1] !== 'IN21A018')
)
  throw Error('Unknown input to the landing DNs')
export const ascenderIds = ascent.map((x) => x[0])
export const contactInterneurons = local.map((x) => x[0])
const known = new Set(sensory.map((x) => x[0]))
const projected = {}
for (const group of ['moon', 'contactIN']) {
  const rows = groups[group].map(() => [])
  const link = edges['contact>' + group]
  for (let k = 0; k < link.length; k += 3) {
    const j = link[k + 1],
      r = sensory[j]
    rows[link[k]].push([pools.contact[j], r[0], r[3] * link[k + 2]])
  }
  projected[group] = rows
}
export function excludeContact(f, group, ids, scale) {
  if (!ids?.size) return
  let found = false
  for (const id of ids)
    if (known.has(id)) {
      found = true
      break
    }
  if (!found) return
  const rows = projected[group],
    dst = f.buf[group]
  for (let k = 0; k < rows.length; k++) {
    // Aggregate in the same insertion order as motor/connect. Preserve
    // the zeros of any completely disconnected bins and all denominators.
    const weights = new Map()
    for (const [j, id, w] of rows[k]) weights.set(j, (weights.get(j) ?? 0) + (ids.has(id) ? 0 : w))
    let sum = 0
    for (const [j, w] of weights) sum += f.contact[j] * w
    dst[k] = sum * scale
  }
}
export function maskContactIN(f, cut, ids) {
  if (cut.IN21A018) f.contactIN.fill(0)
  else if (ids) for (let j = 0; j < local.length; j++) if (ids.has(local[j][0])) f.contactIN[j] = 0
}
export function maskMoon(f, cut, ids) {
  if (cut.AN06B002) f.moon.fill(0)
  else if (ids) for (let j = 0; j < ascent.length; j++) if (ids.has(ascent[j][0])) f.moon[j] = 0
}
