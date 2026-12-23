// Independent bookkeeping, never imported by the chamber or main scorer.
import { recovery } from '../tools/recovery.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import assert from 'node:assert/strict'
const root = new URL('../results/survival3/', import.meta.url)
const read = async (k) => JSON.parse(await readFile(new URL(k + '.json', root)))
const index = await read('index')
const seal = await read('frozen')
assert.equal(index.revision, seal.revision)
assert.equal(new Set(index.runs.map((t) => t.id)).size, index.runs.length)
assert.equal(index.complete, index.runs.length === 42)
if (process.argv.includes('--complete')) assert.ok(index.complete)
const ledger = [],
  flight = []
const add = (arr, f) => arr.reduce((z, x) => z + f(x), 0)
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-5)
for (const run of index.runs) {
  if (run.status !== 'finished') continue
  const rows = await recovery('survival3', run)
  const r = await read(run.id)
  assert.deepEqual(r.cfg, seal.cases.find((q) => q.id === run.id).cfg)
  for (const [i, s] of rows.entries()) {
    const animal = r.final.flies[i],
      b = animal.budget,
      f = animal.fluid
    close(b.basal + b.walking + b.stroke, f.spentEnergy)
    close(b.eggs, 0)
    const waterTimes = animal.waterMeals.filter((q) => q.nL >= 1).map((q) => [q.start, q.last, q.nL])
    const foodTimes = animal.foodMeals.filter((q) => q.nL >= 1).map((q) => [q.start, q.last, q.nL])
    assert.equal(waterTimes.length, s.drinks)
    const sessions = waterTimes.map(([x, y, z]) => [x / 3600, y / 3600, z])
    const foodWater = add(s.daily, (t) => t.foodWater)
    close(f.pure + foodWater, f.swallowed)
    assert.equal(s.old, run.individuals[i].success)
    ledger.push({
      ...s,
      initialWater: r.cfg.flies[i].water,
      pure: f.pure,
      foodWater,
      absorbed: f.absorbed,
      overflow: f.overflow,
      waterTimes: sessions,
      calories: f.ingestedEnergy,
      foodCount: foodTimes.length,
      spent: f.spentEnergy,
      flightCost: b.stroke,
    })
    const evt = r.book[i].events
    const hours = Array.from({ length: 48 }, () => ({
      launch: 0,
      underHalf: 0,
      confirmedUnderHalf: 0,
      air: 0,
      raised: 0,
      seconds: 0,
      above5: 0,
    }))
    for (const p of evt) {
      const q = p.event
      // Allocate counts to launch hour; integrate actual duration across
      // boundaries. Distinguish low brief flights from 5 s clearance.
      const j = Math.max(0, Math.ceil(q.start / 3600) - 1)
      const s = hours[j]
      assert.ok(s)
      s.launch++
      if (q.touch != null) {
        if (Math.round(1000 * (q.touch - q.start)) < 500) s.underHalf++
        if (Math.round(1000 * q.air) < 500) s.confirmedUnderHalf++
      }
      if (q.peak >= 4) s.raised++
      if (p.span >= 5000 && q.clear >= 5) s.above5++
      s.air += q.air
      const stop = q.touch ?? r.ms / 1000
      for (let k = j; k < 48 && 3600 * k < stop; k++)
        hours[k].seconds += Math.max(0, Math.min(stop, (k + 1) * 3600) - Math.max(q.start, k * 3600))
    }
    assert.equal(
      add(hours, (h) => h.launch),
      animal.motor.sustained,
    )
    flight.push({
      id: s.id,
      fly: i + 1,
      layout: s.layout,
      control: s.control,
      hours,
      totalAir: animal.motor.air,
      // Near surfaces during confirmed flight (may overlap). The independent
      // wing-sweep envelope is evaluated even when the feet still carry weight.
      nearRoof: add(evt, (z) => z.nearTop) / 1000,
      nearSide: add(evt, (z) => z.nearSide) / 1000,
      topEvents: evt.filter((z) => z.nearTop > 0).length,
      sideEvents: evt.filter((z) => z.nearSide > 0).length,
      bothEvents: evt.filter((z) => z.nearSide > 0 && z.nearTop > 0).length,
      maxSpan: evt.reduce((r, z) => Math.max(r, z.span), 0) / 1000,
      maxFree: evt.reduce((r, z) => Math.max(r, z.event.clear), 0),
      wingNearRoof: animal.motor.roofSeconds,
      wingNearWall: animal.motor.wallSeconds,
      longestCompleted: evt.reduce(
        (peak, { event: q }) => (q.touch == null ? peak : Math.max(peak, q.touch - q.start)),
        0,
      ),
      confirmedPeak: animal.motor.longest,
      completed: s.alive && r.ms === 172800000,
    })
  }
}
const groups = [1, 2, 3].map((layout) => {
  const a = ledger.filter((q) => q.layout === layout && q.control === 'normal')
  return {
    layout,
    n: a.length,
    alive: a.filter((q) => q.alive).length,
    primary: a.filter((q) => q.old).length,
    secondary: a.filter((q) => q.pass).length,
    weak: a.filter((q) => q.drinks < 2).length,
    secondaryOnly: a.filter((q) => q.pass && !q.old).length,
  }
})
if (index.complete && index.runs.every((r) => r.status === 'finished')) {
  assert.equal(ledger.length, 45)
  assert.ok(groups.every((q) => q.n === 10))
}
for (const [i, g] of groups.entries()) {
  assert.equal(g.primary, index.groups[i].pass)
  assert.equal(g.n, index.groups[i].records)
}
const fmt = (x) => x.toFixed(2)
const reg = (v) => '| ' + v.join(' | ') + ' |'
const fileRef = (q) => '[' + q.id + (q.control === 'shared' ? ' · ' + q.fly : '') + '](' + q.id + '.json)'
const lines = [
  '# 第三批的真实摄入和体内储备',
  '',
  '[原联合成绩](README.md) · [两天的水分与能量恢复条件](../homeostasis/PLAN.md) · [摄入时刻和收支](balance.json) · [逐小时飞行](flight-hours.json)',
  '',
  '两轮独立饮水是原生活判据的一部分。水分恢复条件另查每天从所有含水来源摄入后是否出现实际的体水回升，同时复核能量、蒸发和原有行为要求。两项独立报告。不会用第二项修改第一项成绩。',
  '',
  '下表只计已经终止的正常单体。每个场地预定十只，未结束者不计成功。全部完成前不能据此通过联合验收。',
  '',
  '| 场地 | 已核对 | 存活 | 原生活通过 | 每日恢复等条件通过 | 独立饮水不足两轮 | 仅通过恢复条件 |',
  '|---|---:|---:|---:|---:|---:|---:|',
  ...groups.map((v) => reg([v.layout, v.n, v.alive, v.primary, v.secondary, v.weak, v.secondaryOnly])),
  '',
  '## 逐只水分记录',
  '',
  '前五列液量均为纳升。恢复窗按两个 24 小时分别统计，时间分辨率为五分钟。原饮水次数按照 60 秒间隔和每轮 1 纳升下限单独统计。剥夺及双体对照不并入上表。',
  '',
  '| 样本 | 食物水 | 独立水 | 吸收 | 蒸发 | 溢出 | 独立饮水轮 | 体水恢复窗 | 能量恢复窗 | 最低体水 | 终点体水 | 原判据未达项 |',
  '|---|---:|---:|---:|---:|---:|---:|---|---|---:|---:|---|',
  ...ledger.map((q) =>
    reg([
      fileRef(q),
      ...[q.foodWater, q.pure, q.absorbed, q.demand.evaporated, q.overflow].map(fmt),
      q.drinks,
      ...['water', 'energy'].map((k) => q.daily.map((t) => t[k]).join(' / ')),
      fmt(100 * q.minWater) + '%',
      fmt(100 * q.water) + '%',
      q.originalErrors.join('、') || '—',
    ]),
  ),
  '',
  '## 飞行的时间分布',
  '',
  '按最初离地时刻归入起飞小时。不足半秒用实际离地到重新承重的时间，未落地的不计入。确认后时间只包含已确认飞行后的无支撑振翅部分，单独列出。持续净空须在每 10 毫秒和每 100 毫秒两种观测下都达到 5 秒。满足该条件不代表同一明暗段内已经完成落地、减速和复飞，完整条件由原评分器检查。这是观察到早期个体短飞后另做的描述，不是新验收条件。',
  '',
  '| 单体 | 离地 | 不足半秒 | 持续净空 5 秒 | 第 12 / 36 小时离地 | 最长完整起落 s | 总空中振翅 s | 确认后振翅 s |',
  '|---|---:|---:|---:|---|---:|---:|---:|',
  ...flight
    .filter((q) => q.control === 'normal')
    .map((q) =>
      reg([
        fileRef(q),
        ...['launch', 'underHalf', 'above5'].map((k) => add(q.hours, (r) => r[k])),
        [11, 35].map((k) => q.hours[k].launch).join(' / '),
        fmt(q.longestCompleted),
        fmt(q.totalAir),
        fmt(add(q.hours, (r) => r.air)),
      ]),
    ),
  '',
  '总空中振翅沿用飞行记录器。满足持续时间、升高和气动力条件后，计入从第一次离地开始的有效帧。因连续轻触和力的变化，这个数值可以与起落时刻之差不同。末态未着陆的飞行不会进入最长完整起落。各小时的 seconds 字段按实际落在该小时内的时间段分摊，air 为按离地小时汇总的确认后振翅。',
  '',
  '## 靠近容器和翅膀扫掠',
  '',
  '顶壁与侧壁分别记录。前两组秒数是确认离地后、重新承重前，身体距对应边界不超过 4 mm 的累计时间。可在同一秒同时靠近两面墙。扫掠受限时间取自整场翅膀运动包络，包括脚还在承重的时刻。不能从空中时间直接减去这两项。接近边界和身体撞墙也须分开。',
  '',
  '| 样本 | 近顶次数 | 近侧次数 | 同一飞行遇两者 | 近顶 s | 近侧 s | 翅受顶壁限制 s | 翅受侧壁限制 s | 最长连续净空 s（10 ms / 100 ms） |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
  ...flight
    .filter((q) => q.control === 'normal')
    .map((q) =>
      reg([
        fileRef(q),
        q.topEvents,
        q.sideEvents,
        q.bothEvents,
        ...[q.nearRoof, q.nearSide, q.wingNearRoof, q.wingNearWall].map(fmt),
        [q.maxFree, q.maxSpan].map(fmt).join(' / '),
      ]),
    ),
  '',
  '10 ms 数据要求离支撑面和箱体各方向有超过 4 mm 净空且无撞击。100 ms 复核还要求振翅有效，但可能漏掉两个采样之间短暂靠墙的时刻。两列分别取各自最大值。完整循环须在同一次起落通过这两种观测并满足原先的其它条件。',
  '',
  '用 `node survival3/balance.mjs --check` 复核。加上 `--complete` 还要求本批全部 42 场终止。',
]
let width = 0
for (const text of lines) {
  if (!text.startsWith('|')) {
    width = 0
    continue
  }
  const n = text.split('|').length
  if (width) assert.equal(n, width)
  width = n
}
for (const [name, s] of [
  [
    'balance.json',
    JSON.stringify({ revision: seal.revision, complete: index.complete, groups, ledger }, null, 2),
  ],
  ['flight-hours.json', JSON.stringify(flight)],
  ['BALANCE.md', lines.join('\n')],
]) {
  const p = new URL(name, root),
    data = s + '\n'
  if (process.argv.includes('--check')) assert.equal(await readFile(p, 'utf8'), data)
  else {
    await writeFile(p.pathname + '.tmp', data)
    await rename(p.pathname + '.tmp', p)
  }
}
console.log(
  index.runs.length,
  ledger.length,
  groups.map((v) => [v.primary, v.secondary]),
)
