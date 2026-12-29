import {nerveCurrent} from './ppk_transfer.mjs'
import {dryInterval,contactResponse} from './water_recovery.mjs'
import {afterRecording,mode} from './water_tail.mjs'
// Water drive, in units of 100 spikes/s like the leg receptors. The time
// course is from L-type labellar recordings. The leg trace remains an
// explicitly removable proxy, not an identified projection to a lip cell.
import measurements from './water_state.json' with {type:'json'}
import {osmo} from '../endocrine/hydration.mjs'
import bins from '../dew/bins.json' with {type:'json'}
const {max,min,exp}=Math
const ms=bins.binMs, last=bins.corrected.length-1
const averaged = bins.corrected.reduce((s,v)=>s+v,0)/bins.corrected.length
const fullDuration=(last+1)*ms
const coord=id=>Math.min(last,Math.floor(id/ms))
export function waterProfile(ageMs,cut={}){
  if(cut.waterConstant)return averaged/100
  const j=coord(ageMs)
  if(cut.waterRaw)return bins.water[j]/100
  if(cut.waterRelative)return bins.corrected[j]/bins.corrected[0]
  return bins.corrected[j]/100
}
// Shiu, Sterne et al. measured calcium in Ppk28 terminals in a normal
// vs high-osmolarity bath. The gain is a transfer hypothesis, not a
// firing-rate measurement or a command to the pharyngeal pump.
const range=measurements.bathApproxMOsm[1]-measurements.bathApproxMOsm[0]
const relative=measurements.high/measurements.regular
export function ppkOutputGain(delta,cut={}){
  if(cut.noPpkState||cut.legacyWaterDrive)return 1
  const ratio=cut.ppkDesiccation?measurements.dryControlRatio:relative
  return 1+(ratio-1)*max(0,min(1,delta/range))
}
export function senseOsmolality(q,thermal,cut) {
  q.internalShift=thermal?.fluid && Number.isFinite(thermal.water)?osmo(thermal):0
  q.ppkGain=ppkOutputGain(q.internalShift,cut)
}
export function waterSlots(){
  return {internalShift:0,ppkGain:1,waterExposure:new Float64Array(4),waterTerminals:new Float64Array(4),
    waterRelease:new Float64Array(2)}
}
function terminal(q,j,input,dt,cut){
  const age=q.waterExposure
  if(!input) {
    dryInterval(q,j,dt,cut)
    // The short reference assay keeps the old instantaneous reset.
    // The alternative tests the existing sweet receptor recovery scale.
    age[j]=cut.wetSlowRecovery?age[j]*exp(-dt*Math.log(20)/120):0
    if(q.wetTotalMs)q.wetTotalMs[j]=cut.wetSlowRecovery?q.wetTotalMs[j]*exp(-dt*Math.log(20)/120):0
    q.waterTerminals[j]=0
    return 0
  }
  const width=dt*1000*(cut.wetClock?1:input)
  // Keep the original capped sampling clock and all ten measured bins.
  // A separate, serializable counter holds uninterrupted equivalent
  // exposure. Disconnections and the short reference remain reversible.
  const center=(q.wetTotalMs?.[j]??age[j])+width/2
  const key=q.wetTotalMs&&center>fullDuration?mode(cut):'hold'
  const measured=(key==='hold'?waterProfile(age[j]+width/2,cut):afterRecording(center,key))
  const rate=input*contactResponse(q,j,measured,center,cut)
  if(q.wetTotalMs)q.wetTotalMs[j]+=width
  age[j]=min(fullDuration,age[j]+width)
  q.waterTerminals[j]=rate
  return rate
}
export function transduceWater(q,i,probe,lip,gate,dt,cut){
  if(cut.taste||cut.ppk28)probe=lip=0
  const foot=terminal(q,i,probe,dt,cut)
  const labellar=terminal(q,i+2,lip,dt,cut)
  const terminalLip=nerveCurrent(q,i,labellar,lip,cut)
  // Occupancy and presynaptic release are separate observations. Simultaneous
  // unresolved foot and lip inputs must not double-count the same terminal.
  q.water[i]=max(lip,cut.legacyWaterDrive ? 0.9*probe : probe)*gate
  q.waterRelease[i]=cut.legacyWaterDrive?q.water[i]:max(terminalLip,foot)*gate*q.ppkGain
}
