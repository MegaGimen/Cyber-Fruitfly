import { measure } from '../night/validation.mjs'
import { opponent } from '../night/model/opponent.mjs'
import { Ocellar, addCurrent } from './lamp.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const q = (x) => Number(x.toFixed(7)) || 0
export const options = {
  unmodified: { prior: true },
  input: {},
  gentle: { options: { divisor: 560 } },
  direct: { cut: { ocellarIN: true } },
  relay: { cut: { ocellarDirect: true } },
  dn: { cut: { OCG01: true } },
  columns: { cut: { DNp28: true } },
  limited: { options: { rectify: true } },
  negative: { options: { polarity: -1 } },
  weakNegative: { options: { divisor: 560, polarity: -1 } },
  disconnected: { cut: { ocellarMotor: true } },
}
export function attach(w, p = {}) {
  for (const a of w.flies) {
    const t = a.thorax,
      f = a.brain.wings
    const u = (a.ocelli = new Ocellar(p))
    const feedback = t.feedback.bind(t),
      activate = f.thoracic.bind(f)
    t.feedback = (b, s, cut) => {
      feedback(b, s, cut)
      u.sample(w.light ?? 1, w.ms, cut)
    }
    f.thoracic = (cut) => {
      activate(cut)
      addCurrent(u, f, cut)
    }
  }
  return w
}
export function solve(d, attachLight = attach) {
  const res = []
  let a
  const record = (w, p) => {
    opponent(w, p)
    if (!d.prior) attachLight(w, d.options)
    a = w.flies[0]
    const t = a.thorax
    const next = t.observe.bind(t)
    t.observe = (world, b, dt) => {
      next(world, b, dt)
      if (w.ms < 3800 || w.ms > 4500) return
      const n = a.brain.wings
      const avg = (k) => (n.steerMN[2 * k] + n.steerMN[2 * k + 1]) / 2
      const z = [
        w.ms,
        a.ocelli?.transient ?? a.compound?.transient ?? 0,
        avg(0),
        avg(1),
        avg(2),
        avg(3),
        avg(4),
        avg(5),
        avg(6),
        n.reach,
        a.body.pitch,
      ]
      assert.ok(z.every(Number.isFinite))
      res.push(z.map(q))
    }
  }
  // The scenario metadata 'prior' above only refers to the new pathway.
  const setup = {
    seed: d.seed,
    gust: 0,
    temperature: 25,
    seconds: 4.6,
    light: 0,
    edge: 4,
    params: { multiplier: 0.5 },
    cut: d.cut ?? {},
  }
  const x = measure(setup, record)
  assert.equal(a.alive, true)
  return {
    light: x.light,
    edge: x.edge,
    events: x.events,
    trace: res,
    peakKiB: x.peakKiB,
    cpu: x.cpu,
    elapsed: x.elapsed,
    error: x.error,
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346])
    for (const [mode, v] of Object.entries(options)) cases.push({ seed, mode, ...v })
  const file = new URL('../results/night/step-turns.json', import.meta.url)
  const columns = 'ms change b1 b2 b3 i1 i2 ps1 tp2 reach pitch'.split(' ')
  const rows = []
  if (process.argv.includes('--resume')) {
    try {
      const old = JSON.parse(await readFile(file))
      assert.deepEqual(cases, old.cases)
      rows.push(...old.rows)
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  for (const d of cases.slice(rows.length)) {
    const x = solve(d)
    if (!d.prior) {
      const i = cases.findIndex((y) => y.seed === d.seed && y.prior)
      const prefix = (t) => t.light.filter((z) => z[0] <= 4)
      assert.deepEqual(prefix(x), prefix(rows[i]))
      if (d.cut?.ocellarMotor) assert.deepEqual(x.light, rows[i].light)
    }
    rows.push(x)
    await writeFile(file.pathname + '.part', JSON.stringify({ cases, columns, rows }) + '\n')
    await rename(file.pathname + '.part', file)
    const before = x.light.find((q) => q[0] === 4)
    const later = x.light.filter((q) => q[0] > 4 && q[0] <= 4.15)
    const lowest = Math.min(...later.map((z) => z[3] * Math.cos(before[7]) + z[4] * Math.sin(before[7])))
    console.log(
      rows.length,
      d.seed,
      d.mode,
      x.edge.flight,
      x.edge.firstAfter,
      q(lowest),
      q(Math.max(...later.map((z) => z[8] - before[8]))),
    )
  }
}
