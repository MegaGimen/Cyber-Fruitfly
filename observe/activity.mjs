// One shared ordering for offline skeleton extraction and live activity.
// Do not overlay female neuron coordinates on this male anatomy.
import net from '../ecology/circuits.json' with { type: 'json' }
import feeding from '../endocrine/feeding.json' with { type: 'json' }
import graph from '../motor/projections.json' with { type: 'json' }
import compass from '../motor/compass.json' with { type: 'json' }
import initiation from '../motor/initiation.json' with {type:'json'}
import environment from '../motor/periphery.json' with {type:'json'}
const g = graph.groups
const channels = [
  [net.optic.src, (a) => a.brain.lc],
  [net.optic.dst.concat(net.down.dst), (a) => a.brain.v],
  [net.smell.dst, (a) => [a.brain.senseL, a.brain.senseR]],
  [g.cpg, (a) => a.brain.r, 0.05],
  [g.jump, (a) => a.brain.wings.jump],
  [g.ifm, (a) => a.brain.wings.power.rate],
  [g.proboscis, (a) => a.brain.mouth.motor],
  [g.fdg, (a) => a.brain.mouth.fdg],
  [net.song[1].dst, (a) => [a.brain.pip, a.brain.pip]],
  [g.rhythmIN, (a) => a.brain.legs.aux, 0.05],
  [g.rhythmDN, (a) => a.brain.legs.alt, 0.05],
  [g.mdn, (a) => a.brain.legs.mdn],
  [g.tla, (a) => a.brain.legs.tla],
  [g.lbl, (a) => a.brain.legs.lbl],
  [g.tutu, (a) => a.brain.pursuit.tutu],
  [g.smp, (a) => a.brain.pursuit.smp],
  ...[
    'flow',
    'vertical',
    'glide',
    'saccade',
    'gf',
    'axo',
    'long',
    'swerve',
    'bank',
    'land',
    'moon',
    'drive',
    'boost',
    'tect',
    'restrict',
    'steerIN',
    'steerMN',
    'chin',
    'gfc',
    'raise',
  ].map((key) => [g[key], (a) => a.brain.wings[key]]),
  ...['epg', 'h', 'goal', 'steer'].map((key) => [compass.groups[key], (a) => a.brain.compass[key]]),
  ...['isn', 'prwIn', 'prw', 'ipc'].map((key) => [feeding.male[key], (a) => a.endocrine[key]]),
]
const core=channels.flatMap(([ids])=>ids)
const traced=new Set(core)
const additional=[]
for(const [name,read] of [
 ...['receptors','pn','bridge'].map(k=>[k,a=>a.brain.environment.sensory[k]]),
 ...['pfl2','lal','halt'].map(k=>[k,a=>a.brain.environment[k==='pfl2'?'pfl':k]]),
 ...['jo','windIN','ant'].map(k=>[k,a=>a.windSense[k]]),
 ...['songIN','pmp','tn','dpr','vpr','hg'].map(k=>[k,a=>a.court[k]]),
]){
 for(const [i,id]of environment.groups[name].entries())if(!traced.has(id)){
    traced.add(id);additional.push([id,read,i])
 }
}
for(const key of ['oct','drive','lower','inhibit','legIN']){
 for(const [i,id] of initiation.groups[key].entries())if(!traced.has(id)){
   traced.add(id);additional.push([id,a=>a.brain.environment.flight[key],i])
 }
}
export const cells=[...core,...additional.map(x=>x[0])]
if (new Set(cells).size !== cells.length) throw Error('Duplicated cell in activity map')
export function snapshot(a) {
  const v = new Float32Array(a.physical?cells.length:core.length)
  let offset = 0
  for (let j = 0; j < channels.length; j++) {
    const [ids, read, gain = 1] = channels[j]
    const r = read(a)
    if (r.length !== ids.length) throw Error('Invalid activity shape at group ' + j)
    for (let i = 0; i < r.length; i++) v[offset++] = r[i] * gain
  }
  if(a.physical){
    for(const [id,read,i] of additional)v[offset++]=read(a)[i]
  }
  return v
}

export function annotated(neural) {
  return (neural.length===core.length?core:cells).map((i,k)=>{
    const meta = graph.cells[i] || compass.cells[i] || feeding.maleCells[i] || net.cells[i] || environment.cells[i] || initiation.cells[i]
    if (!meta) throw Error('Missing metadata for ' + i)
    return [meta[0], meta[1], neural[k]]
  })
}
export const flightCells = g.ifm.map((i) => graph.cells[i].slice(0, 2))
