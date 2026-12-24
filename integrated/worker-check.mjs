// Test the actual inline Worker and the browser's packed table, not a second
// source-level Observer. The frame oracle is never passed into the Worker.
import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import evidence from '../results/integrated/browser.json' with { type: 'json' }
import records from '../results/integrated/initial.json' with { type: 'json' }
const sha = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
function boot() {
  const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8')
  assert.equal(createHash('sha256').update(html).digest('hex'), evidence.html, '浏览器验收页版本不一致')
  assert.equal(evidence.scenes.errors.length, 0)
  assert.deepEqual(evidence.scenes.evidence.map((r) => r[0]).sort(), records.map((r) => r.key).sort())
  const db = JSON.parse(html.split('<script>window.assets=')[1].split('</script>')[0])
  assert.ok(db.integrated && db.drops && !db.central)
  const js = gunzipSync(Buffer.from(db.worker, 'base64')).toString()
  for (const t of records) assert.ok(!js.includes(t.frames))
  for (const term of ['results/integrated', 'fetch(', 'location.search', 'initial.json'])
    assert.ok(!js.includes(term))
  globalThis.self = globalThis
  globalThis.setInterval = () => {}
  runInThisContext(js)
  assert.equal(createHash('sha256').update(js).digest('hex'), evidence.worker)
  console.log('worker', evidence.worker)
}
boot()
globalThis.gc?.()
let epoch = 0,
  last,
  loaded = false
globalThis.postMessage = (m) => {
  last = m
}
function send(m) {
  last = null
  self.onmessage({ data: { ...m, epoch } })
  assert.ok(last && !last.error, last?.error)
  assert.equal(last.epoch, epoch)
  return last
}
async function ensureGraph() {
  if (loaded) return
  let count = 0
  const old = globalThis.postMessage
  await new Promise((resolve, reject) => {
    globalThis.postMessage = (m) => {
      try {
        if (m.cns === 'part') {
          assert.match(m.path, /^(nodes|part\d+)-[a-f0-9]+\.gz$/)
          const b = gunzipSync(readFileSync(new URL('../docs/cns/' + m.path, import.meta.url)))
          assert.equal(b.length, m.length)
          count++
          self.onmessage({
            data: { cns: 'bytes', id: m.id, data: b.buffer.slice(b.byteOffset, b.byteOffset + b.length) },
          })
        } else if (m.cns === 'ready') resolve()
        else if (m.cns === 'failed') reject(Error(m.error))
      } catch (e) {
        reject(e)
      }
    }
    self.onmessage({ data: { cns: 'begin' } })
  })
  globalThis.postMessage = old
  assert.equal(count, 16)
  loaded = true
}
// Reproduce the exact default thirsty run from the shipped worker. Compare
// physical observations independently of the UI guide text.
if (process.argv.includes('--solo')) {
  const [ref] = JSON.parse(readFileSync(new URL('../results/integrated/solo-default.json', import.meta.url)))
  assert.equal(ref.key, 'thirstSolo')
  epoch++
  let v = send({ reset: ref.key })
  const bins = [0, 0, 0]
  for (let step = 1; step <= 6000; step++) {
    v = send({ step: 1 })
    const f = v.frame,
      a = f.flies[0]
    assert.equal(f.ms, step * 10)
    f.food.forEach((p, i) => {
      if (Math.hypot(p.x - a.pose.x, p.y - a.pose.y) <= p.r + 3 && a.pose.z < 1) bins[i] += 10
    })
    if (step % 100 === 0) {
      const s = ref.seconds[step / 100 - 1]
      assert.deepEqual(
        [a.pose.x, a.pose.y, a.pose.z, a.body[1], a.food, a.water],
        [s.x, s.y, s.z, s.bodyWater, s.food, s.water],
      )
    }
  }
  assert.deepEqual(
    bins,
    ref.sites.map((q) => q.nearMs),
  )
  console.log('thirstSolo 6000 steps, 60 samples and dish occupancy matched', bins)
  process.exit(0)
}
let total = 0
for (const ref of records) {
  epoch++
  if (ref.rows.length > 1) await ensureGraph()
  let v = send({ reset: ref.key })
  assert.equal(sha(v.frame), ref.original)
  const hashes = [],
    digest = createHash('sha256')
  for (let i = 1; i <= ref.ticks; i++) {
    v = send({ step: 1 })
    assert.equal(v.cursor, i)
    digest.update(JSON.stringify(v.frame))
    hashes.push(sha(v.frame))
  }
  assert.equal(digest.digest('hex'), ref.frames, ref.key)
  assert.equal(sha(v.log), ref.log)
  const end = v.end
  v = send({ seek: 0 })
  assert.equal(v.cursor, Math.max(0, end - 1200))
  assert.equal(sha(v.frame), v.cursor ? hashes[v.cursor - 1] : ref.original)
  while (v.cursor < end) {
    v = send({ step: 1 })
    assert.equal(sha(v.frame), hashes[v.cursor - 1])
  }
  assert.equal(sha(v.log), ref.log)
  total += end
  console.log(epoch, ref.key, end)
  last = v = null
  globalThis.gc?.()
}
assert.equal(epoch, 51)
console.log('passed', epoch, total)
