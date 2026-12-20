// Development trials with the same fixed, externally timed changes of
// illumination as the numerical assay. The worker has no trajectory input.
import { Habitat } from '../../habitat/world.mjs'
import { integrate } from '../../habitat/facility.mjs'
import { ambient, weather } from '../world/weather.mjs'
import { coupled } from './pressure.mjs'
import { opponent } from '../../night/model/opponent.mjs'
const parameters = { multiplier: 0.5 }
const variants = [
  ['light-room', '明亮小室', { light: 1 }],
  ['light-dark', '持续暗处', {}],
  ['light-dusk', '第 4 秒关灯', { edge: 4 }],
  ['light-signal', '暗处 · 断开维持调制', { cut: { windExcitation: true } }],
  ['light-legacy', '暗处 · 原始对照', { prior: true }],
]
export const flights = variants.map(([id, label, settings]) => ({
  id,
  label,
  seed: 40000,
  flies: 1,
  boxes: [],
  events: [],
  control: 'lighting',
  trial: true,
  condition: {
    temperature: 25,
    water: 0.94,
    energy: 0.49,
    seconds: 75,
    light: 0,
    params: parameters,
    ...settings,
  },
  variant: settings.prior ? '7168eac' : 'opponent · convex',
}))
const light = (q, t) => (q.edge === undefined ? q.light : +(t < q.edge))
export function chamber(item) {
  const q = item.condition
  const env = ambient({ windX: q.gust ? -6 : 0, gust: q.gust ? 12 : 0, temperature: q.temperature })
  const cfg = integrate({
    seed: item.seed,
    env,
    food: [],
    cut: { ...q.cut },
    flies: [{ x: -12, y: 0, energy: q.energy, water: q.water }],
  })
  const w = new Habitat(cfg)
  if (item.control === 'pressure') coupled(w, q.params)
  else if (!q.prior) opponent(w, q.params)
  w.light = light(q, 0)
  return w
}
export function illuminate(w, q) {
  w.env = weather(w.cfg.env, w.t)
  w.light = light(q, w.t)
  const end = q.seconds * 1000
  return q.edge && w.ms < q.edge * 1000 ? q.edge * 1000 : end
}
