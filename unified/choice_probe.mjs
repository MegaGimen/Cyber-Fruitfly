// Same two animals and resource geometry in every trial. Target the male
// circuits only. Sensorimotor feedback after the perturbation is unedited.
import './native_node.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const folder = new URL('../results/unified/contact/', import.meta.url).pathname
const minute = process.argv.includes('--minute')
const until = minute ? 60000 : 12000
const target = folder + (minute ? 'choice_minute.json' : 'choice.json')
const reference = minute ? JSON.parse(readFileSync(folder + 'choice.json')) : null
const records = JSON.parse(readFileSync(folder + 'resources.json')).filter((q) => q.id === 'thirst')
const arms = ['intact', 'P1', 'track', 'joint', 'VA1v_adPN', 'Or47b', 'restore']
const plan = records.flatMap((r) => arms.map((arm) => [r, arm]))
const check = process.argv.includes('--check')
const temp = process.env.CYBER_CHOICE_PROGRESS ?? target + '.partial'
const out = check
  ? JSON.parse(readFileSync(target))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(temp))
    : []
const round = (x) => +x.toFixed(8)
function run(r, arm, end = until) {
  const cfg = setup('thirst'),
    w = new Community({ ...cfg, seed: r.seed })
  const [m, f] = w.flies,
    b = m.brain
  if (['P1', 'track', 'joint'].includes(arm)) {
    const original = b.update.bind(b),
      cut = { ...w.cut, P1: arm !== 'track', track: arm !== 'P1' }
    b.update = (s, h, c) => {
      assert.ok(c === w.cut)
      return original(s, h, cut)
    }
  }
  // These flags only drive the male-specific social CNS.
  if (arm === 'VA1v_adPN' || arm === 'Or47b') w.cut[arm] = true
  if (arm === 'restore') {
    w.cut.VA1v_adPN = true
    delete w.cut.VA1v_adPN
  }
  const ref = arm === 'intact' || arm === 'restore'
  const water = cfg.food.find((q) => q.water)
  let depth = 1e9
  const t = { foot: 0, lip: 0, pump: 0, engaged: 0, song: 0 },
    first = {}
  const samples = []
  const sample = () =>
    samples.push({
      ms: w.ms,
      observed: {
        x: round(m.x),
        y: round(m.y),
        z: round(m.z),
        fx: round(f.x),
        fy: round(f.y),
        fz: round(f.z),
      },
      water: round(m.stats.waterNL),
      food: round(m.stats.foodNL),
      body: round(m.thermal.water),
      depth: round(depth),
      sp: m.rival.sum.pC1cluster ?? 0,
      pn: m.rival.sum.VA1v_adPN ?? 0,
      orn: m.rival.sum.ORN_VA1v ?? 0,
      p1: round(b.P1),
      chem: round(b.chem),
      retina: round(b.retina),
      goal: round(b.goal),
      thirst: round(m.stimulus.thirst),
      waterValue: round(m.stimulus.waterValue),
      t: { ...t },
    })
  while (w.ms < end) {
    w.step()
    assert.ok(w.maxError < 1e-5)
    const s = m.stimulus,
      lip = Math.max(...s.waterLips) > 0
    depth = Math.min(depth, Math.hypot(m.x - water.x, m.y - water.y, m.z) - water.r)
    for (const [name, v] of [
      ['foot', s.waterFoot > 0],
      ['lip', lip],
      ['pump', lip && b.mouth.pump > 0.2],
      ['song', m.muscle.song > 0.2],
      ['engaged', w.links[0].seal.engaged],
    ]) {
      if (v) {
        t[name]++
        first[name] ??= w.ms
      }
    }
    if (m.stats.waterNL > 0) first.drink ??= w.ms
    if (w.ms % 500 === 0 || (w.ms < 1000 && w.ms % 50 === 0)) sample()
    if (ref && (w.ms === 4500 || w.ms % 12000 === 0)) {
      const old = r.history.find((q) => q.ms === w.ms)
      for (const k of ['x', 'y', 'z'])
        for (const [i, a] of w.flies.entries()) assert.equal(round(a[k]), old.flies[i][k])
      assert.equal(round(m.stats.waterNL), old.flies[0].drink)
      for (const k of Object.keys(t)) assert.equal(t[k], old.tally[k])
      assert.equal(round(b.P1), old.p1)
    }
  }
  return { seed: r.seed, arm, samples, first }
}
function save(file) {
  writeFileSync(file + '.tmp', JSON.stringify(out) + '\n')
  renameSync(file + '.tmp', file)
}
for (const [j, [r, arm]] of plan.entries()) {
  if (j >= out.length) {
    assert.ok(!check)
    out.push(run(r, arm))
    save(temp)
  }
  const q = out[j],
    z = q.samples.at(-1)
  assert.equal(q.arm, arm)
  assert.equal(q.seed, r.seed)
  assert.equal(z.ms, until)
  if (minute) assert.deepEqual(q.samples.slice(0, reference[j].samples.length), reference[j].samples)
  if (arm === 'restore') assert.deepEqual({ ...q, arm: 'intact' }, out[j - arms.length + 1])
  if (arm === 'P1' || arm === 'joint') assert.ok(q.samples.every((x) => x.p1 === 0))
  if (arm === 'VA1v_adPN') assert.equal(z.pn, 0)
  if (check && j < 7) {
    const short = run(r, arm, 1500)
    assert.deepEqual(short.samples, q.samples.slice(0, short.samples.length))
  }
  console.log(
    j,
    q.seed,
    arm,
    z.depth.toFixed(2),
    z.t.foot,
    z.t.lip,
    z.water.toFixed(2),
    z.t.song,
    z.t.engaged,
    z.sp,
    z.pn,
  )
}
assert.equal(out.length, 28)
if (!check) save(target)
