// Only pre-registered settings enter the worker. Trajectories and reports
// are not bundled. A single run is instantiated after a scene selection.
import lock from '../../wake/registration.json' with { type: 'json' }
import first from '../../night/freeze.json' with { type: 'json' }
import { install } from '../../wake/field.mjs'
import { Habitat } from '../../habitat/world.mjs'
const names = {
  dark: '持续暗处',
  day: '持续明亮',
  transition: '第 4 秒关灯',
  noGround: '暗处 · 去掉近地力',
  noCoupling: '暗处 · 断开维持调制',
  noArista: '暗处 · 断开触角气流',
  noLanding: '暗处 · 断开着陆下行',
  noGate: '暗处 · 去掉起飞调制',
  noLight: '暗处 · 关闭 L3',
  noFlow: '暗处 · 去掉视动基线',
  room: '明室回归 · 75 秒',
}
export const variant = '近地力 · ' + lock.tag
export const rooms = Object.entries(names).flatMap(([group, label]) => {
  const set = group === 'room' ? lock.daySeeds : lock.seeds
  const family = 'floor-' + group
  return set.flatMap((seed, j) =>
    [0, 1].map((gust) => {
      const order = 2 * j + gust
      const id = order === 0 ? family : family + '-' + (order + 1)
      return {
        id,
        seed,
        order,
        group,
        label,
        family,
        variant,
        control: 'pressure',
        trial: true,
        flies: 1,
        boxes: [],
        events: [],
        condition: {
          temperature: 25,
          energy: 0.49,
          water: 0.94,
          params: lock.parameters,
          light: 0,
          seconds: 150,
          gust,
          ...lock.methods[group],
        },
      }
    }),
  )
})
export const spanning = first.crossing.map(({ id, cfg }) => ({
  id: 'life-floor-' + cfg.layout,
  record: id,
  control: 'pressureLife',
  variant,
  label: '场地 ' + cfg.layout + ' · 初态 12',
  layout: cfg.layout,
  seed: cfg.seed,
  flies: cfg.flies.length,
  boxes: cfg.boxes,
  events: cfg.events,
  hours: 48,
}))
import third from '../../results/survival3/frozen.json' with { type: 'json' }
import { preparation } from '../../survival3/install.mjs'
export function living(item) {
  if (item.batch === 'third') return preparation(third.cases.find((z) => z.id === item.record).cfg)
  const cfg = (item.batch === 'second' ? registered.cases : first.crossing).find(
    (z) => z.id === item.record,
  ).cfg
  const w = install(new Habitat(structuredClone(cfg)), lock.parameters)
  return item.batch ? halfDirect(w) : w
}
export const coupled = (w, params) => install(w, params)

// Only release parameters, never completed records or a desired outcome.
import registered from '../../results/survival2/frozen.json' with { type: 'json' }
import { halfDirect } from '../../dimming/half.mjs'
const treatment = {
  normal: '正常',
  noFood: '无食',
  noWater: '无独立水',
  sweetOnly: '无热量甜液',
  shared: '双体',
}
export const paired = [
  ...first.crossing.map(({ id, cfg }) => ({
    id: 'life-half-' + cfg.layout,
    record: id,
    control: 'pressureLife',
    batch: 'probe',
    variant: '起飞处 AKHR 单独贡献减半',
    label: '场地 ' + cfg.layout + ' · 初态 12',
    layout: cfg.layout,
    seed: cfg.seed,
    flies: cfg.flies.length,
    boxes: cfg.boxes,
    events: cfg.events,
    hours: 48,
  })),
  ...registered.cases.map(({ id, cfg, hours }) => ({
    id: 'v2-' + id,
    record: id,
    control: 'pressureLife',
    batch: 'second',
    variant: '第二批 ' + registered.revision.slice(0, 10),
    label: '第二批 ' + cfg.layout + ' · ' + treatment[cfg.control] + ' ' + id.split('-')[1],
    layout: cfg.layout,
    seed: cfg.seed,
    flies: cfg.flies.length,
    boxes: cfg.boxes,
    events: cfg.events,
    hours,
  })),
  ...third.cases.map(({ id, cfg, hours }) => ({
    id: 'v3-' + id,
    record: id,
    control: 'pressureLife',
    batch: 'third',
    variant: '第三批 ' + third.revision.slice(0, 10),
    label: '第三批 ' + cfg.layout + ' · ' + treatment[cfg.control] + ' ' + id.split('-')[1],
    layout: cfg.layout,
    seed: cfg.seed,
    flies: cfg.flies.length,
    boxes: cfg.boxes,
    events: cfg.events,
    hours,
  })),
]
