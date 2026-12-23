import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { recovery } from './recovery.mjs'
const base = new URL('../results/', import.meta.url)
const dest = new URL('homeostasis/', base)
const reports = []
for (const batch of ['cohort', 'survival2']) {
  const index = JSON.parse(await readFile(new URL(batch + '/index.json', base)))
  assert.ok(index.complete && index.runs.length === 42 && new Set(index.runs.map((r) => r.id)).size === 42)
  for (const entry of index.runs) {
    reports.push(...(await recovery(batch, entry)))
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
