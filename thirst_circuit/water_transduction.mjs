// Water drive, in units of 100 spikes/s like the leg receptors. The time
// course is from L-type labellar recordings. The leg trace remains an
// explicitly removable proxy, not an identified projection to a lip cell.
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
export function waterSlots(){
  return {waterExposure:new Float64Array(4),waterTerminals:new Float64Array(4),
    waterRelease:new Float64Array(2)}
}
function terminal(q,j,input,dt,cut){
  const age=q.waterExposure
  if(!input) {
    // Immediate recovery is the old dew preparation's contact convention.
    // The alternative tests the existing sweet receptor recovery scale.
    age[j]=cut.wetSlowRecovery?age[j]*exp(-dt*Math.log(20)/120):0
    q.waterTerminals[j]=0
    return 0
  }
  const width=dt*1000*(cut.wetClock?1:input)
  const rate=input*waterProfile(age[j]+width/2,cut)
  age[j]=min(fullDuration,age[j]+width)
  q.waterTerminals[j]=rate
  return rate
}
export function transduceWater(q,i,probe,lip,gate,dt,cut){
  if(cut.taste||cut.ppk28)probe=lip=0
  const foot=terminal(q,i,probe,dt,cut)
  const labellar=terminal(q,i+2,lip,dt,cut)
  // Occupancy and presynaptic release are separate observations. Simultaneous
  // unresolved foot and lip inputs must not double-count the same terminal.
  q.water[i]=max(lip,cut.legacyWaterDrive ? 0.9*probe : probe)*gate
  q.waterRelease[i]=cut.legacyWaterDrive?q.water[i]:max(labellar,foot)*gate
}
