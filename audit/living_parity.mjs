import { existsSync } from 'node:fs'
// Run in two separate processes. The first loads an explicitly selected
// checkout with the survival CLI's layout. The second executes only the
// packed Worker supplied in the HTML, with its own catalog and replay ring.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { runInThisContext } from 'node:vm'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const [mode] = args
const arg = (key, other = null) => (args.includes(key) ? args[args.indexOf(key) + 1] : other)
const direct = mode === 'raw',
  output = arg('--out')
assert.ok(
  (direct || mode === 'packed') && output,
  'raw --root DIR --out FILE, then packed --html FILE --ref FILE --out FILE',
)
const sceneId = arg('--scene', 'life')
const droplet = ['dropHalf', 'dropFruit', 'dropSmall', 'dropSip', 'dropTaste', 'dropWater', 'dropDry'].includes(
  sceneId,
)
const approach=['landLight','landShade','landStop'].includes(sceneId)
assert.ok(droplet || approach || ['life', 'loomFast', 'loom', 'loomStill'].includes(sceneId))
const over = arg('--steps', '12000')
const count = Number(over)
assert.ok(Number.isInteger(count) && count > 0)
const sha = (x) => createHash('sha256').update(x).digest('hex')
// A droplet placed on the sagittal plane has y = -offset = -0. Plain
// JSON.stringify loses its sign. Preserve it in both independent runs,
// including in the digest of frames which are not written out separately.
const signed = (_, value) => (Object.is(value, -0) ? JSON.rawJSON('-0') : value)
assert.ok(Object.is(JSON.parse(JSON.stringify(-0, signed)), -0))
const root = resolve(arg('--root', '.'))
const withContact=args.includes('--require-contact-state')||existsSync(resolve(root,'thirst_circuit/contact_readout.mjs'))
const withCompartments=args.includes('--require-compartments')||existsSync(resolve(root,'thirst_circuit/body_readout.mjs'))
const withAir=args.includes('--require-air-state')||existsSync(resolve(root,'thirst_circuit/air_readout.mjs'))
const withWater = args.includes('--require-water-state') || existsSync(resolve(root,'thirst_circuit/water_readout.mjs'))
const git = (...cmd) => execFileSync('git', ['-C', root, ...cmd], { encoding: 'utf8' }).trim()
const report = {
  mode,
  harnessSha: sha(readFileSync(new URL(import.meta.url))),
  sceneId,
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git(
    'status',
    '--porcelain',
    '--',
    'thirst_circuit',
    'integrated',
    'observe/community',
    'unified',
    'audit',
  ),
  steps: count,
  done: 0,
  complete: false,
  scope:
    (droplet
      ? 'Free droplet trial.'
      : sceneId === 'life'
        ? 'Matched normal release 1/1.'
        : 'Free-body disk comparison.') +
    ' Continuous 10 ms records include pose, hormone variables, actual transfers, absorption, left and right MN9 and walking rates. No episode is skipped.',
  series: [],
  seekChecks: 0,
  firstMeal: null,
  firstDrink: null,
  firstHydration: null,
  firstFlight: null,
  firstRecovery: null,
}
const save = () => {
  writeFileSync(output + '.part', JSON.stringify(report, signed, 2) + '\n')
  renameSync(output + '.part', output)
}
let advance, replay, read
let ref = null
if (direct) {
  const load = (file) => import(pathToFileURL(resolve(root, file)).href)
  if (!existsSync(resolve(root, 'thirst_circuit/peer_cord.mjs'))) await load('unified/native_node.mjs')
  const { scene } = await load('survival3/layout.mjs')
  const { CandidateRoom } = await load('thirst_circuit/candidate.mjs')
  const { diskLab } = await load('radial/disk.mjs')
  const cfg = droplet
    ? (await load('meniscus/scenes.mjs')).prepare(sceneId)
    : sceneId === 'life'
      ? scene(1, 1, 'normal')
      : diskLab({ rv: sceneId === 'loomFast' ? 20 : 40, still: sceneId === 'loomStill' })
  if(approach){
    const lab=diskLab({rv:20})
    const obj=diskLab({rv:40,el:0,light:sceneId==='landShade'?0:2}).disks[0]
    obj.x-=obj.v
    if(sceneId==='landStop')obj.stop=obj.x+.9*obj.v
    lab.disks.push(obj)
    Object.assign(cfg,lab)
  }
  const w = new CandidateRoom(cfg)
  const a = w.flies[0],
    b = a.brain,
    c = a.thirstCandidate.circuit
  const sorted = (name) =>
    [...c.g.byType.get(name)].sort((i, j) => c.g.nodes[i].side.localeCompare(c.g.nodes[j].side))
  const receptors=['L','R'].map(side=>c.g.byType.get('LB3a').filter(i=>c.g.nodes[i].side===side))
  const population=ids=>ids.reduce((sum,k)=>sum+c.v[k],0)/ids.length
  const base = sorted('MN9')
  const shaft = ['MN2Da', 'MN2Db', 'MN2V'].map(sorted)
  const mn2 = (j) => shaft.reduce((v, k) => v + c.v[k[j]], 0) / 3
  const pose=withAir?(await load('unified/skin_pose.mjs')).skinPose:null
  const sites=withAir?JSON.parse(readFileSync(resolve(root,'thirst_circuit/landing_ensemble.json'))).cells:[]
  let kicks=0,snapshot=null
  const air=()=>{
    const t=a.thirstCandidate, y=t.wingPower.descent.rate
    const peaks=['PS058','DNp07','DNp10','DNp47','DNg79','DNb05','IN12A001','IN12B018'].map(name=>Math.max(...sites.flatMap((v,i)=>v.type===name?[y[i]]:[])))
    const reach=[-Infinity,-Infinity]
    if(snapshot)for(const p of a.optics.camera.rig.pads)if(p.leg===0||p.leg===1){
      const x=(p.center.x-snapshot.x)*Math.cos(snapshot.yaw)+(p.center.y-snapshot.y)*Math.sin(snapshot.yaw)
      reach[p.leg]=Math.max(reach[p.leg],x)
    }
    const L=a.brain.legs, m=a.mech
    return [t.lplc4.spikes.count.reduce((x,y)=>x+y,0),...peaks,(L.extension[0]+L.extension[1])/2,
      snapshot?(reach[0]+reach[1])/2:null, Math.max(...b.wings.gfc),...m.tdt.activation,
      m.stance.impulse,kicks,a.thorax.air.total]
  }
  // Read the raw object graph independently of the two shipped render functions.
  const fibers=withCompartments?(await load('motor/connect.mjs')).types.ifm:[]
  const receptorSlots=[[0,1,5,7],[2,3,4,6]]
  if(withCompartments) {
    const t=JSON.parse(readFileSync(resolve(root,'thirst_circuit/wing_inhibition.json'))).terminals
    const r=JSON.parse(readFileSync(resolve(root,'thirst_circuit/wing_afferents.json'))).cells
    for(let k=0;k<2;k++)assert.deepEqual(receptorSlots[k], t.flatMap(([, ,j],i)=>r[j][3]===k?[i]:[]))
  }
  const hairs=withContact?JSON.parse(readFileSync(resolve(root,'motor/oral.json'))):null
  // Read from the tick and fluid ledger independently of the UI function.
  const brush=()=>{
    const now=w.ms>0&&a.alive
    const side=[0,0]
    if(now)for(let k=0;k<hairs.groups.bristle.length;k++)if(c.shafts.hz[k]>0)side[hairs.cells[hairs.groups.bristle[k]][2]-1]++
    const mean=(name,half)=>{
      const nodes=c.g.byType.get(name).filter(i=>!half||half===c.g.nodes[i].side)
      return nodes.reduce((s,i)=>s+c.v[i],0)/nodes.length
    }
    const mouth=now?a.jaw.last:null
    const j=mouth?.index??-1
    return [...side,...[0,1].map(k=>Number((mouth?.hit[k]??-1)>=0)),
      j>=0?a.stats.intakeBySource[j]-mouth.before:0, now?(a.intake??0)*.01*150:0,
      a.digest.volume*150,now?Math.max(...a.oral.pharynx):0,
      ...['GNG054','GNG252','GNG094','GNG108'].map(name=>mean(name)),
      mean('MN9'),.5*(mean('MN4a')+mean('MN4b')),mean('MN6'),mean('MN7','L'),mean('MN7','R'),b.mouth.open]
  }
  const readChemistry=()=>{
    const g=a.digest,cavity=g.cavity,v=cavity.tract,p=b.feeding,w=a.thermal.fluid
    const avg=xs=>xs.reduce((t,y)=>t+y,0)/xs.length
    const side=(arr,k)=>avg(receptorSlots[k].map(i=>arr[i]))
    const u=a.thirstCandidate.wingPower, z=u.wingInhibition,y=u.landingState
    const counts=[0,0]
    if(a.thorax.pulses)for(const word of b.wings.power.spikes){
      for(const [j,typ] of fibers.entries())counts[typ.startsWith('DLMn')?0:1]+=(word>>>j)&1
    }
    return {tractCells:[v.takenNL,g.volume*150,cavity.totalTransferredNL,v.enteredNL,v.directNL,v.emptiedNL,v.cropNL,
      v.cropWaterNL,w.gut-v.cropWaterNL,w.absorbed,w.overflow,v.ingestedNMol,v.absorbedNMol,v.p5Rate,
      avg(p.stn6),avg(p.in1),avg(p.cem),p.entry],
      wingCells:[avg(a.thorax.pads),avg(b.wings.moon),z.v[0],z.v[1],side(z.incoming,0),side(z.incoming,1),
        side(z.outgoing,0),side(z.outgoing,1),avg(b.environment.flight.upper),avg(b.wings.drive),
        (y.exposure[0]+y.exposure[1])/2,(y.baseline[2]+y.baseline[3])/2,(y.gain[0]+y.gain[1])/2,(y.gain[2]+y.gain[3])/2,
        counts[0],counts[1],a.body.stroke,a.thorax.force]}
  }
  read = () => ({
    ms: w.ms,
    x: a.x,
    y: a.y,
    z: a.z,
    yaw: a.yaw,
    leg: Array.from(b.legs.phase, Math.fround),
    energy: a.e,
    water: a.thermal.water,
    insulin: a.h.insulin,
    akh: a.h.akh,
    tyramine: a.h.tyramine,
    flights: a.thorax.air.total,
    muscle: [
      Math.max(...b.wings.gf),
      Math.max(...b.wings.long),
      a.thorax.pulses ?? 0,
      a.body.frequency ?? 0,
      a.thorax.force,
    ],
    support: a.mech.foot,
    suspended: Math.min(1, Math.max(0, 1 - a.mech.foot)),
    foodNL: a.stats.foodNL,
    waterNL: a.stats.waterNL,
    dishNL: w.food.map((f) => f.amount * 150),
    mouth: a.proboscis,
    cells: [
      b.legs.state[0],
      b.legs.state[1],
      c.gng458,
      c.bluebell,
      c.gustation.tarsal[0],
      c.gustation.tarsal[1],
      ...c.gustation.water,
      c.v[base[0]],
      c.v[base[1]],
      mn2(0),
      mn2(1),
      (c.gustation.deflection * 0.0873 * 180) / Math.PI,
      b.mouth.open,
      a.thermal.fluid.gut,
      a.thermal.fluid.absorbed,
      a.thermal.fluid.evaporated,
    ],
    ...(withWater ? {waterCells:[
      ...c.gustation.waterTerminals,c.gustation.internalShift,c.gustation.ppkGain,
      ...c.gustation.waterRelease,...receptors.map(population),
      a.digest.crop*150,a.thermal.fluid.pure,a.thermal.fluid.swallowed-a.thermal.fluid.pure,a.thermal.fluid.overflow
    ]}:{}),
    ...(withAir?{airCells:air(),t2:pose(a).t2}:{}),
    ...(withCompartments?readChemistry():{}),
    ...(withContact?{contactCells:brush(),lipPitch:pose(a).lipPitch}:{}),
  })
  advance=()=>{
    snapshot={x:a.x,y:a.y,yaw:a.yaw}
    w.step()
    if(withAir&&a.mech.stance.impulse>0)kicks++
  }
} else {
  ref = JSON.parse(readFileSync(arg('--ref')))
  assert.ok(ref.complete && ref.steps === count && !ref.gitDirty && ref.gitHead === report.gitHead)
  assert.equal(ref.harnessSha, report.harnessSha, 'Rebuild the raw reference with the identical harness')
  report.referenceCommit = ref.gitHead
  const html = readFileSync(arg('--html'), 'utf8')
  const bundle = JSON.parse(html.split('<script>window.assets=')[1].split('</script>')[0])
  const program = gunzipSync(Buffer.from(bundle.worker, 'base64')).toString()
  report.htmlSha = sha(html)
  report.workerSha = sha(program)
  assert.ok(bundle.integrated && !bundle.central)
  globalThis.self = globalThis
  globalThis.setInterval = () => {}
  let view = null
  globalThis.postMessage = (message) => {
    view = message
  }
  runInThisContext(program)
  const send = (m) => {
    view = null
    self.onmessage({ data: { ...m, epoch: 1 } })
    assert.ok(view && !view.error, view?.error)
  }
  assert.equal(ref.sceneId, sceneId)
  send({ reset: sceneId })
  advance = () => send({ step: 1 })
  read = () => {
    const f = view.frame,
      a = f.flies[0],
      p = a.pose
    return {
      ms: f.ms,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      leg: Array.from(p.leg.slice(0, 6)),
      energy: a.body[0],
      water: a.body[1],
      insulin: a.body[2],
      akh: a.body[3],
      tyramine: a.body[4],
      flights: a.air,
      muscle: [16, 17, 21, 22, 23].map((i) => a.flightCells[i]),
      support: a.flightCells[8],
      suspended: p.suspended,
      foodNL: a.food,
      waterNL: a.water,
      dishNL: f.food.map((q) => q.stock),
      mouth: p.hinge,
      cells: a.oralCells,
      ...(withWater?{waterCells:a.waterCells}:{}),
      ...(withAir?{airCells:a.airCells,t2:p.t2}:{}),
      ...(withCompartments?{tractCells:a.tractCells,wingCells:a.wingCells}:{}),
      ...(withContact?{contactCells:a.contactCells,lipPitch:p.lipPitch}:{}),
    }
  }
  replay = (previous, now) => {
    const n = view.cursor
    send({ step: -1 })
    assert.equal(view.cursor, n - 1)
    assert.deepEqual(read(), previous)
    send({ step: 1 })
    assert.equal(view.cursor, n)
    assert.deepEqual(read(), now)
    report.seekChecks++
  }
}
const h = createHash('sha256')
const beforeContact=createHash('sha256')
const previousPanel = createHash('sha256')
const sameController = createHash('sha256')
const seen = () => h.copy().digest('hex')
let previous = read()
report.initial = previous
if (ref) assert.deepEqual(previous, ref.initial)
for (let i = 1; i <= count; i++) {
  advance()
  const q = read()
  assert.equal(q.ms, 10 * i)
  assert.equal(q.cells.length, 17)
  if(withWater){
    assert.equal(q.waterCells.length,14)
    assert.ok(q.waterCells.every(Number.isFinite))
  }
  assert.ok(
    [
      ...q.cells,
      ...q.muscle,
      q.support,
      q.suspended,
      ...q.leg,
      q.x,
      q.y,
      q.z,
      q.yaw,
      q.energy,
      q.water,
      q.insulin,
      q.akh,
      q.tyramine,
      q.foodNL,
      q.waterNL,
    ].every(Number.isFinite),
  )
  if(withCompartments){
    const x=q.tractCells,y=q.wingCells
    assert.ok(x.length===18&&y.length===18&&x.every(Number.isFinite)&&y.every(Number.isFinite))
    assert.ok(Math.abs(x[1]+x[2]-x[0])<1e-5&&Math.abs(x[3]+x[4]-x[2])<1e-5)
    assert.ok(Math.abs(x[6]+x[5]-x[3])<1e-5&&Math.abs(x[7]+x[8]-q.cells[14])<1e-5)
    assert.ok(x[7]<=x[6]+1e-6&&x[8]>=-1e-6)
    assert.ok(y[4]>=y[6]&&y[5]>=y[7])
    assert.equal(y[17],q.muscle[4])
  }
  if(withContact){
    const {contactCells:tip,lipPitch,...prior}=q
    assert.ok(tip.length===18&&tip.every(Number.isFinite)&&lipPitch.length===2&&lipPitch.every(Number.isFinite))
    assert.ok(tip[0]>=0&&tip[0]<=23&&tip[1]>=0&&tip[1]<=17)
    assert.ok(!tip[4]||tip[2]||tip[3])
    assert.ok(Math.abs(tip[4]-q.tractCells[0]+previous.tractCells[0])<1e-7)
    assert.ok(Math.abs(tip[5]-q.tractCells[2]+previous.tractCells[2])<1e-7)
    assert.ok(Math.abs(tip[6]-previous.tractCells[1]-tip[4]+tip[5])<1e-7)
    beforeContact.update(JSON.stringify(prior,signed)+'\n')
  }
  h.update(JSON.stringify(q, signed) + '\n')
  if(withWater){
    const {airCells,t2,tractCells,wingCells,contactCells,lipPitch,...existing}=q
    if(withAir){
      assert.equal(airCells.length,17)
      assert.ok(airCells.every(Number.isFinite))
      assert.equal(airCells[16],q.flights)
      assert.ok(t2.length===8&&t2.every(Number.isFinite))
      sameController.update(JSON.stringify(existing,signed)+'\n')
    }
    const {waterCells, ...prior}=existing
    previousPanel.update(JSON.stringify(prior, signed)+'\n')
  }
  const meal = q.foodNL > 0 && report.firstMeal === null
  const drink = q.waterNL > 0 && report.firstDrink === null
  if (drink) report.firstDrink = q.ms
  if (q.cells[15] > 0 && q.water > report.initial.water) report.firstHydration ??= q.ms
  if (meal) report.firstMeal = q.ms
  if (q.flights > 0) report.firstFlight ??= q.ms
  if (q.foodNL > 0 && q.energy > report.initial.energy && q.water > report.initial.water && q.cells[15] > 0)
    report.firstRecovery ??= q.ms
  if (
    replay &&
    (meal ||
      drink ||
      q.ms === report.firstHydration ||
      q.ms === report.firstFlight ||
      i === 1 ||
      i % 1000 === 0 ||
      (sceneId !== 'life' && i % 25 === 0))
  )
    replay(previous, q)
  if (i % 100 === 0 || meal || drink || q.ms === report.firstHydration || i === count) {
    const digest = seen()
    const row = { ...q, digest }
    const compare = ref?.series[report.series.length]
    report.series.push(row)
    report.done = i
    if (i % 1000 === 0 || meal || drink || i === count) {
      save()
      console.log(mode, i, q.foodNL, q.waterNL, q.energy, q.water, q.cells[15], q.flights)
    }
    if (ref) {
      if (compare?.digest !== digest) save()
      assert.deepEqual(row, compare, 'Different trace or state at 10 ms step ' + i)
    }
  }
  previous = q
}
report.digest = seen()
if(withWater){
  report.priorFieldsDigest=previousPanel.digest('hex')
  if(ref)assert.equal(report.priorFieldsDigest,ref.priorFieldsDigest)
}
if(withContact)report.beforeContact=beforeContact.digest('hex')
if(withAir)report.previousReadouts=sameController.digest('hex')
report.complete = true
report.same = ref
  ? report.digest === ref.digest &&
    report.firstMeal === ref.firstMeal &&
    report.firstDrink === ref.firstDrink &&
    report.firstHydration === ref.firstHydration &&
    report.firstFlight === ref.firstFlight &&
    report.series.length === ref.series.length &&
    report.firstRecovery === ref.firstRecovery
  : null
report.recovered = report.firstRecovery !== null
save()
if (ref) assert.equal(report.same, true)
