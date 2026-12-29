import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {relayInput} from '../thirst_circuit/relay_feedback.mjs'
import {decode} from '../radial/motion.mjs'
import net from '../thirst_circuit/court_inputs.json' with {type:'json'}
import pair from '../thirst_circuit/plp_pair.json' with {type:'json'}
import db from '../thirst_circuit/court_recurrent.json' with {type:'json'}
const unpack=(key,C)=>new C(decode(db[key]).buffer)
const from=unpack('offsets',Uint32Array), dest=unpack('columns',Uint16Array), count=unpack('weights',Uint16Array)
const n=db.owners.length
const vec=()=>new Float64Array(n)
const cell=i=>net.cells[db.owners[i]]
test('Already shared pairs are not reassigned to another membrane',()=>{
  for(const [key,checksum] of Object.entries(db.sources))
    assert.equal(createHash('sha256').update(readFileSync(new URL('../thirst_circuit/'+key,import.meta.url))).digest('hex'),checksum)
  assert.equal(n,968)
  assert.ok(!Object.hasOwn(net.edges,'middle>middle'))
  const seen=new Set()
  let contacts=0
  for(const [src,k,w] of pair.projections.middle)if(k===1){
    seen.add(src*n+pair.owner[1]);contacts+=w
  }
  assert.deepEqual([seen.size,contacts],db.omitted)
  for(let i=0;i<n;i++)for(let k=from[i];k<from[i+1];k++){
    assert.ok(dest[k]!==i&&!seen.has(i*n+dest[k]))
    seen.add(i*n+dest[k]);contacts+=count[k]
  }
  assert.deepEqual([seen.size,contacts],[62658,383050])
})
test('Each signed anatomical contact acts once, with no extra gain and no modification of the presynaptic state',()=>{
  const x=vec(),current=vec(), expected=vec()
  for(let i=0;i<n;i++){
    x[i]=(i%19)/19
    for(let j=from[i];j<from[i+1];j++)expected[dest[j]]+=x[i]*(count[j]*cell(i)[3])
  }
  const prev=x.slice()
  relayInput(x,current)
  assert.deepEqual(current,expected)
  assert.deepEqual(x,prev)
  assert.throws(()=>relayInput(x,x))
  const pos=vec(),neg=vec()
  relayInput(x,pos,{noRelayInhibition:true})
  relayInput(x,neg,{noRelayExcitation:true})
  assert.ok(pos.some(q=>q>0)&&neg.some(q=>q<0))
  assert.ok(pos.every((q,i)=>q>=0&&neg[i]<=0&&Math.abs(q+neg[i]-current[i])<1e-10))
})
test('Zero activity, group and cell lesions, and exact reconnection',()=>{
  const i=cellIndex(), x=vec(), y=vec(), off=vec()
  function cellIndex(){return db.owners.findIndex((v,j)=>from[j+1]>from[j]&&cell(j)[3]>0)}
  relayInput(x,y)
  assert.deepEqual(y,off)
  x[i]=1
  relayInput(x,y)
  assert.ok(y.some(v=>v>0))
  for(const cut of [{noRelayReturn:true},{courtRelays:true},{[cell(i)[1]]:true}])relayInput(x,off,cut)
  relayInput(x,off,{},new Set([cell(i)[0]]))
  assert.deepEqual(off,vec())
  relayInput(x,off)
  assert.deepEqual(y,off)
})
