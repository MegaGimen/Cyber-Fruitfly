import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fatalWater } from '../physiology/vital.mjs'
import { checkState } from './verify_life.mjs'
const base = new URL('../results/', import.meta.url)
const dest = new URL('homeostasis/', base)
const equal = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, [a, b])
const day = 86400
const capacity = 650
const reports = []
for (const batch of ['cohort', 'survival2']) {
  const index = JSON.parse(await readFile(new URL(batch + '/index.json', base)))
  assert.ok(index.complete && index.runs.length === 42 && new Set(index.runs.map((r) => r.id)).size === 42)
  for (const entry of index.runs) {
    const data = await readFile(new URL(batch + '/' + entry.id + '.json', base))
    assert.equal(createHash('sha256').update(data).digest('hex'), entry.sha256)
    const r = JSON.parse(data),
      state = r.final ?? r.state
    assert.equal(r.id, entry.id)
    assert.equal(r.status, 'finished')
    const checked = checkState({ ...r, state })
    const foods = r.cfg.food.filter((f) => !f.pure)
    assert.ok(
      foods.every((f) => f.waterFraction === foods[0].waterFraction && f.nutrition === foods[0].nutrition),
    )
    const fraction = foods[0].waterFraction
    assert.equal(foods[0].nutrition > 0, r.cfg.control !== 'sweetOnly')
    for (const a of checked) {
      const j = a.index,
        initial = r.cfg.flies[j],
        body = state.flies[j],
        f = body.fluid
      const daily = Array.from({ length: 2 }, () => ({
        water: 0,
        energy: 0,
        foodWater: 0,
        pure: 0,
        firstWater: null,
        firstEnergy: null,
      }))
      for (let i = 1; i < r.trace.length; i++) {
        const u = r.trace[i - 1],
          v = r.trace[i],
          p = u.flies[j],
          q = v.flies[j]
        const n = Math.floor(u.second / day)
        assert.ok(v.second <= (n + 1) * day)
        const m = daily[n],
          food = q.consumed - p.consumed,
          pure = q.drank - p.drank
        m.foodWater += food * fraction
        m.pure += pure
        if (food * fraction + pure >= 1 && (q.w - p.w) * capacity >= 1) {
          m.water++
          m.firstWater ??= v.second
        }
        if (foods[0].nutrition > 0 && food >= 1 && q.e > p.e) {
          m.energy++
          m.firstEnergy ??= v.second
        }
      }
      equal(daily[0].pure + daily[1].pure, f.pure)
      equal(f.swallowed, f.pure + daily[0].foodWater + daily[1].foodWater)
      equal(f.swallowed, f.gut + f.absorbed)
      equal(f.absorbed - f.evaporated - f.overflow, capacity * (a.water - initial.water))
      const errors = a.errors.filter((k) => k !== 'waterSessions')
      const demand = {
        basal: body.budget.basal,
        startingEnergy: initial.energy,
        evaporated: f.evaporated,
        usableWater: capacity * (initial.water - fatalWater),
      }
      if (demand.basal <= initial.energy) errors.push('energyChallenge')
      if (f.evaporated <= demand.usableWater) errors.push('waterChallenge')
      if (!daily.every((m) => m.water)) errors.push('waterRecovery')
      if (!daily.every((m) => m.energy)) errors.push('energyRecovery')
      if (a.minWater <= fatalWater || a.water <= fatalWater) errors.push('waterFloor')
      if (a.energy <= 0) errors.push('depleted')
      const pass = !errors.length
      if (a.terminal || ['noFood', 'sweetOnly'].includes(a.control)) assert.ok(!pass)
      reports.push({
        batch,
        id: a.id,
        fly: j + 1,
        layout: a.layout,
        control: a.control,
        alive: !a.terminal,
        drinks: a.drinks,
        old: a.success,
        originalErrors: a.errors,
        pass,
        errors,
        minWater: a.minWater,
        water: a.water,
        energy: a.energy,
        demand,
        daily,
      })
    }
  }
}
const count = (rows, k) => rows.filter((x) => x[k]).length
const describe = (errors) =>
  [
    ...new Set(
      errors.map(
        (k) =>
          ({
            energy: '能量耗尽',
            depleted: '能量耗尽',
            short: '未满 48 小时',
            waterSessions: '独立饮水不足两轮',
          })[k] ?? k,
      ),
    ),
  ].join('、') || '通过'
const normal = reports.filter((x) => x.batch === 'survival2' && x.control === 'normal' && x.pass)
const minRatio = (a, b) => Math.min(...normal.map((x) => x.demand[a] / x.demand[b])).toFixed(2)
const lines = [
  '# 两昼夜水分和能量复核',
  '',
  '[候选判据](PLAN.md) · [逐只数据](records.json) · [第一批原始评分](../cohort/) · [第二批原始评分](../survival2/)',
  '',
  `第二批正常单体按候选判据为 ${normal.length}/30。通过者的累计基础支出至少是初始能量的 ${minRatio('basal', 'startingEnergy')} 倍，累计蒸发至少是初始可损失水量的 ${minRatio('evaporated', 'usableWater')} 倍。比值依据各自的实际轨迹计算。`,
  '',
  '事后分析，原始成绩不变。每批三场双体单列六只。剥夺组列出存活数与收支复核结果，不计入正常组。飞行另查原报告。',
  '',
  '| 批次 | 条件 | 个体数 | 存活 | 原生活判据 | 候选判据 | 新增通过 | 新增未通过 |',
  '|---|---|---:|---:|---:|---:|---:|---:|',
]
for (const [i, batch] of ['cohort', 'survival2'].entries()) {
  for (const [k, label] of Object.entries({
    1: '布局一',
    2: '布局二',
    3: '布局三',
    shared: '双体',
    noWater: '无独立水',
    noFood: '无食物',
    sweetOnly: '无热量甜液',
  })) {
    const rows = reports.filter(
      (x) =>
        x.batch === batch && (Number(k) ? x.control === 'normal' && x.layout === Number(k) : x.control === k),
    )
    assert.equal(rows.length, Number(k) ? 10 : k === 'shared' ? 6 : 3)
    const score = Number(k) || k === 'shared'
    lines.push(
      '| ' +
        [
          i + 1,
          label,
          rows.length,
          count(rows, 'alive'),
          score ? count(rows, 'old') : '—',
          count(rows, 'pass'),
          score ? rows.filter((x) => !x.old && x.pass).length : '—',
          score ? rows.filter((x) => x.old && !x.pass).length : '—',
        ].join(' | ') +
        ' |',
    )
  }
}
lines.push(
  '',
  '## 正常组中改判或仍未通过的个体',
  '',
  '恢复次数为两个 24 小时段各自符合条件的五分钟窗口数，不是饮水或进餐次数。',
  '',
  '| 批次 | 场次 | 独立饮水轮 | 水恢复窗口 | 能量恢复窗口 | 原判据 | 候选判据 |',
  '|---|---|---:|---|---|---|---|',
)
for (const x of reports.filter((x) => x.control === 'normal' && (!x.old || !x.pass))) {
  lines.push(
    '| ' +
      [
        x.batch === 'cohort' ? 1 : 2,
        '[' + x.id + '](../' + x.batch + '/' + x.id + '.json)',
        x.drinks,
        ...['water', 'energy'].map((k) => x.daily.map((v) => v[k]).join(' / ')),
        describe(x.originalErrors),
        describe(x.errors),
      ].join(' | ') +
      ' |',
  )
}
lines.push(
  '',
  '第一批有夜间着陆缺陷。第二批 3-10 的长时原地微量摄食另见[可逆性诊断](../survival2/edge.md)。两批不能拼接成同一控制器的成绩。',
)
for (const [name, txt] of [
  ['README.md', lines.join('\n') + '\n'],
  ['records.json', JSON.stringify(reports, null, 2) + '\n'],
]) {
  const path = new URL(name, dest)
  if (process.argv.includes('--check')) assert.equal(await readFile(path, 'utf8'), txt)
  else await writeFile(path, txt)
}
console.log(lines.slice(8, 22).join('\n'))
