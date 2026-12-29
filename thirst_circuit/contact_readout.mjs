// No new neural state. Mechanical and chemical measurements are copied
// only when the observation frame is captured, never reevaluated on seek.
import motor from '../motor/oral.json' with { type: 'json' }
import { mealNL } from '../endocrine/hydration.mjs'
const sides = motor.groups.bristle.map((i) => motor.cells[i][2] - 1)
const { max } = Math
function mean(c, key, side) {
  let sum = 0,
    n = 0
  for (const i of c.g.byType.get(key)) {
    if (side && c.g.nodes[i].side !== side) continue
    sum += c.v[i]
    n++
  }
  return n ? sum / n : 0
}
export function contactReadout(a, ms) {
  const c = a.thirstCandidate.circuit
  const present = a.alive && c.shafts?.at === ms && ms > 0
  const instant = a.jaw?.last
  const stamp = present && instant?.at === ms - 10 ? instant : null
  const active = [0, 0]
  if (present) for (let i = 0; i < sides.length; i++) if (c.shafts.hz[i] > 0) active[sides[i]]++
  const j = stamp?.index ?? -1
  const draw = j >= 0 && stamp?.valve ? max(0, a.stats.intakeBySource[j] - stamp.before) : 0
  // intake is a volume rate. The pressure calculation integrates 20
  // substeps for every 10 ms step. The chamber may keep a residual.
  const transfer = present ? max(0, (a.intake ?? 0) * 0.01 * mealNL) : 0
  return [
    ...active,
    Number((stamp?.hit[0] ?? -1) >= 0),
    Number((stamp?.hit[1] ?? -1) >= 0),
    draw,
    transfer,
    a.digest.volume * mealNL,
    present ? max(...a.oral.pharynx) : 0,
    mean(c, 'GNG054'),
    mean(c, 'GNG252'),
    mean(c, 'GNG094'),
    mean(c, 'GNG108'),
    c.mn9,
    c.mn4,
    mean(c, 'MN6'),
    mean(c, 'MN7', 'L'),
    mean(c, 'MN7', 'R'),
    a.brain.mouth.open,
  ]
}
