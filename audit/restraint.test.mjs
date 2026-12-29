import {oralMotifBase,oralMotifEnd} from '../thirst_circuit/oral_motifs.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateRoom, UNIFIED_G as g } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { compressionInput, dsogTone, extensionInput, restraintEnd } from '../thirst_circuit/restraint.mjs'
import { returnEnd } from '../thirst_circuit/oral_returns.mjs'
import data from '../thirst_circuit/restraint.json' with { type: 'json' }
import oral from '../motor/oral.json' with { type: 'json' }
import { OralFeedback } from '../motor/oral.mjs'
import engagement from '../thirst_circuit/engagement.json' with { type: 'json' }

test('DSOG1 uses the four matched cells and 11 independently thresholded two-hop partners', () => {
  assert.equal(data.base, returnEnd)
  assert.equal(data.nodes.length, 13)
  assert.equal(oralMotifBase,restraintEnd)
  assert.equal(g.n,oralMotifEnd)
  assert.equal(new Set(g.nodes.map(x => x.bodyId)).size, g.n)
  assert.deepEqual(data.dsog.map(i => g.nodes[i].bodyId).sort((a,b)=>a-b), [10394,10959,10967,11131])
  assert.equal(g.dsog.reduce((s,v) => s+v,0), 4)
  assert.ok(Math.abs(Math.tanh(dsogTone)*engagement.reference.referenceHz - 17) < 1e-12)
  const den = new Map(data.counts.map(([i,,w])=>[i,w]))
  const presyn = new Set(data.dsog)
  for (const i of [...data.dsog, ...data.byTarget.MN9, ...data.byTarget.MN11]) {
    assert.equal(g.dendriticLoad[i], den.get(i))
    assert.ok(g.inSum[i] <= g.dendriticLoad[i])
  }
  for (const [i,j,n] of data.edges) {
    assert.deepEqual(g.incoming[j].filter(([pre]) => pre === i), [[i,n*g.nodes[i].sign]])
  }
  for (const [label,rows,num] of [['MN9',data.toExtension,9],['MN11',data.toCompression,2]]) {
    const slots = data.byTarget[label]
    assert.equal(slots.length,num)
    for (const i of slots) {
      const links = g.incoming[i].filter(([pre]) => presyn.has(pre))
      assert.ok(links.every(([,w]) => w < 0))
      assert.ok(links.reduce((s,[,w]) => s-w,0) >= data.threshold)
      assert.ok(rows.reduce((s,[pre,,w]) => s+(pre===i?w:0),0) >= data.threshold)
    }
    assert.ok(rows.every(([i]) => !presyn.has(i)))
  }
  for (const i of g.byType.get('MN9')) assert.ok(!g.incoming[i].some(([a]) => presyn.has(a)))
})
test('Each new premotor input is signed and cut independently of pharyngeal filling', () => {
  const v = new Float64Array(g.n)
  const counts = new Map(data.counts.map(([i,,n])=>[i,n]))
  for (const [i,j,n] of data.toExtension) {
    v[i]=0.4
    const q = n*g.nodes[i].sign*0.4
    const observed = extensionInput(g,j,v,0.31,{})
    assert.equal(observed,(0.31*counts.get(j)+q)/(counts.get(j)+Math.abs(q)))
    assert.equal(extensionInput(g,j,v,0.31,{restraintExtension:true}),0.31)
    v[i]=0
  }
  for (const [i,j,n] of data.toCompression) {
    v[i]=0.6
    const organ = new OralFeedback()
    organ.input({bolus:0.14,lipTouch:[0,0]}, {})
    const previous = new Float64Array(organ.empty)
    const before = organ.compression
    compressionInput({v},organ,{restraintCompression:true},null)
    assert.equal(organ.compression,before)
    compressionInput({v},organ,{},null)
    const F = data.empty[j][2], q = n*0.6*g.nodes[i].sign
    assert.equal(oral.groups.empty[j],data.empty[j][0])
    assert.equal(organ.empty[j],(previous[j]*F+q)/(F+Math.abs(q)))
    assert.notEqual(organ.compression,before)
    v[i]=0
  }
})
test('Grooming and threat views do not independently integrate a shared DSOG1 or DNg74 membrane', () => {
  for (const cut of [{},{DSOG1:true}]) {
    const w = new CandidateRoom(prepare('orchard'), {cut})
    const a = w.flies.find(f=>f.thirstCandidate.court)
    assert.ok(a)
    const c=a.thirstCandidate.circuit
    for(let k=0;k<15;k++){
      w.step()
      for(const [key,j,i] of data.shared) {
        const view = key==='compete'?c.maintenance.compete:a.thirstCandidate.court.display.legRelay
        assert.equal(view[j], c.v[i])
      }
      for(const i of data.dsog){
        if(cut.DSOG1) assert.equal(c.v[i]+c.vMean[i],0)
        else assert.ok(c.v[i]>0 && c.vMean[i]>0)
      }
    }
  }
})
