// Existing MaleCNS cells only. The presynaptic rate is the same causal
// filter of the last spike times that supplies the other local targets.
// Use an outgoing adjacency list so silent neurons add no work or current.
import table from './court_recurrent.json' with {type:'json'}
import net from './court_inputs.json' with {type:'json'}
import pair from './plp_pair.json' with {type:'json'}
import {decode} from '../radial/motion.mjs'
const ids=net.groups.middle
const n=ids.length
if(n!==table.owners.length||table.owners.some((v,i)=>v!==ids[i]))
  throw Error('Changed relay order')
const array=(key,Class)=>new Class(decode(table[key]).buffer)
const offset=array('offsets',Uint32Array)
const target=array('columns',Uint16Array)
const counts=array('weights',Uint16Array)
const source=ids.map(id=>net.cells[id])
const signed=new Float64Array(counts.length)
const polarity=Float64Array.from(source,c=>c[3])
if(offset.length!==n+1||offset[n]!==target.length||target.length!==counts.length||target.length!==table.pairs)
  throw Error('Invalid relay adjacency')
let total=0
for(let i=0;i<n;i++){
  if(!Number.isFinite(polarity[i])||offset[i+1]<offset[i])throw Error('Invalid relay row')
  for(let k=offset[i];k<offset[i+1];k++){
    if(target[k]===i||target[k]>=n||target[k]===pair.owner[1]||!counts[k])
      throw Error('Invalid or duplicate relay path')
    signed[k]=counts[k]*polarity[i]
    total+=counts[k]
  }
}
if(total!==table.contacts)throw Error('Relay contacts changed')
export function relayInput(previous,current,cut={},blocked=null){
  if(cut.noRelayReturn||cut.courtRelays)return
  if(previous===current||previous.length!==n||current.length!==n)throw Error('Synchronous relay input required')
  for(let i=0;i<n;i++){
    const v=previous[i]
    if(!v||blocked?.has(source[i][0])||cut[source[i][1]])continue
    if((cut.noRelayInhibition&&polarity[i]<0)||(cut.noRelayExcitation&&polarity[i]>0))continue
    for(let j=offset[i],end=offset[i+1];j<end;j++)current[target[j]]+=v*signed[j]
  }
}
