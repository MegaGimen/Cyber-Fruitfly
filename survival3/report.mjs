import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { manifest } from './trial.mjs'
import { checkState } from '../tools/verify_life.mjs'
const folder = new URL('../results/survival3/', import.meta.url)
const check = process.argv.includes('--check')
const file = (n) => new URL(n, folder)
const hash = (b) => createHash('sha256').update(b).digest('hex')
async function publish(n, s) {
  if (check) assert.equal(await readFile(file(n), 'utf8'), s, n)
  else {
    const dest = file(n).pathname
    await writeFile(dest + '.part', s)
    await rename(dest + '.part', dest)
  }
}
const { commit, created, ...spec } = JSON.parse(await readFile(file('frozen.json')))
assert.equal(commit, '32ef6283f048ffbd364f7f4fc9c5e89f4f7e4f30')
assert.deepEqual(spec, await manifest())
// Verify that the logic from the first flight audit through joint grading
// is byte-for-byte identical to the pre-registered second-cohort grader.
const sourceCheck = async (url) =>
  (await readFile(url, 'utf8'))
    .split('const { min, max, round, floor } = Math')
    .at(-1)
    .split('const rate = (b)')[0]
assert.equal(
  await sourceCheck(new URL(import.meta.url)),
  await sourceCheck(new URL('../survival2/report.mjs', import.meta.url)),
)
const { min, max, round, floor } = Math
const lit = (t) => +((t - 1e-6) % 86400 < 43200)
const side = (hours) => ({
  hours,
  starts: 0,
  touch: 0,
  extend: 0,
  safe: 0,
  recent: 0,
  reflight: 0,
  cycle: 0,
  worst: 0,
  fast: 0,
})
function auditFlight(track, a, elapsed) {
  const [night, day] = track.exposure
  const seconds = elapsed * 3600
  assert.equal(night + day, round(seconds * 1000))
  assert.equal(day, round((min(seconds, 43200) + max(0, min(43200, seconds - 86400))) * 1000))
  const bands = [side(night / 36e5), side(day / 36e5)],
    events = track.events
  assert.equal(events.length, a.motor.sustained)
  let repeat = 0
  for (const [j, z] of events.entries()) {
    const e = z.event
    assert.ok(e.impulse > 0 && e.start <= z.confirmed / 1000 + 1e-6 && z.confirmed <= night + day)
    assert.equal(z.light, lit(z.confirmed / 1000))
    bands[lit(e.start)].starts++
    if (j && e.precedingSupport >= 0.08 - 1e-7) repeat++
    if (e.touch == null) {
      assert.equal(j, events.length - 1)
      assert.equal(z.closed, undefined)
      continue
    }
    assert.equal(round(e.touch * 1000), z.closed)
    assert.ok(e.touch > e.start && z.closed <= night + day && e.impact >= 0 && e.peakDown >= 0)
    const c = bands[lit(e.touch)]
    const extension = e.firstReach != null && e.firstReach < e.touch && e.touchReach > 0.025
    const slow = e.peakDown > 1 && e.impact < 0.9 * e.peakDown
    assert.equal(!!e.extension, extension)
    assert.equal(!!e.slowing, slow)
    assert.ok(
      z.tail.every(
        ([ms, v]) => Number.isFinite(v) && ms % 100 === 0 && ms < z.closed && ms >= z.closed - 600,
      ),
    )
    const late = extension && slow && e.impact < 0.9 * max(0, ...z.tail.map((v) => -v[1]))
    c.touch++
    c.extend += +extension
    c.safe += +(extension && slow)
    c.recent += +late
    c.fast += +(e.impact > 100)
    c.worst = max(c.worst, e.impact)
    const next = events[j + 1]?.event
    if (next) {
      assert.ok(next.start > e.touch)
      if (
        next.precedingSupport >= 0.08 &&
        slow &&
        extension &&
        floor((e.start - 1e-6) / 43200) === floor((next.start - 1e-6) / 43200)
      ) {
        c.reflight++
        if (late && z.span >= 5000 && e.clear >= 5) c.cycle++
      }
    }
  }
  const m = a.motor
  assert.equal(repeat, m.repeat)
  for (const [k, v] of [
    ['touch', 'landings'],
    ['safe', 'resolved'],
    ['extend', 'legs'],
  ])
    assert.equal(bands[0][k] + bands[1][k], m[v])
  assert.equal(max(...bands.map((x) => x.worst)), m.impact)
  return { dark: bands[0], light: bands[1] }
}
const runs = [],
  all = [],
  stats = { hours: 0, cpu: 0, seconds: 0, steps: 0, peakKiB: 0, maxError: 0 }
const pinned = check ? new Set(JSON.parse(await readFile(file('index.json'))).runs.map((r) => r.id)) : null
for (const q of spec.cases) {
  if (pinned && !pinned.has(q.id)) continue
  let bytes
  try {
    bytes = await readFile(file(q.id + '.json'))
  } catch (e) {
    if (e.code === 'ENOENT' && !check) continue
    throw e
  }
  const d = JSON.parse(bytes)
  assert.equal(d.signature, hash(JSON.stringify([spec.revision, q])))
  assert.equal(d.revision, spec.revision)
  assert.equal(d.id, q.id)
  const raw = { id: q.id, sha256: hash(bytes), status: d.status }
  if (d.status === 'invalid') {
    runs.push({ ...raw, error: d.error })
    continue
  }
  assert.equal(d.status, 'finished')
  assert.deepEqual(d.cfg, q.cfg)
  assert.equal(d.ms, d.final.ms)
  assert.ok(d.cpu > 0 && d.seconds > 0 && d.peakKiB > 0)
  const bodies = checkState({ ...d, state: d.final })
  for (const f of bodies) {
    Object.assign(f, auditFlight(d.book[f.index], d.final.flies[f.index], f.elapsed))
    all.push(f)
  }
  const t = {
    hours: d.ms / 36e5,
    cpu: d.cpu,
    seconds: d.seconds,
    steps: d.final.steps,
    peakKiB: d.peakKiB,
    maxError: d.final.maxError,
  }
  for (const k of ['hours', 'cpu', 'seconds', 'steps']) stats[k] += t[k]
  for (const k of ['peakKiB', 'maxError']) stats[k] = max(stats[k], t[k])
  runs.push({ ...raw, ...t, first: d.first, terminal: d.terminal, restores: d.restores, individuals: bodies })
}
const solo = all.filter((a) => a.control === 'normal')
function totals(xs) {
  const sum = (k) => {
    const out = side(0)
    for (const a of xs)
      for (const key of Object.keys(out))
        out[key] = key === 'worst' ? max(out[key], a[k][key]) : out[key] + a[k][key]
    return out
  }
  return {
    light: sum('light'),
    dark: sum('dark'),
    records: xs.length,
    alive: xs.filter((a) => !a.terminal).length,
    pass: xs.filter((a) => a.success).length,
    lower: xs.filter(
      (a) => a.dark.starts > 0 && a.dark.starts * a.light.hours < a.light.starts * a.dark.hours,
    ).length,
  }
}
const groups = [1, 2, 3].map((layout) => ({ layout, ...totals(solo.filter((a) => a.layout === layout)) }))
const full = totals(solo)
const { light, dark } = full
const complete = runs.length === 42
if (process.argv.includes('--complete')) assert.ok(complete)
const tests = {
  finished: complete && runs.every((r) => r.status === 'finished'),
  controls:
    all.filter((a) => ['noFood', 'sweetOnly'].includes(a.control) && a.terminal === 'energy').length === 6,
  survival: groups.every((g) => g.records === 10 && g.pass >= 8),
  darkRate: dark.starts > 0 && dark.starts * light.hours < light.starts * dark.hours,
  darkLanding:
    dark.touch >= 5 &&
    dark.safe * 5 >= 4 * dark.touch &&
    solo.every((a) => a.dark.touch < 5 || a.dark.safe * 5 >= 4 * a.dark.touch),
  reflight: dark.reflight > 0,
  daylight: groups.every((g) => g.light.cycle > 0),
}
const passed = Object.values(tests).every(Boolean)
const index = { revision: spec.revision, complete, passed, tests, stats, groups, full, runs }
const rate = (b) => (b.hours ? (b.starts / b.hours).toFixed(2) : '—')
const form = (n, k = 2) => n.toFixed(k)
const list = (cells) => '| ' + cells.join(' | ') + ' |'
const controlFailures = runs.filter(r => r.individuals.some(a =>
  ['noFood', 'sweetOnly'].includes(a.control) && a.terminal !== 'energy'))
const lines = [
  '# 第三批两昼夜整合试验',
  '',
  '[事前条件](../../survival3/PLAN.md) · [冻结的 42 场初态](frozen.json) · [逐场评分与时间](index.json) · [补给和起落复核](BALANCE.md) · [旧版对照](prior.json) · [短时复验](transfer.json) · [第一批](../cohort/) · [第二批](../survival2/)',
  '',
  '版本 [' +
    commit.slice(0, 7) +
    '](https://github.com/MegaGimen/Cyber-Fruitfly/tree/' +
    commit +
    ')。所有试验均使用同一配置，从三个镜像布局释放。增加状态依赖的湿度响应与咽部水味投射。沿用第二批的起飞增益、生活判据和飞行验收。采用跨昼夜身体，不能替代毫秒级全图观察室的验证。',
  '',
  '**完成 ' +
    runs.length +
    '/42 场。' +
    (!complete ? '未结束场次不计通过。' : passed ? '达到预登记的生活和飞行条件。' : '未达到全部联合条件。') +
    '** 累计 ' +
    form(stats.hours) +
    ' 仿真小时、' +
    form(stats.cpu / 3600) +
    ' CPU 小时，峰值 ' +
    form(stats.peakKiB / 1024, 1) +
    ' MiB。最大收支误差 ' +
    stats.maxError.toExponential(2) +
    '。',
  '',
  ...(controlFailures.length ? ['**剥夺对照已出现反例。** 要求六只缺食或只有无热量甜液的个体全部先耗尽能量。' +
    controlFailures.map(r => '[' + r.id + '](' + r.id + '.json)').join('、') +
    ' 未达到这一项。每个样本的实际终点见下表。[第一例的复查方法](../../survival3/DEPRIVATION.md)。', ''] : []),
  '| 布局 | 正常组完成 | 存活 | 生活判据 | 明期完整循环 | 暗期完整循环 | 暗处起飞率较低且非零的只数 |',
  '|---|---:|---:|---:|---:|---:|---:|',
  ...groups.map((a) =>
    list([a.layout, a.records + '/10', a.alive, a.pass + '/10', a.light.cycle, a.dark.cycle, a.lower]),
  ),
  '',
  '### 正常组的飞行',
  '',
  '逐次按实际离地或接地时刻分组，跨照度边界的事件会落入不同分母。完整循环还须有五秒净空、末段独立复核，以及同一明暗时段再次承重后起飞。高降速是超过 100 mm/s 的诊断读数。',
  '',
  '| 光照 | 小时 | 离地 | 次/h | 落地 | 伸足兼减速 | 末段复核 | 两项后复飞 | 完整循环 | 高降速 | 最大末速 mm/s |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  ...[light, dark].map((a, i) =>
    list([
      i ? '暗' : '明',
      form(a.hours),
      a.starts,
      rate(a),
      a.touch,
      a.safe,
      a.recent,
      a.reflight,
      a.cycle,
      a.fast,
      form(a.worst),
    ]),
  ),
  '',
  '### 每只个体',
  '',
  '原始数据含五分钟采样、逐次摄入明细、全部起落、存档恢复与守恒检查。剥夺对照即使到时存活也不计入正常组。飞行测试与生活分项分别判断。',
  '',
  '| 记录 | 时长 h | 取食轮 | 饮水轮 | 休息 h | 明期离地 | 暗期离地 | 暗期伸足且减速/落地 | 生活判据或对照结局 |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---|',
  ...all.map((a) =>
    list([
      '[' + a.id + (a.control === 'shared' ? ' · ' + (a.index + 1) : '') + '](' + a.id + '.json)',
      form(a.elapsed),
      a.meals,
      a.drinks,
      form(a.sleep),
      a.light.starts,
      a.dark.starts,
      a.dark.touch ? a.dark.safe + '/' + a.dark.touch : '—',
      ['normal', 'shared'].includes(a.control)
        ? a.success
          ? '通过'
          : a.errors.join('、')
        : ({ energy: '能量耗尽', water: '失水', heat: '热损伤' }[a.terminal] ?? a.terminal ?? '存活'),
    ]),
  ),
  ...runs
    .filter((r) => r.status === 'invalid')
    .map((r) => list(['[' + r.id + '](' + r.id + '.json)', ...Array(7).fill('—'), '计算无效'])),
  '',
  '复核使用 `node survival3/report.mjs --check`。加 `--complete` 要求全部 42 场终止。单项结论只对列出的版本和条件成立。',
]
await publish('index.json', JSON.stringify(index, null, 2) + '\n')
await publish('README.md', lines.join('\n') + '\n')
console.log(
  runs.length,
  '/42',
  groups.map((g) => g.pass),
  tests,
  passed,
)
