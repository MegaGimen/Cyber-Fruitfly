// Verify the exact packed inline Worker shipped inside docs/index.html.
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
  for (let i = 0; i < steps; i++) v = send({ step: 1 })
  const a = v.frame.flies[0]
  const row = {
    key,
    ms: v.frame.ms,
    waterNL: +a.water.toFixed(4),
    foodNL: +a.food.toFixed(4),
    bodyWater: +a.body[1].toFixed(5),
    x: +a.pose.x.toFixed(2),
    y: +a.pose.y.toFixed(2),
  }
  rows.push(row)
  console.log('[worker]', JSON.stringify(row))
  if (key === 'pool') assert.ok(row.waterNL > 30, 'pool worker should drink >30 nL')
  if (key === 'dropSip') assert.ok(row.waterNL > 0.3, 'dropSip worker should drink >0.3 nL')
  if (key === 'dropHalf') assert.ok(row.foodNL > 1.0, 'dropHalf worker should eat >1 nL')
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
