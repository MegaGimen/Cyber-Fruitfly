import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { checkState } from './verify_life.mjs'
const base = new URL('../results/survival2/', import.meta.url)
const read = async (p) => JSON.parse(await readFile(new URL(p + '.json', base)))
const ref = await read('3-01-normal'),
  prior = await read('failure')
const h = createHash('sha256').update(ref.signature)
for (const k of ['FOLLOW.md', 'follow.mjs', '../dimming/contact.mjs'])
  h.update(await readFile(new URL('../survival2/' + k, import.meta.url)))
const version = h.digest('hex')
const lines = [
  '# 触角传入从何时开始会影响结局',
  '',
  '[方案](../../survival2/FOLLOW.md) · [最初五分钟的八种条件](failure.md)',
  '',
  '同一初态展开三条轨迹。正式个体不加入触角几何接触。另两个副本分别从第 41 小时或从释放起补充该输入。第 41 小时以后的结果是对已知失败的分析，不更换正式个体。',
  '',
  '| 处理 | 时长 h | 判定 | 取食轮 | 饮水轮 | 食物 nL | 水 nL | 离地 | 末能量 | 保水 |',
  '|---|---:|---|---:|---:|---:|---:|---:|---:|---:|',
]
for (const [k, label] of [
  ['3-01-normal', '正式个体'],
  ['follow-41', '从第 41 小时'],
  ['follow-0', '从零时'],
]) {
  if (process.argv.includes('--partial') && k === 'follow-0') continue
  const d = await read(k)
  if (d !== ref && k !== '3-01-normal') {
    assert.equal(d.version, version)
    assert.equal(d.signature, ref.signature)
    assert.equal(d.from, k === 'follow-0' ? 0 : 41)
    assert.equal(d.checks, d.from ? 300 : 0)
    assert.deepEqual(d.trace.slice(0, 1 + 12 * d.from), ref.trace.slice(0, 1 + 12 * d.from))
    if (d.from) assert.deepEqual(d.trace[12 * d.from + 1], prior.rows.find((x) => x.arm === 'antenna').finish)
  }
  const [z] = checkState({ id: k, cfg: ref.cfg, trace: d.trace, state: d.final, grade: d.grade })
  const result = z.success ? '通过' : z.terminal === 'energy' ? '能量耗尽' : z.errors.join('、')
  lines.push(
    '| [' +
      label +
      '](' +
      k +
      '.json) | ' +
      [
        z.elapsed.toFixed(2),
        result,
        z.meals,
        z.drinks,
        z.foodNL.toFixed(2),
        z.waterNL.toFixed(2),
        z.flights,
        z.energy.toFixed(4),
        z.water.toFixed(4),
      ].join(' | ') +
      ' |',
  )
}
lines.push(
  '',
  '第一份副本在 41 小时前全程共用同一历史。接下来 300 秒每个整秒的采样与已发布的短窗逐项相同。对照未改变气流反馈或食水供应。三个结果来自同一初态，不能视作三只独立个体。',
)
console.log(lines.slice(8, 11).join('\n'))
if (!process.argv.includes('--partial')) {
  const text = lines.join('\n') + '\n'
  const file = new URL('follow.md', base)
  if (process.argv.includes('--check')) assert.equal(await readFile(file, 'utf8'), text)
  else await writeFile(file, text)
}
