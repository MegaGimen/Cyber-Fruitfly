import test from 'node:test'
import assert from 'node:assert/strict'
import {tasteState,transduce,adaptationAt,sustainedAdaptationAt} from '../thirst_circuit/gustation.mjs'
import short from '../sap/rates.json' with {type:'json'}
import long from '../thirst_circuit/sustained_taste.json' with {type:'json'}

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12, [a,b].join(' vs '))
test('All original bins and the later L4 bins are respected in the same units',()=>{
  for(const [i,mm] of [100,500].entries()) {
    const train=short.phasic[i]
    for(let j=0;j<train.length;j++)close(sustainedAdaptationAt(mm,j+.5),train[j]/train[0])
  }
  assert.deepEqual(long.rows.map(x=>x.startS),[0,10,30,50])
  for(const x of long.rows)close(sustainedAdaptationAt(500,x.startS+.5),x.hz/long.rows[0].hz)
  assert.ok(sustainedAdaptationAt(500,50.5)>sustainedAdaptationAt(500,30.5))
  close(sustainedAdaptationAt(500,50.5),sustainedAdaptationAt(500,28000))
  for(const t of [0,.05,.5,6.5,7,8,10,16,29,50,65,1299]){
    close(sustainedAdaptationAt(100,t),adaptationAt(100,t))
    close(sustainedAdaptationAt(500,t),sustainedAdaptationAt(1000,t))
    close(sustainedAdaptationAt(Math.sqrt(100*500),t),(sustainedAdaptationAt(100,t)+sustainedAdaptationAt(500,t))/2)
  }
})
function sustainedTrial(cut) {
  const q=tasteState()
  const s={distalMM:[500,0,100,0,0,0],fourthMM:[0,500,0,100,0,0],sweetLips:[0,1],sweetLipsMM:[0,500],waterLips:[1,0]}
  const rows=[]
  for(let j=0;j<=5050;j++){
    transduce(q,s,cut,1,.01,.5,.5)
    if(j===0||j===649||j===1050||j===3050||j===5050)
      rows.push([q.tarsal[0],q.segments[1],q.sweet[1],q.tarsal[2],q.segments[3],q.water[0]])
  }
  s.distalMM[0]=s.fourthMM[1]=s.sweetLips[1]=0
  for(let i=0;i<24000;i++)transduce(q,s,cut,1,.01,.5,.5)
  assert.deepEqual([q.tarsal[0],q.segments[1],q.sweet[1]], [0,0,0])
  s.distalMM[0]=s.fourthMM[1]=500
  s.sweetLips[1]=1
  transduce(q,s,cut,1,.01,.5,.5)
  assert.deepEqual([q.tarsal[0],q.segments[1],q.sweet[1]],rows[0].slice(0,3))
  return rows
}
test('Contact memory is local to a receptor, reversible and separable by organ',()=>{
  const v=sustainedTrial({}), old=sustainedTrial({shortL4:true})
  const legs=sustainedTrial({shortTarsal:true}), lips=sustainedTrial({shortLabellar:true})
  const off=sustainedTrial({legAdaptation:true,lipAdaptation:true})
  assert.deepEqual(v.slice(0,2),old.slice(0,2))
  for(let j=2;j<v.length;j++) {
    for(let i=0;i<3;i++) {
      assert.ok(v[j][i]<old[j][i])
      assert.equal(off[j][i],off[0][i])
      assert.equal(legs[j][i],i===2?v[j][i]:old[j][i])
      assert.equal(lips[j][i],i===2?old[j][i]:v[j][i])
    }
    assert.deepEqual(v[j].slice(3),old[j].slice(3))
    assert.equal(v[j][5],1)
  }
  assert.deepEqual(v,sustainedTrial({}))
})
