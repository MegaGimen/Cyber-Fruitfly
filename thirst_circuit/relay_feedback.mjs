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
export function relayInput(previous,current,cut={},blocked=null,reserve=null){
  if(cut.noRelayReturn||cut.courtRelays)return
  if(previous===current||previous.length!==n||current.length!==n)throw Error('Synchronous relay input required')
  for(let i=0;i<n;i++){
    const nt=table.transmitters[i]
    // A monoamine or an unresolved transmitter does not establish
    // fast excitatory release. The old inferred signs remain testable.
    if((!cut.relayLegacySigns||cut.relayFastOnly) && (nt===0||nt>3))continue
    const v=reserve&&nt===1&&!cut.noRelayDepletion&&!cut.gradedIntermediates?reserve.filtered[i]:previous[i]
    if(!v||blocked?.has(source[i][0])||cut[source[i][1]])continue
    if((cut.noRelayInhibition&&polarity[i]<0)||(cut.noRelayExcitation&&polarity[i]>0))continue
    for(let j=offset[i],end=offset[i+1];j<end;j++)current[target[j]]+=v*signed[j]
  }
}

// Test whether *existing* recurrent cholinergic release can be maintained
// at high spike rates. Shared presynaptic bookkeeping is exact for the
// same kinetics, the same initial state, and the same spike train.
import {fastChannel,slowChannel,evokedChannel} from './oral_ach.mjs'
import reference from './engagement.json' with {type:'json'}
const cholinergic=table.transmitters.flatMap((nt,i)=>nt===1?[i]:[])
const rates=reference.reference.referenceHz
const channel=0.035
const recovery=c=>Float64Array.from({length:101},(_,d)=>Math.exp(-.0001*d/c.refill))
const recoverFast=recovery(fastChannel),recoverSlow=recovery(slowChannel),recoverEvoked=recovery(evokedChannel)
const fastArea=fastChannel.k*fastChannel.tau,slowArea=slowChannel.k*slowChannel.tau
const decays=Math.exp(-.01/channel)
const pulse=Float64Array.from({length:101},(_,j)=>Math.exp((-(100-j)*.0001)/channel)/(channel*rates))
export function relayReserve(){
  return {fast:new Float64Array(n).fill(1),slow:new Float64Array(n).fill(1),filtered:new Float64Array(n)}
}
export function recordRelayRelease(state,bank,cut={}){
  const slow=cut.relayEvoked?evokedChannel:slowChannel
  const relax=cut.relayEvoked?recoverEvoked:recoverSlow
  for(let j=0;j<cholinergic.length;j++){
    const i=cholinergic[j]
    let count=bank.count[i],fast=state.fast[i],rest=state.slow[i]
    let value=state.filtered[i]*decays
    let before=0
    if(!count&&fast===1&&rest===1&&!value)continue
    for(let k=0;k<count;k++){
      const at=bank.time[5*i+k]
      if(at<=before||at>100)throw Error('Recurrent release outside current interval')
      fast=1-(1-fast)*recoverFast[at-before]
      rest=1-(1-rest)*relax[at-before]
      const available=(fastArea*fast+slowArea*rest)/(fastArea+slowArea)
      value+=pulse[at]*available
      fast*=1-fastChannel.r
      rest*=1-slow.r
      before=at
    }
    state.fast[i]=1-(1-fast)*recoverFast[100-before]
    state.slow[i]=1-(1-rest)*relax[100-before]
    state.filtered[i]=value
  }
}
