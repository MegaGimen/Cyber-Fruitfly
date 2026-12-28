import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateObservation, CandidateRoom, UNIFIED_G as g } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { tasteState, transduce } from '../thirst_circuit/gustation.mjs'
import { stepSulfakinin,newSulfakinin,validateSulfakinin,prolegFraction,lipFraction,excess } from '../thirst_circuit/sulfakinin.mjs'
import data from '../thirst_circuit/sulfakinin.json' with {type:'json'}
import evidence from './dsk_measurement.json' with {type:'json'}
const close=(a,b,tol=1e-12)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const hashIds = index=>data.sites[index][1]
test('Only the two verified MP1B neurons, four MP3 neurons and registered receptor groups are used',()=>{
  validateSulfakinin(g)
  assert.equal(data.archive,evidence.sha256)
  assert.deepEqual(data.sites.map(x=>x[1]),[10504,10724,12353,12522,12691,12791])
  assert.deepEqual(prolegFraction,[8/11,8/9])
  assert.deepEqual(lipFraction,[5/17,5/17])
  const keys=new Set(), totals=new Float64Array(6)
  for(const links of Object.values(data.edges))for(const [,post,n,id] of links){
    assert.ok(!keys.has(id+'/'+post))
    keys.add(id+'/'+post)
    totals[post]+=n
  }
  assert.equal(keys.size,1203)
  for(let i=0;i<6;i++){
    assert.equal(totals[i],data.sites[i][5])
    assert.ok(totals[i]<=data.sites[i][4])
  }
  assert.equal(data.edges.peptide.filter(r=>r[0]>=2&&r[1]<2).reduce((s,v)=>s+v[2],0),139)
  assert.ok(data.edges['court.pc'].some(r=>r[1]<2))
})
test('Sustained nutritional reference and reversible cell cuts alter peptide release with the prespecified time scales',()=>{
  for(const minutes of [30,90]){
    const p = newSulfakinin(0)
    const a={h:{},endocrine:{glucose:1},thirstCandidate:{sulfakinin:p}}
    const cut={dskInputs:true,longDskExposure:minutes===90}
    // Constant exposure for a known duration is an isolated assay only.
    stepSulfakinin(a,cut,60*minutes)
    close(p.v[0],excess)
    close(p.v[1],excess)
    close(a.h.dsk,1-1/Math.E)
    stepSulfakinin(a,{...cut,bodyIds:[hashIds(0),hashIds(1)]},60*minutes)
    close(p.v[0],0)
    close(p.v[1],0)
    close(a.h.dsk,(1-1/Math.E)/Math.E)
    stepSulfakinin(a,cut,60*minutes)
    close(p.v[1],excess)
    const pool=a.h.dsk
    stepSulfakinin(a,{...cut,noDskRelease:true},60*minutes)
    close(p.v[0],excess)
    close(a.h.dsk,pool/Math.E)
    stepSulfakinin(a,{...cut,dskMetabolic:true},60*minutes)
    close(p.v[0],0)
  }
})
function tip(dsk,dopamine,insulin,cut={},mm=100){
  const q=tasteState()
  const s={distalMM:Array(6).fill(mm),fourthMM:Array(6).fill(mm),
    sweetLips:[1,1],sweetLipsMM:[mm,mm],waterPads:[0.88,0.64],waterLips:[0.16,0.92]}
  transduce(q,s,cut,1,0.01,dopamine,insulin,dsk)
  return q
}
test('Both whole-labellum calibration endpoints survive. T2, T3, water and taste adaptation are unaffected by the receptor channel',()=>{
  for(const mm of [0,10,100,1000]){
    for(const [dsk,dopamine,insulin] of [[0,1,0],[1,0,1]]){
      const old=tip(undefined,dopamine,insulin,{},mm)
      const ref=tip(dsk,dopamine,insulin,{},mm)
      close(ref.sweet[0],old.sweet[0])
      close(ref.sweet[1],old.sweet[1])
      assert.deepEqual(old.water,ref.water)
      assert.deepEqual(old.adapt,ref.adapt)
      assert.deepEqual(old.tarsal.slice(2),ref.tarsal.slice(2))
      assert.deepEqual(old.segments.slice(2,6),ref.segments.slice(2,6))
      assert.deepEqual(old.segments.slice(8),ref.segments.slice(8))
    }
  }
  const zero=tip(0,0,0),stim=tip(1,0,0),no=tip(1,0,0,{dskReceptors:true})
  assert.deepEqual(no.sweet,zero.sweet)
  assert.deepEqual(no.tarsal,zero.tarsal)
  const ratio=evidence.panel7G.lightOverStarved
  for(let j=0;j<2;j++){
    close(stim.tarsal[j]/zero.tarsal[j],1-(1-ratio)*prolegFraction[j])
    close(stim.sweet[j]/zero.sweet[j],1-(1-ratio)*lipFraction[j])
  }
})
test('The same live cells own both projections and respond to input current, never a duplicate membrane',()=>{
  const w=new CandidateRoom(prepare('orchard'))
  const a=w.flies.find(x=>x.sex==='M'),t=a.thirstCandidate,p=t.sulfakinin
  const [leg,right]=data.shared.leg, [display,left]=data.shared.display
  for(let k=0;k<12;k++){
    w.step()
    assert.equal(p.steps,k+1)
    assert.equal(p.cycles,k+1)
    assert.equal(a.h.dsk,p.pool)
    assert.equal(a.brain.legs.touchIN[leg],p.v[right])
    assert.equal(t.court.display.convergence[display],p.v[left])
  }
  t.court.pc.fill(.53)
  const hold=structuredClone(p)
  stepSulfakinin(a,{},.01)
  const q=p.charge.slice()
  Object.assign(p,structuredClone(hold))
  stepSulfakinin(a,{dskFrom:'court.pc'},.01)
  const expected=new Float64Array(6)
  for(const [,k,n,,,sgn] of data.edges['court.pc'])expected[k]+=.53*n*sgn
  for(let i=0;i<6;i++)close(q[i]-p.charge[i],expected[i],1e-8)
  assert.ok(expected.some(x=>x!==0))
})
test('Actual frames expose the slow hormone separately from fast neural activity',()=>{
  const obs = new CandidateObservation('life')
  for(let k=0;k<6;k++)obs.w.step()
  obs.captureSignals()
  const a=obs.w.flies[0],f=obs.frame.flies[0]
  assert.equal(f.body.length,13)
  assert.equal(f.body[12],a.h.dsk)
  assert.deepEqual(f.dskCells,[...a.thirstCandidate.sulfakinin.v])
  for(const [idx] of data.sites){
    const seen=f.local.dots.filter(x=>(x&262143)===idx).length
    assert.ok(seen<=1,idx+' appears '+seen+' times')
  }
})
