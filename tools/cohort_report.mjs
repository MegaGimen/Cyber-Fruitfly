// Independent inventory, timeline, and denominator checks. Can import final
// records from the frozen working tree, never a checkpoint or partial run.
import { readFile, writeFile, stat, rename, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import {checkState} from './verify_life.mjs'
const argv = process.argv.slice(2),
  idx = argv.indexOf('--from')
const root = fileURLToPath(new URL('../results/cohort/', import.meta.url))
const dir = idx >= 0 ? resolve(argv[idx + 1]) : root
const check = argv.includes('--check')
const hour = 3600000,
  limit = 48 * hour
const eps = 1e-5,
  { abs, min, max, round } = Math
const lock = JSON.parse(await readFile(join(root, 'frozen.json'), 'utf8'))
assert.equal(lock.tag, 'cyber-adult-survival-V1')
assert.equal(lock.commit, '7168eac1bf7e87040fcb589a2f283bff54b56063')
assert.equal(lock.cases.length, 42)
assert.equal(new Set(lock.cases.map((x) => x.id)).size, 42)
const digest = (s) => createHash('sha256').update(s).digest('hex')
const hash = (x) => digest(JSON.stringify(x))
const sum = (xs, f) => xs.reduce((v, x, i) => v + f(x, i), 0)
const close = (x, y, label) => assert.ok(abs(x - y) < eps, label + ' ' + x + ' != ' + y)
const fmt = (x, dp = 2) => (x == null ? '—' : x.toFixed(dp))
const percent = (x) => fmt(100 * x, 1) + '%'
const optional = async (path) => {
  try {
    return await readFile(path, 'utf8')
  } catch (e) {
    if (e.code === 'ENOENT') return null
    throw e
  }
}
async function put(name, value, immutable = false) {
  const file = join(root, name)
  const original = await optional(file)
  if (check || (immutable && original != null)) {
    assert.ok(original === value, 'unmatched evidence ' + name)
    return
  }
  await writeFile(file + '.tmp', value)
  await rename(file + '.tmp', file)
}
assert.equal(
  await readFile(join(dir, 'frozen.json'), 'utf8'),
  await readFile(join(root, 'frozen.json'), 'utf8'),
)
const raw = {},
  restores = JSON.parse(await readFile(join(root, 'restarts.json'), 'utf8'))
const timing = JSON.parse((await optional(join(root, 'finished-times.json'))) ?? '{}')
const marks = []
const stats = { hours: 0, seconds: 0, cpuSeconds: 0, peakKiB: 0, steps: 0, maxError: 0 }
const evidence = []
for (const test of lock.cases) {
  const { id, cfg, hours } = test
  const p = join(dir, id + '.json')
  const payload = await optional(p)
  if (!payload) continue
  const d = JSON.parse(payload)
  assert.equal(d.id, id)
  assert.equal(d.revision, lock.revision)
  assert.equal(d.node, lock.node)
  assert.deepEqual(d.cfg, cfg)
  assert.equal(d.input, hash(cfg))
  assert.equal(d.hours, hours)
  assert.equal(hours, 48)
  if (d.status === 'running') {
    console.log('running', id, d.state.ms / hour)
    continue
  }
  assert.ok(['finished', 'invalid'].includes(d.status))
  assert.ok(!d.checkpoint)
  if (d.status === 'finished') {
    try {
      marks.push(...checkState(d))
    } catch (e) {
      console.error(id, e.message.slice(0, 240))
      throw e
    }
  } else
    for (const [index, f] of d.state.flies.entries())
      marks.push({
        id,
        index,
        layout: cfg.layout,
        control: cfg.control,
        seed: cfg.seed,
        success: false,
        errors: ['invalid', d.error],
        terminal: 'invalid',
        elapsed: d.state.ms / hour,
      })
  const m = d.meta
  const finished = timing[id] ?? (await stat(p)).mtime.toISOString()
  timing[id] = finished
  const real = (Date.parse(finished) - Date.parse(m.earliest)) / 1000
  const manifest = {
    id,
    sha256: digest(payload),
    status: d.status,
    hours: d.state.ms / hour,
    steps: d.state.steps,
    peakKiB: m.peakKiB,
    seconds: m.seconds,
    cpuSeconds: m.cpuSeconds,
    maxError: d.state.maxError,
    started: m.earliest,
    finished,
    wall: real,
  }
  evidence.push(manifest)
  for (const k of ['hours', 'steps', 'seconds', 'cpuSeconds']) stats[k] += manifest[k]
  for (const k of ['peakKiB', 'maxError']) stats[k] = max(stats[k], manifest[k])
  if (idx >= 0) await put(id + '.json', payload, true)
}
const groups = [1, 2, 3].map((layout) => {
  const results = marks.filter((o) => o.control === 'normal' && o.layout === layout)
  const good = results.filter((x) => x.success).length
  return {
    layout,
    total: 10,
    records: results.length,
    alive: results.filter((x) => x.terminal == null).length,
    pass: good,
    remaining: 10 - results.length,
  }
})
const complete = evidence.length === 42,
  short = marks.filter((x) => ['noFood', 'sweetOnly'].includes(x.control) && !x.terminal)
const passed =
  complete &&
  groups.every((g) => g.pass >= 8) &&
  !short.length &&
  evidence.every((v) => v.status === 'finished')
if (argv.includes('--complete')) assert.ok(complete)
const labels = {
  normal: '正常',
  noFood: '无食',
  sweetOnly: '甜液无热量',
  noWater: '无独立水',
  shared: '双蝇',
}
const translated = {
  water: '失水',
  energy: '能量耗尽',
  heat: '热损伤',
  short: '未满 48 h',
  food: '进食轮数不足',
  waterSessions: '独立饮水轮数不足',
  sleepWake: '无睡眠唤醒记录',
  replenishment: '变动后未补给',
  challenge: '阴影挑战未通过',
  jam: '持续抵墙',
  unpaid: '未扣代谢',
  conservation: '收支异常',
  invalid: '无效',
}
const table = [
  '# 两昼夜自由生活试验',
  '',
  '**' +
    (complete
      ? passed
        ? '三种布局达到登记的单体门槛。'
        : '本批没有达到全部登记条件。'
      : '整批尚未结束。只列已终止的场次，运行中和未开始均不计成功。') +
    '**',
  '',
  '实验使用[冻结版本](https://github.com/MegaGimen/Cyber-Fruitfly/tree/' +
    lock.commit +
    ')、[原始参数与种子](frozen.json)和[入组前判据](../../habitat/PROTOCOL.md)。统计对象为独立长时模型。关节短窗和全脑脉冲实验另列。所有场次的内部时钟都按生理时间推进。',
  '',
  '完成 ' +
    evidence.length +
    '/42 场。累计仿真 ' +
    fmt(stats.hours) +
    ' 小时，' +
    stats.steps.toLocaleString('en-US') +
    ' 个积分步。累计有效 CPU ' +
    fmt(stats.cpuSeconds / 3600) +
    ' 小时。单进程最高驻留 ' +
    fmt(stats.peakKiB / 1024, 1) +
    ' MiB。最大收支绝对误差 ' +
    stats.maxError.toExponential(2) +
    '。',
  '',
  '| 布局 | 正常组完成 | 到时存活 | 满足全部条件 | 待跑完 |',
  '|---|---:|---:|---:|---:|',
  ...groups.map(
    (g) => '| ' + [g.layout, g.records + '/10', g.alive, g.pass + '/10', g.remaining].join(' | ') + ' |',
  ),
  '',
  '每组需有至少 8/10 在 48 小时时存活，并满足两轮取食、两轮独立饮水、休息后唤醒、阴影后活动、第二天资源改动后补给及数值验收。不能按总成功率替代某一布局。',
  '',
  '## 每只个体',
  '',
  '| 场次 | 条件 | 到时或死亡 h | 取食轮 / nL | 水轮 / nL | 余能 | 体水 | 复飞 | 休息 h | 判定或未满足条件 |',
  '|---|---|---:|---:|---:|---:|---:|---:|---:|---|',
]
for (const a of marks) {
  const label = a.id + (a.control === 'shared' ? ' · ' + (a.index + 1) : '')
  const evals = a.terminal
    ? (translated[a.terminal] ?? a.terminal)
    : a.control !== 'normal' && a.control !== 'shared'
      ? '到时存活'
      : a.success
        ? '通过'
        : a.errors.map((k) => translated[k] ?? k).join('、')
  table.push(
    '| ' +
      [
        '[' + label + '](' + a.id + '.json)',
        labels[a.control],
        fmt(a.elapsed),
        a.meals != null ? a.meals + ' / ' + fmt(a.foodNL, 1) : '—',
        a.drinks != null ? a.drinks + ' / ' + fmt(a.waterNL, 1) : '—',
        a.energy == null ? '—' : percent(a.energy),
        a.water == null ? '—' : percent(a.water),
        a.repeat ?? '—',
        fmt(a.sleep),
        evals,
      ].join(' | ') +
      ' |',
  )
}
table.push(
  '',
  '## 读数范围',
  '',
  '另见[九场剥夺对照的能量与水量收支](controls.md)和[明暗分开核查的起飞与着陆](../night/)。',
  '',
  '每个文件包含未取整的摄入段、初始条件、剩余资源、每五分钟的身体状态、每次扰动和所有未通过条目。表中轮数只计至少 1 nL 且间隔至少 60 秒的段，总量含更小的段。无热量甜液的摄入也记液量，不能提供能量。去掉独立水源的糖液仍能补水。只有单体正常组进入每个布局的 10 个分母。',
  '',
  '每场启动时间、落盘时间、运行步数、实际用时、CPU 和内存见[审核数据](index.json)。同一进程连续运行多场，峰值内存为进程至该场结束的高水位。时钟耗时从首次启动到结果文件落盘，包含[中断和续算](restarts.json)。有效用时及 CPU 不含回退到前一检查点时丢弃的部分计算。',
  '',
  '复核用 `node tools/cohort_report.mjs --check`。加 `--complete` 要求 42 个文件全部在场。复跑按冻结提交检出，另从预登记提交 `5f76281` 复制 `results/cohort/frozen.json`。使用冻结的 Node 版本，运行 `node --max-old-space-size=128 habitat/assess.mjs --run 1-01-normal`，按需追加其他编号。控制器不会读取实验成绩。',
)
if (short.length) table.push('', '**无食或无热量组出现储备支撑满 48 小时的情况，需按原计划延长。**')
await put('finished-times.json', JSON.stringify(timing, null, 2) + '\n')
await put(
  'index.json',
  JSON.stringify(
    {
      commit: lock.commit,
      revision: lock.revision,
      tag: lock.tag,
      stats,
      complete,
      passed,
      groups,
      extend: short.map((x) => x.id),
      runs: evidence,
      animals: marks,
    },
    null,
    2,
  ) + '\n',
)
await put('README.md', table.join('\n') + '\n')
console.log(
  evidence.length,
  '/42 complete',
  groups.map((x) => [x.pass, x.records]),
  'passed',
  passed,
  'elapsed',
  fmt(stats.hours),
)
