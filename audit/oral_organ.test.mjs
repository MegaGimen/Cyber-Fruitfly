import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateRoom, UnifiedLocalCircuit, UNIFIED_G as g } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { OralFeedback } from '../motor/oral.mjs'
import oral from '../motor/oral.json' with { type: 'json' }
import db from '../thirst_circuit/restraint.json' with { type: 'json' }
import { sampleOralOrgan } from '../thirst_circuit/restraint.mjs'

test('All 44 projections respect the original sensory owner and individual body-ID lesions', () => {
  const c = new UnifiedLocalCircuit(), organ = new OralFeedback()
  for(const [group,links] of Object.entries(db.organ)) {
    const ph = group === 'pharynx'
    assert.equal(links.length,ph?41:3)
    assert.equal(links.reduce((s,x)=>s+x[3],0),ph?1971:7)
    for (const [slot,id,post,n,sign] of links) {
      assert.equal(oral.cells[oral.groups[group][slot]][0],id)
      organ[group][slot] = 0.5
      sampleOralOrgan(c,organ,{},null)
      assert.equal(c.restraintSensory[post],n * sign * .5)
      assert.ok(g.dendriticLoad[post] >= g.inSum[post]+n)
      sampleOralOrgan(c,organ,{},new Set([id]))
      assert.equal(c.restraintSensory[post],0)
      assert.equal(organ[group][slot],0.5)
      organ[group][slot] = 0
    }
  }
  sampleOralOrgan(c,null,{},null)
  assert.ok(c.restraintSensory.every(x=>!x))
})
test('The collateral cut preserves the independent pressure-to-MN11 path and the natural anterior input', () => {
  const c = new UnifiedLocalCircuit(),organ=new OralFeedback()
  const sample=()=>g.byType.get('GNG014').reduce((s,i)=>s+c.restraintSensory[i],0)
  organ.input({bolus:0.5,lipTouch:[0,0]}, {})
  const pressure = organ.pharynx[0]
  const direct=organ.compression
  assert.ok(direct>0 && pressure>0)
  sampleOralOrgan(c,organ,{},null)
  assert.ok(Math.abs(sample()-1971*pressure)<1e-9)
  sampleOralOrgan(c,organ,{noRestraintPharynx:true},null)
  assert.equal(sample(),0)
  assert.equal(organ.compression,direct)
  sampleOralOrgan(c,organ,{aPhM2a:true},null)
  assert.ok(Math.abs(sample()-(1971-832-745)*pressure)<1e-9)
  assert.equal(organ.compression,direct)
})
test('Unforced droplet contact supplies pressure to GNG014 after liquid enters the mouth', () => {
  const w=new CandidateRoom(prepare('dropHalf'))
  const a=w.flies[0], c=a.thirstCandidate.circuit
  let firstDraw=null, firstPressure=null, peak=0
  for(let k=0;k<95;k++){
    w.step()
    if(a.stats.intakeBySource.some(x=>x>0)) firstDraw??=w.ms
    if(a.oral.pharynx.some(x=>x>0)) firstPressure??=w.ms
    peak=Math.max(peak,...g.byType.get('GNG014').map(i=>c.v[i]))
  }
  assert.ok(firstDraw && firstPressure && firstDraw<=firstPressure)
  assert.ok(peak>0)
})
