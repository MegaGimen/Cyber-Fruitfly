import assert from 'node:assert/strict'
import test from 'node:test'
import {CandidateRoom} from '../thirst_circuit/candidate.mjs'
import {prepare} from '../integrated/room_catalog.mjs'
import {mealNL,pumpVolume} from '../endocrine/hydration.mjs'
import {ingest,oralSenses} from '../endocrine/feeding.mjs'
import {chamberNL,conductance,liquidViscosity,massFraction,pumpLiquid} from '../thirst_circuit/cibarium.mjs'
import control from './cibarium_reference.json' with {type:'json'}
import fit from '../thirst_circuit/cibarium.json' with {type:'json'}
const close=(a,b,tol=2e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
test('Calibrated swept volume differs from chamber volume. Only frequency and stroke were fitted',()=>{
  const c=fit.fitted
  close(chamberNL*c.stroke,control.main.strokeNL.estimate,1e-9)
  assert.ok(Math.abs(c.hz-control.main.frequencyHz.estimate)<control.main.frequencyHz.readingRange)
  assert.ok(Math.abs(c.predictedRate-control.main.intakeNLs.estimate)<control.main.intakeNLs.readingRange)
  assert.ok(Math.abs(c.fillMS-control.supplement.fillMS.estimate)<1000/60)
  assert.ok(Math.abs(c.closureMS-control.supplement.emptyMS.estimate)<1000/60)
  assert.ok(c.trough<fit.prior.trough&&conductance>0)
})
test('Viscosity interpolates the temperature and sucrose table without relying on food labels',()=>{
  close(liquidViscosity(20,0),1.002)
  close(liquidViscosity(25,.3),2.735)
  close(liquidViscosity(30,.2),1.493)
  close(massFraction(1-.00062*342.3),342.3/(342.3+787.774))
  for(let j=10;j<40;j++)for(const m of [0,.1,.2,.3]) {
    assert.ok(liquidViscosity(j,m)>liquidViscosity(j+1,m))
    assert.ok(liquidViscosity(j,m)<liquidViscosity(j,m+.1))
  }
})
// Keep the entire historical equality control. Repeat all 700 mixed
// steps with the new branch split and reconcile the sole changed stock.
for (const partitioned of [false,true]) test('At prior scale transfers match through 700 mixed steps, partitioned='+partitioned,()=>{
  const legacy=new CandidateRoom(prepare('life'),{cut:{oldCibarium:true}})
  const active=new CandidateRoom(prepare('life'),{cut:{fixedViscosity:true,unpartitioned:!partitioned}})
  const x=legacy.flies[0], y=active.flies[0]
  assert.equal(x.digest.cavity,undefined)
  const shape=y.digest.cavity
  shape.chamberNL=pumpVolume*mealNL
  shape.conductance=1
  const stock=()=>[{amount:4,pure:true,waterFraction:1,protein:0,sweetness:0,nutrition:0},
    {amount:3,pure:false,waterFraction:.787774,protein:.17,sweetness:.8,nutrition:.41}]
  const left=stock(),right=stock()
  const first=y.foodIntake
  for(let j=0;j<700;j++){
    for(const a of [x,y]){
      const s=a.stimulus, pump=a.brain.feeding
      s.lipTouch=[1,1]
      s.oral=a.oral
      s.waterLips=[0,0]
      oralSenses(a,s)
      a.oral.input(s,{})
      const power=j%131>94?0:.79
      pump.update(s,power,{})
      const u={hinge:power,labL:power,labR:.98*power}
      pump.write(u)
      a.command=u
    }
    const j0=j%129>107?-1:Math.floor(j/32)%2
    ingest(x,left[j0])
    pumpLiquid(active,y,right[j0])
    assert.equal(x.digest.sips,y.digest.sips)
    for (const k of Object.keys(x.digest)){
      if (partitioned && k==='crop'){
        const t=shape.tract
        close(x.digest[k]*mealNL, y.digest[k]*mealNL+t.directNL)
        close(y.digest[k]*mealNL,t.cropNL)
        close(t.enteredNL,t.cropNL)
        assert.equal(t.emptiedNL,0) // No thermal step in this bench preparation
      }else assert.equal(x.digest[k],y.digest[k],k+' @'+j)
    }
    assert.equal(x.foodIntake,y.foodIntake)
    assert.equal(x.gut,y.gut)
    assert.equal(x.intake,y.intake)
    assert.deepEqual(x.thermal.fluid,y.thermal.fluid)
    assert.deepEqual(x.reserves,y.reserves)
    assert.deepEqual(left,right)
  }
  assert.ok(y.digest.sips>10&&y.foodIntake>first)
  if(partitioned)assert.ok(shape.tract.directNL>0&&shape.tract.enteredNL>0)
  else assert.equal(shape.tract,undefined)
  close(shape.totalTransferredNL,(y.foodIntake-first)*mealNL)
})
test('A real inlet is necessary and removal of the compression signal prevents swallowing',()=>{
  const run=(cut)=>{
    const w=new CandidateRoom(prepare('pool'),{cut})
    for(let k=0;k<70;k++)w.step()
    const a=w.flies[0]
    close(a.stats.intakeBySource.reduce((s,v)=>s+v,0),a.foodIntake*mealNL+a.digest.volume*mealNL,1e-6)
    assert.ok(a.digest.cavity.peakNL<=chamberNL+1e-12)
    return [a.stats.waterNL,a.digest.cavity.totalTransferredNL,a.digest.sips]
  }
  const live=run({})
  assert.ok(live.every(x=>x>0))
  assert.deepEqual(run({MN11:true}),[0,0,0])
  assert.deepEqual(run({MN12:true}),[0,0,0])
  assert.deepEqual(run({ppk28:true}),[0,0,0])
  assert.deepEqual(run({}),live)
})
test('Legacy and calibrated pharyngeal sensors keep distinct live reservoirs across restoration',async()=>{
  const {saveCandidate,restoreCandidate}=await import('../thirst_circuit/checkpoint.mjs')
  const {Aqueous}=await import('../visceral/path.mjs')
  const make=()=>({w:new CandidateRoom(prepare('pool'))})
  const fresh=make()
  const control=new CandidateRoom(prepare('pool'),{cut:{oldCibarium:true}}).flies[0]
  assert.equal(control.brain.feeding.aqueous.sample,Aqueous.prototype.sample)
  const restored=restoreCandidate(saveCandidate(fresh,'calibrated-probe'),make,'calibrated-probe')
  for(const {w} of [fresh,restored]){
    const a=w.flies[0],q=a.digest,r=a.brain.feeding.aqueous
    assert.ok(q.cavity)
    assert.equal(r.digest,q)
    assert.notEqual(r.sample,Aqueous.prototype.sample)
    const original=r.signal
    try{
      r.signal=x=>x
      for(const s of [0,.25,.75,1]){
        q.pureNL=s*q.cavity.chamberNL
        close(r.sample({}),s,1e-15)
      }
    }finally{
      q.pureNL=0
      r.signal=original
    }
  }
})
