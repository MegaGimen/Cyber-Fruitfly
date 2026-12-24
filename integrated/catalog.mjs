// Export the same questions as the UI for review without WebGL.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { presets } from './scenes.mjs'
import { guides, reference } from '../observe/community/guide.mjs'
import trials from '../results/integrated/guide-trials.json' with { type: 'json' }
import orbit from '../results/integrated/orbit.json' with { type: 'json' }
const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8')
const { guide } = JSON.parse(html.split('<script>window.assets=')[1].split('</script>')[0])
const names = new Map(
  presets.map(([key, label]) => [
    key,
    key === 'deposited' ? '留存受精卵 · 分养' : label.replace('外轨球', '箱外黑球'),
  ]),
)
assert.deepEqual(new Set(guides.keys()), new Set(names.keys()))
assert.deepEqual(Object.keys(guide).sort(), trials.map((q) => q.key).sort())
for (const t of trials) {
  const v = guide[t.key]
  if (t.key.startsWith('drop')) {
    assert.equal(v.amount, t.account.subjects[0].swallowed)
    assert.equal(v.lip, t.first.lip ?? null)
    assert.equal(v.sip, t.first.swallow ?? null)
    assert.equal(v.orbit, t.orbitTurns)
    assert.equal(v.off, orbit.find((x) => x.key === t.key)?.turns ?? null)
  } else {
    assert.deepEqual(v, {
      lc4: t.peaks.lc4,
      lplc: t.peaks.lplc,
      spikes: t.spikes,
      air: t.air,
      flight: t.first.flight ?? null,
    })
  }
}
function link(key) {
  assert.ok(names.has(key))
  return '[' + names.get(key) + '](https://megagimen.github.io/Cyber-Fruitfly/?scene=' + key + ')'
}
const lines = [
  '# 51 个开场的观察问题与检查方法',
  '',
  '[如何读数](GUIDE.md) · [同版结果](README.md) · [统一验收范围](../../ACCEPTANCE.md)',
  '',
  '点击场景名打开对应初态。历史记录是固定条件下的例子，不规定本次必须做出某个动作。',
]
for (const [key, name] of names) {
  const q = guides.get(key)
  assert.ok(!reference(key, guide[key]).includes('仅做过开场'), key)
  assert.ok(q.question && q.observe && q.criterion && q.compare.length && !q.compare.includes(key))
  lines.push(
    '',
    '## ' + name,
    '',
    '**' + q.question + '** ' + q.observe,
    '',
    q.criterion,
    '',
    reference(key, guide[key]),
    '',
    '打开 ' + link(key) + '　对照 ' + q.compare.map(link).join(' · '),
  )
}
const file = new URL('../results/integrated/SCENES.md', import.meta.url)
const page = lines.join('\n') + '\n'
if (process.argv.includes('--check')) assert.equal(readFileSync(file, 'utf8'), page)
else writeFileSync(file, page)
console.log('Verified', names.size, 'guides and', trials.length, 'quantitative comparisons')
