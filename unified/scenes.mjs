import eggs from './founders.json' with { type: 'json' }
import offspring from './deposited.json' with { type: 'json' }
// Only object geometry, stock and body state. All scenes share the same
// weather, clock, solver, receptor map and default noise stream.
const male = { sex: 'M', x: -3, y: 0, yaw: 0, energy: 0.89, water: 0.94 }
const female = { sex: 'F', x: 0, y: 0, yaw: 0, energy: 0.86, water: 0.94, ripe: 3 }
const apple = { x: 14, y: 8, r: 5.8, units: 15, molarity: 1, protein: 0.7, channel: 0 }
const pear = { ...apple, x: -22, y: -10, channel: 1 }
const water = { x: 10, y: -12, r: 5.8, water: true, units: 15 }
const soil = { x: 0, y: 0, r: 65, compliance: 1, sucrose: 0 }
const stone = { left: -6, right: -4, bottom: -9, top: 2.5, height: 22 }
const shared = {
  food: [apple, pear, water],
  boxes: [{ ...stone, left: 3, right: 5, top: 3 }],
  substrates: [soil],
}
const rivals = [
  { ...male, x: -2 },
  { ...male, x: 2, yaw: Math.PI },
]
const patch = [{ ...apple, x: 0, y: 0, r: 3 }]
export const presets = [
  ['orchard', '果园相遇', { ...shared, flies: [male, female] }],
  ['hungry', '同一果园 · 饥饿', { ...shared, flies: [{ ...male, energy: 0.3 }, female] }],
  ['thirst', '同一果园 · 口渴', { ...shared, flies: [{ ...male, water: 0.59 }, female] }],
  ['youngM', '果园 · 雄蝇羽化 4 小时', { ...shared, flies: [{ ...male, age: 4 * 3600 }, female] }],
  ['youngF', '果园 · 雌蝇羽化 36 小时', { ...shared, flies: [male, { ...female, age: 36 * 3600, ripe: 0 }] }],
  ['rivals', '两只雄蝇 · 食物斑块', { flies: rivals, food: patch, substrates: [soil] }],
  [
    'familiar',
    '两只雄蝇 · 暴露史未接入',
    {
      flies: rivals.map((v) => ({ ...v, background: 0.65, exposureHours: 24 })),
      food: patch,
      substrates: [soil],
    },
  ],
  ['trio', '两雄一雌 · 果园', { ...shared, flies: [...rivals, { ...female, y: 4, yaw: -1.57 }] }],
  ['court', '近距离相遇', { flies: [male, female], substrates: [soil] }],
  [
    'fruit',
    '气味与取食',
    {
      flies: [{ ...male, x: -12, energy: 0.32 }],
      food: [{ ...apple, x: 0, y: 1 }, water],
      substrates: [soil],
    },
  ],
  [
    'pool',
    '水源与果汁',
    {
      flies: [{ ...male, x: -3, y: 0, water: 0.6 }],
      food: [{ ...water, x: 3, y: 0 }, pear],
      substrates: [soil],
    },
  ],
  [
    'screen',
    '墙后的果实',
    {
      flies: [{ ...male, x: -12, energy: 0.32 }],
      food: [{ ...apple, x: 6, y: 3.2 }, water],
      boxes: [stone],
      substrates: [soil],
    },
  ],
  ['open', '开阔地', { flies: [{ ...male, x: -12, energy: 0.49 }], substrates: [soil] }],
  ['openFed', '开阔地 · 饱足', { flies: [{ ...male, x: -12 }], substrates: [soil] }],
  [
    'deposited',
    '本次果园 · 受精卵分养',
    { flies: [], food: [apple, pear, water], substrates: [soil], ...offspring[0] },
  ],
  [
    'lay',
    '产卵场 · 已交配',
    {
      flies: [{ ...female, sperm: 800, fluid: 1, uterusAge: 930, stored: 800 }],
      food: [apple, water],
      substrates: [soil],
    },
  ],
  [
    'brood',
    '新一代 · 发育后期',
    {
      flies: [],
      food: [apple, pear, water],
      substrates: [soil],
      brood: [
        ...[-15, -9, -3, 3, 9, 15].map((x) => ({ x, y: 0, stage: 4, elapsed: 108 * 3600 - 12 })),
        { x: 0, y: 6, stage: 0, elapsed: 24 * 3600 - 8 },
      ],
    },
  ],
  [
    'nursery',
    '从卵开始',
    {
      flies: [],
      food: [apple, pear, water],
      substrates: [soil],
      brood: [-8, -4, 0, 4, 8].map((x, i) => ({ x, y: i % 2 ? 3 : -3, stage: 0 })),
    },
  ],
]
for (const [i, snapshot] of eggs.entries())
  presets.push([
    i ? 'founders' + (i + 1) : 'founders',
    '早期果园 · 受精卵分养' + (i ? ' ' + (i + 1) : ''),
    { flies: [], food: [apple, pear, water], substrates: [soil], ...snapshot },
  ])
// Previously specified physical releases. No traces or behavioral labels.
export const contactStarts = [
  [194671, 3.25, 0.13],
  [401173, 4.15, -0.25],
  [558989, 4.65, 0.05],
  [900217, 5.35, 0.32],
]
export function trioRelease(seed, d, yaw) {
  const flies = rivals.map((a, i) => ({
    ...a,
    x: ((i ? 1 : -1) * d) / 2 - Math.max(0, d / 2 - 2),
    yaw: a.yaw + yaw,
  }))
  return { ...shared, seed, flies: [...flies, { ...female, y: 4, yaw: -1.57 }] }
}
for (const [i, settings] of contactStarts.entries()) {
  const key = 'ABCD'[i]
  presets.push(['contact' + key, '三蝇接触 · ' + key, trioRelease(...settings)])
}
// First predeclared holdout, no sensory cuts or model parameters. Only
// the initial amount on the surface changes within either matched pair.
for (const [id, label, sex, first, second] of [
  ['scentMM', '双雄 · 自然体表', 'M', 90, 90],
  ['scentBare', '双雄 · 去除 cVA', 'M', 0, 0],
  ['scentMF', '雌雄 · 自然体表', 'F', 90, 0],
  ['scentAdded', '雌雄 · 雌蝇增加 cVA', 'F', 90, 90],
]) {
  const flies = rivals.map((b, i) => ({
    ...b,
    x: ((i ? 1 : -1) * 3.5) / 2,
    yaw: b.yaw + 0.17,
    sex: i ? sex : b.sex,
    surfaceCVA: i ? second : first,
  }))
  presets.push([id, label, { seed: 131887, flies, food: patch, substrates: [soil] }])
}
export function setup(id) {
  const item = presets.find((v) => v[0] === id)
  if (!item) throw new Error('unknown release')
  return structuredClone(item[2])
}
