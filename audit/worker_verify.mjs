// Verify the exact packed inline Worker shipped inside docs/index.html,
// including live continuous neural readouts (no NaN, local.active > 0).
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { dirname } from 'node:path'
import assert from 'node:assert/strict'

const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8')
const htmlSha = createHash('sha256').update(html).digest('hex')
const db = JSON.parse(html.split('<script>window.assets=')[1].split('</script>')[0])
assert.ok(db.integrated && db.drops && !db.central)
const js = gunzipSync(Buffer.from(db.worker, 'base64')).toString()
for (const term of ['results/integrated', 'fetch(', 'location.search', 'initial.json']) {
  assert.ok(!js.includes(term), 'forbidden term in worker: ' + term)
}
const workerSha = createHash('sha256').update(js).digest('hex')

globalThis.self = globalThis
globalThis.setInterval = () => {}
runInThisContext(js)

let last = null
let epoch = 0
globalThis.postMessage = (m) => { last = m }
const send = (m) => {
  last = null
  self.onmessage({ data: { ...m, epoch } })
  assert.ok(last && !last.error, last?.error)
  return last
}

const checks = [
  ['pool', 1000],
  ['dropSip', 1000],
  ['dropHalf', 1000],
  ['thirstSolo', 600],
  ['screen', 500],
  ['lay', 1000],
]
const rows = []
for (const [key, steps] of checks) {
  epoch++
  let v = send({ reset: key })
  let maxLocalActive = 0
  let maxMN9Rate = 0
  for (let i = 0; i < steps; i++) {
    v = send({ step: 1 })
    const f = v.frame.flies[0]
    if ((f.local?.active ?? 0) > maxLocalActive) maxLocalActive = f.local.active
    const mn9 = f.feedback?.taste?.count?.MN9
    if (typeof mn9 === 'number' && Number.isFinite(mn9) && mn9 > maxMN9Rate) maxMN9Rate = mn9
  }
  const a = v.frame.flies[0]
  const taste = a.feedback?.taste
  if (taste) {
    assert.equal(taste.mode, 'rate', `${key} taste mode must be rate`)
    for (const [k, val] of Object.entries(taste.count)) {
      if (val !== null) assert.ok(Number.isFinite(val), `${key} taste.count.${k} not finite: ${val}`)
    }
  }
  const row = {
    key,
    ms: v.frame.ms,
    waterNL: +a.water.toFixed(4),
    foodNL: +a.food.toFixed(4),
    bodyWater: +a.body[1].toFixed(5),
    maxLocalActive,
    maxMN9Rate: +maxMN9Rate.toFixed(4),
    x: +a.pose.x.toFixed(2),
    y: +a.pose.y.toFixed(2),
  }
  rows.push(row)
  console.log('[worker]', JSON.stringify(row))
  if (key === 'pool') {
    assert.ok(row.waterNL > 30, 'pool worker should drink >30 nL')
    assert.ok(row.maxLocalActive > 10, 'pool atlas local.active must be >10')
    assert.ok(row.maxMN9Rate > 0.5, 'pool MN9 continuous activity must be >0.5')
  }
  if (key === 'dropSip') assert.ok(row.waterNL > 0.05, 'dropSip worker should drink >0.05 nL')
  if (key === 'dropHalf') {
    assert.ok(row.foodNL > 1.0, 'dropHalf worker should eat >1 nL')
    assert.ok(row.maxLocalActive > 10, 'dropHalf atlas local.active must be >10')
    assert.ok(row.maxMN9Rate > 0.5, 'dropHalf MN9 continuous activity must be >0.5')
  }
  globalThis.gc?.()
}

const report = { htmlSha, workerSha, htmlBytes: html.length, workerBytes: js.length, rows, ok: true }
const outIdx = process.argv.indexOf('--out')
if (outIdx >= 0 && process.argv[outIdx + 1]) {
  const outPath = process.argv[outIdx + 1]
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
  console.log('WROTE:', outPath)
}
console.log('PACKED WORKER VERIFIED OK', { htmlSha: htmlSha.slice(0, 12), workerSha: workerSha.slice(0, 12) })
