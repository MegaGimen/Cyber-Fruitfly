import { create } from './scenes.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const rows = []
for (const seed of [495, 42, 137, 71, 19, 606, 303, 911, 10, 202]) {
  for (const condition of ['touch', 'MDN', 'TLA', 'passive', 'intact']) {
    const w = create(condition === 'intact' ? 6 : condition === 'passive' ? 9 : 10, seed)
    w.cut = { [condition]: true }
    const a = w.flies[0],
      m = a.body
    let first = null,
      approach = null,
      retreat = 0,
      backward = 0,
      peak = 0,
      atMeal = null
    for (let i = 0; i < 2000; i++) {
      w.step()
      const drive = a.brain.legs.rev.reduce((s, v) => s + v, 0) / 6
      const speed = m.vx * Math.cos(a.yaw) + m.vy * Math.sin(a.yaw)
      peak = Math.max(peak, drive)
      backward += Math.max(0, -speed) * 0.01
      if (w.stats[0].collisions > 0 && approach === null) approach = i
      if (approach !== null && i - approach < 50) retreat = Math.max(retreat, -3 - a.x)
      if (!first && a.foodIntake > 0.01) {
        first = (i + 1) * 0.01
        atMeal = { ...w.stats[0] }
      }
    }
    rows.push({ seed, condition, peak, retreat, backward, first, atMeal, ...w.stats[0] })
  }
}
const summary = {}
for (const name of ['touch', 'MDN', 'TLA', 'passive', 'intact']) {
  const sel = rows.filter((v) => v.condition === name)
  summary[name] = {
    retreat: sel.reduce((s, v) => s + v.retreat, 0) / sel.length,
    peak: Math.max(...sel.map((x) => x.peak)),
    ate: sel.filter((x) => x.first).length,
  }
}
console.log(summary)
if (process.argv.includes('--save'))
  fs.writeFileSync('results/motor/touch.json', JSON.stringify({ rows, summary }, null, 2) + '\n')
assert(summary.touch.retreat > summary.MDN.retreat)
assert(summary.touch.peak > 0.35)
assert(summary.MDN.peak === 0 && summary.TLA.peak === 0)
assert(summary.intact.ate === 10)
