// Verify the exact packed inline Worker shipped inside docs/index.html,
// including all presets boot (2 steps), live continuous neural readouts
// (no NaN, mode='rate', unified=true, local.active > 0), and RESTORED original
// dropSip > 0.3 nL regression threshold.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { runInThisContext } from 'node:vm'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { dirname } from 'node:path'
import assert from 'node:assert/strict'
import { presets } from '../integrated/room_catalog.mjs'

let gitHead = 'unknown'
let gitDirty = null
try {
  gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
  const st = execSync('git status --porcelain thirst_circuit/ observe/community/ audit/ package.json', {
    encoding: 'utf8',
  }).trim()
  gitDirty = st.length > 0
} catch {}

const source=process.argv.includes('--html')?process.argv[process.argv.indexOf('--html')+1]:new URL('../docs/index.html',import.meta.url)
const html = readFileSync(source, 'utf8')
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
let graphLoaded = false
let networkHandshake = null
globalThis.postMessage = (m) => {
  last = m
}
const send = (m) => {
  last = null
  self.onmessage({ data: { ...m, epoch } })
  assert.ok(last && !last.error, last?.error)
  return last
}
async function ensureGraph() {
  if (graphLoaded) return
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
        } else if (m.cns === 'ready') {
          networkHandshake = { ...m, shardCount: count }
          resolve()
        }
        else if (m.cns === 'failed') reject(Error(m.error))
      } catch (e) {
        reject(e)
      }
    }
    self.onmessage({ data: { cns: 'begin' } })
  })
  globalThis.postMessage = old
  // Archived deployments require all sixteen verified files. New
  // integrated workers must boot without even requesting a graph file.
  if (process.argv.includes('--require-local')) assert.equal(db.sensory, 'peripheral')
  if (db.sensory === undefined) {
    assert.equal(count, 16)
  } else {
    assert.equal(db.sensory, 'peripheral')
    assert.equal(count, 0)
    assert.equal(networkHandshake.source, 'peripheral')
    assert.equal(networkHandshake.downloaded, 0)
    assert.deepEqual(networkHandshake.stats, {
      cells: 1585, compartments: 4, edges: 87860, contacts: 879908,
      inputs: 1185, readouts: 448, extra: 224,
    })
  }
  graphLoaded = true
}

function contactFrame(f, key, previous) {
  const q=f.contactCells
  if (!q&&!process.argv.includes('--require-contact-state'))return
  assert.ok(q?.length===18&&q.every(Number.isFinite),'touch panel '+key)
  assert.ok(q[0]>=0&&q[0]<=23&&q[1]>=0&&q[1]<=17&&Number.isInteger(q[0])&&Number.isInteger(q[1]))
  assert.ok([0,1].includes(q[2])&&[0,1].includes(q[3]))
  assert.ok(q[4]>=0&&q[5]>=0&&(!q[4]||q[2]||q[3]),'real draw '+key)
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,'contact '+key+' '+a+' vs '+b)
  near(q[6],f.tractCells[1])
  near(q[12],.5*(f.oralCells[8]+f.oralCells[9]))
  near(q[17],f.oralCells[13])
  if(previous){
    near(q[4],f.tractCells[0]-previous[0])
    near(q[5],f.tractCells[2]-previous[2])
    near(q[6],previous[1]+q[4]-q[5])
  }
}

// 1. Verify all previous presets and all matched living conditions boot (2 steps) inside the packed Worker
let bootCount = 0
let frameChecks = 0
for (const [key, , cfg] of presets) {
  if ((cfg?.flies?.length ?? 1) > 1) await ensureGraph()
  epoch++
  send({ reset: key })
  const v = send({ step: 2 })
  for (const f of v.frame.flies) {
    assert.ok(Number.isFinite(f.pose.x) && Number.isFinite(f.pose.y) && Number.isFinite(f.pose.z), `non-finite pose in ${key}`)
    assert.ok(f.flightCells?.length===24 && f.flightCells.every(Number.isFinite), 'leg and flight readouts '+key)
    if(process.argv.includes('--require-air-state')||f.airCells!==undefined){
      assert.ok(f.airCells?.length===17&&f.airCells.every(Number.isFinite),'flight state '+key)
      assert.ok(f.airCells[14]>=0&&Number.isInteger(f.airCells[15])&&f.airCells[16]===f.air,'ground impulse '+key)
    }
    if(process.argv.includes('--require-compartments') || f.tractCells!==undefined || f.wingCells!==undefined) {
      const a=f.tractCells,b=f.wingCells
      for (const row of [a,b])assert.ok(row?.length===18&&row.every(Number.isFinite),'regional readouts '+key)
      const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,'inconsistent compartments '+key+' '+x+' vs '+y)
      close(a[0],a[1]+a[2])
      close(a[2],a[3]+a[4])
      close(a[6],a[3]-a[5])
      close(a[6],f.waterCells[10])
      close(a[7]+a[8],f.oralCells[14])
      close(a[9],f.oralCells[15])
      close(a[10],f.waterCells[13])
      assert.ok(a[7]<=a[6]+1e-7&&a[12]<=a[11]+1e-7&&a[8]>=-1e-7)
      assert.ok(b[6]<=b[4]+1e-10&&b[7]<=b[5]+1e-10)
      assert.ok(Number.isInteger(b[14])&&Number.isInteger(b[15]))
      close(b[17],f.flightCells[23])
    }
    contactFrame(f,key)
    if (process.argv.includes('--require-dsk')) {
      assert.ok(f.body?.length===13 && f.body[12]>=0 && f.body[12]<=1,'DSK readout '+key)
      assert.ok(f.dskCells?.length===6 && f.dskCells.every(Number.isFinite),'individual DSK cells '+key)
    }
    if(f.pose.sex==='M'){
      if(db.sensory==='peripheral'){
        assert.ok(f.peripheralOnly,'embedded neural preparation '+key)
        if(f.feedback)for(const group of ['LgLG2','WG1','AN05B102d','ANXXX151','LHAV4a4','DA1_lPN','v2LN36','VA1v_adPN'])assert.ok(Number.isFinite(f.feedback.counts?.[group]),'unmapped input '+key+' '+group)
      }
      assert.ok(f.court?.length===31 && f.court.every(Number.isFinite),'courtship readouts '+key)
      assert.ok(f.displayCells?.length===15 && f.displayCells.every(Number.isFinite),'display readouts '+key)
    }
    if (process.argv.includes('--require-water-state') || f.waterCells !== undefined) {
      assert.ok(f.waterCells?.length===14 && f.waterCells.every(Number.isFinite),'osmotic readouts '+key)
      assert.ok(f.waterCells[5]>=1,'positive terminal gain '+key)
    }
    assert.ok(f.oralCells?.length===17 && f.oralCells.every(Number.isFinite),'oral and fluid readouts '+key)
    frameChecks++
    assert.ok(f.local?.mode === 'rate' && f.local?.unified === true, `expected unified rate mode in ${key}`)
  }
  bootCount++
  globalThis.gc?.()
}
console.log(`[worker] all ${bootCount}/${presets.length} presets booted OK (unified rate mode)`)

// 2. Detailed multi-second checks on key scenarios (original dropSip > 0.3 nL preserved!)
const checks = [
  ['pool', 1000],
  ['dropSip', 1000],
  ['dropHalf', 1000],
  ['thirstSolo', 600],
  ['screen', 500],
  ['lay', 1000],
  ['dustHead', 120],
  ['dustBack', 120],
  ['dustMixed', 120],
]
const rows = []
const failures = []
for (const [key, steps] of checks) {
  epoch++
  let v = send({ reset: key })
  let maxLocalActive = 0
  let maxMN9Rate = 0
  let sweepFrames = 0
  let previousTract=v.frame.flies[0]?.tractCells
  for (let i = 0; i < steps; i++) {
    v = send({ step: 1 })
    const f = v.frame.flies[0]
    contactFrame(f,key,previousTract)
    previousTract=f.tractCells
    if ((f.local?.active ?? 0) > maxLocalActive) maxLocalActive = f.local.active
    if (key.startsWith('dust')) {
      assert.ok(f.maintenance?.length === 15 && f.maintenance.every(Number.isFinite))
      if (v.frame.ms < 500) assert.ok(f.maintenance.slice(0,3).every(x=>x===0))
      if (f.pose.wipe) {
        assert.ok(f.pose.wipe.target.length === 42 && f.pose.wipe.target.every(Number.isFinite))
        assert.ok(f.pose.notumDust && Number.isFinite(f.pose.debris))
        sweepFrames++
      }
    }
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
  if (key.startsWith('dust')) {
    row.sweepFrames = sweepFrames
    row.removed = a.maintenance.slice(-2)
    if (!sweepFrames || (key !== 'dustBack' && !row.removed[0]) || (key !== 'dustHead' && !row.removed[1]))
      failures.push(key+' missing sweep or physical removal')
  }
  rows.push(row)
  console.log('[worker]', JSON.stringify(row))
  if (key === 'pool') {
    if (!(row.waterNL > 30)) failures.push(`pool waterNL=${row.waterNL} <= 30`)
    if (!(row.maxLocalActive > 10)) failures.push(`pool maxLocalActive=${row.maxLocalActive} <= 10`)
    if (!(row.maxMN9Rate > 0.5)) failures.push(`pool maxMN9Rate=${row.maxMN9Rate} <= 0.5`)
  }
  // Restored original dropSip > 0.3 nL regression threshold (never lowered!)
  if (key === 'dropSip' && !(row.waterNL > 0.3)) {
    failures.push(`dropSip waterNL=${row.waterNL} <= 0.3 (original regression threshold)`)
  }
  if (key === 'dropHalf') {
    if (!(row.foodNL > 1.0)) failures.push(`dropHalf foodNL=${row.foodNL} <= 1.0`)
    if (!(row.maxLocalActive > 10)) failures.push(`dropHalf maxLocalActive=${row.maxLocalActive} <= 10`)
    if (!(row.maxMN9Rate > 0.5)) failures.push(`dropHalf maxMN9Rate=${row.maxMN9Rate} <= 0.5`)
  }
  globalThis.gc?.()
}

const ok = failures.length === 0
const report = {
  gitHead,
  gitDirty,
  timestamp: new Date().toISOString(),
  htmlSha,
  workerSha,
  networkHandshake,
  htmlBytes: html.length,
  workerBytes: js.length,
  frameChecks,
  bootCount,
  rows,
  failures,
  ok,
}
const outIdx = process.argv.indexOf('--out')
if (outIdx >= 0 && process.argv[outIdx + 1]) {
  const outPath = process.argv[outIdx + 1]
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
  console.log('WROTE:', outPath)
}
if (!ok) {
  console.error('PACKED WORKER VERIFICATION FAILED:', failures)
  process.exitCode = 1
} else {
  console.log('PACKED WORKER VERIFIED OK', { htmlSha: htmlSha.slice(0, 12), workerSha: workerSha.slice(0, 12) })
}
