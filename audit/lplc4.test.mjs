import test from 'node:test'
import assert from 'node:assert/strict'
import {anatomy} from '../radial/motion.mjs'
import {newLaminaState,readLamina} from '../thirst_circuit/frontal_vision.mjs'
import {freshVisual,sampleMotion} from '../thirst_circuit/retinal_motion.mjs'
import {lplcState,advanceLPLC4,writeLPLC4} from '../thirst_circuit/lplc4.mjs'
import {newPackets,deliver} from '../thirst_circuit/court_events.mjs'
import {plpState,plpInput,plpLaunch,plpMiddle} from '../thirst_circuit/plp_pair.mjs'
import {CandidateRoom} from '../thirst_circuit/candidate.mjs'
import {prepare} from '../integrated/room_catalog.mjs'
import pair from '../thirst_circuit/plp_pair.json' with {type:'json'}
import drive from '../thirst_circuit/court_inputs.json' with {type:'json'}
import flight from '../thirst_circuit/recruitment.json' with {type:'json'}
import sensors from '../thirst_circuit/lplc4_fields.json' with {type:'json'}
import frontal from '../thirst_circuit/frontal_fields.json' with {type:'json'}
import projection from '../motor/projections.json' with {type:'json'}
test('All 97 LPLC4 cells read the same facets and feed the original individually registered axons',()=>{
  assert.equal(pair.optic.length,97)
  assert.equal(new Set(pair.optic.map(q=>q[3])).size,97)
  for(const [i,id,count,slot]of pair.optic){
    assert.equal(projection.groups.loom[slot],i)
    assert.equal(projection.cells[i][0],id)
    assert.equal(projection.cells[i][1],'LPLC4')
    assert.ok(count>0)
  }
  assert.equal(pair.recurrent.reduce((s,x)=>s+x[2],0),5599)
  for(let h=0;h<2;h++)assert.deepEqual(sensors.eyes[h].sources,frontal.eyes[h].sources)
  const dest=new Float64Array(projection.groups.loom.length).fill(.37)
  writeLPLC4(lplcState(false),dest,{})
  for(const [k,id] of projection.groups.loom.entries())
    assert.equal(dest[k],projection.cells[id][1]==='LPLC4'?0:.37)
})
test('A real luminance transition reaches LPLC4 through the lamina, with no drive from an expansion label',()=>{
  const run=(cut={})=>{
    const r=freshVisual(),q=lplcState(false),pixels=new Float64Array(anatomy.left.length)
    const a={thirstCandidate:{objectMotion:r,lplc4:q},optics:{camera:{pixels}}}
    let pre=0,peak=0
    for(let t=0;t<57;t++){
      pixels.fill(t<25?.03:.98)
      advanceLPLC4(a,cut,null)
      sampleMotion(r,pixels,cut)
      if(t<25)pre=Math.max(pre,...q.input.map(Math.abs))
      peak=Math.max(peak,...q.input.map(Math.abs))
    }
    return {pre,peak,total:q.spikes.total}
  }
  const before=run()
  assert.equal(before.pre,0)
  assert.ok(before.peak>0&&before.total.some(x=>x>0))
  assert.equal(run({blind:true}).peak,0)
  assert.equal(run({L1:true,L2:true,L3:true}).peak,0)
  assert.ok(run({LPLC4:true}).total.every(x=>x===0))
  assert.deepEqual(before,run())
})
test('PLP092 shares launch slot 80, keeps slot 83, and sends its exact two previously missing axons',()=>{
  assert.equal(flight.local[plpLaunch],802)
  assert.equal(drive.groups.middle[plpMiddle],1525)
  assert.equal(pair.receiving[0].loom,433)
  assert.equal(pair.receiving[1].loom,504)
  const q=plpState()
  q.enabled=true
  const src=new Float64Array(drive.groups.middle.length)
  src[plpMiddle]=.5
  plpInput(q,'middle',src)
  assert.deepEqual([...q.input],[13,0])
  assert.deepEqual(pair.output,[[69,95],[74,76]])
  q.spikes.count[0]=1
  q.spikes.time[0]=94
  const z=newPackets()
  deliver(z,{convergence:{plp:q}},{})
  assert.deepEqual([...z.remaining],[69,95])
  q.spikes.count[0]=0
  deliver(z,{convergence:{plp:q}},{})
  assert.deepEqual(z.arrivals.map(x=>x[12]),[69,95])
  assert.deepEqual([...z.arrived],[69,95])
  assert.deepEqual([...z.remaining],[0,0])
})
test('LPLC4 reaches flight in both sexes. The same PLP092 signal reaches launch and courtship',()=>{
  const w=new CandidateRoom(prepare('orchard'))
  for(let tick=1;tick<=18;tick++){
    w.step()
    for(const a of w.flies){
      const t=a.thirstCandidate
      assert.equal(t.lplc4.steps,tick)
      assert.equal(t.lplc4.receptor===null,!!t.court)
      for(const [j,[,,,slot]] of pair.optic.entries())
        assert.equal(a.brain.wings.expanding[slot],t.lplc4.rate[j])
      if(t.court){
        const q=t.court.convergence.plp
        assert.equal(t.launch.rate[plpLaunch],q.rate)
        assert.equal(q.steps,tick)
        assert.ok(Number.isFinite(q.input[0]+q.input[1]))
      }
    }
  }
})

test('Both gray-to-extreme flashes use the original recording units without changing steady luminance',()=>{
 const gray=new Float64Array(anatomy.left.length).fill(.5)
 for(const end of [0,1]){
   const image=new Float64Array(gray.length).fill(end)
   const ref=newLaminaState(), live=newLaminaState()
   readLamina(live,gray,gray,true)
   assert.ok(live.prev.every(x=>!x))
   readLamina(live,image,gray,true)
   readLamina(ref,image,gray,true,{rawLuminance:true})
   assert.ok(live.prev.every(x=>x===2*end-1))
   assert.ok(ref.prev.every((x,i)=>2*x===live.prev[i]))
 }
})
