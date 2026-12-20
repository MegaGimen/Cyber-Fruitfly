import {snapshot,annotated,flightCells} from './activity.mjs'
import {deathLabels} from '../physiology/vital.mjs'
import {dt,labels} from '../endocrine/life.mjs'

function flyFrame(a){
 const b=a.brain
 // The mapped population indices must match brain-data.mjs. Snapshot now, even
 // if the overlay is closed, so opening it on an old frame never reads the future.
 const neural=snapshot(a),m=a.body,f=b.wings,d=b.feeding
 const leg=new Float32Array(32)
 leg.set(b.legs.phase);leg.set(b.legs.recruit,6);leg.set(b.legs.stride,12);leg.set(b.legs.extension,18);leg.set(b.legs.lean,24);leg.set(b.legs.rev,26)
 const pose={x:a.x,y:a.y,z:a.z,yaw:a.yaw,turn:a.turn,v:a.speed,leg,
  changed:b.memory?.changed||0,pam:b.memory?.mb?.pam||0,mbon:b.memory?.value||0,lift:m.lift,wingL:m.left,wingR:m.right,beat:m.beats/27.25,pitch:m.pitch,jump:m.strain,
  gulp:d.swallow,crop:a.digest.crop,entry:d.entry,sips:a.digest.sips,bolus:d.fill,
  ipc:a.endocrine.ipc.reduce((s,x)=>s+x,0)/16,taRatio:.7+.3*a.h.tyramine,
  backward:b.legs.rev.reduce((t,x)=>t+x,0)/6,mdn:b.legs.mdn.reduce((t,x)=>t+x,0)/4,
  hinge:b.mouth.hinge,labL:b.mouth.lab[0],labR:b.mouth.lab[1],pump:a.muscle.pump||0,song:a.muscle.song||0,groom:a.muscle.groom||0,sex:a.sex,alive:a.alive,
  h:{...a.h},energy:a.e,mn:b.mn,pip:b.pip,vpo:b.vpo,ovi:b.ovi,P1:b.P1,hunger:b.hunger,
  pair:a.pair,foodIntake:a.foodIntake,id:a.id,
  state:!a.alive?labels.dead:a.z>.5?(m.lift>3?'飞行':a.vz>0?'跃起':'下落'):a.mode==='fly'||a.mode==='airtrack'?'近地':
    m.vx*Math.cos(a.yaw)+m.vy*Math.sin(a.yaw)<-1&&b.legs.rev.some(x=>x>.5)?'后退':labels[a.mode]}
 if(a.physical){
   const ph=a.physical,e=b.environment,x=a.thermal
   const on=ph.airborne
   // A lift starts several samples before the duration and aerodynamic
   // tests can confirm it. Keep these frames out of the walking labels.
   const inLift=!on&&!ph.support&&ph.flights.clear>0&&ph.flights.contact===0
   const food=ph.senses,k=e.flight
   if(k.maintenance){
     const loop=k.maintenance
     const avg=v=>v.reduce((s,x)=>s+x,0)/v.length
     pose.modulation={previousOASpikes:loop.previousSpikes,pamOccupancy:avg(loop.pam),mbonReduction:avg(loop.release),peakReturn:loop.returned.reduce((s,x)=>Math.max(s,Math.abs(x)),0)}
   }
   Object.assign(pose,{
     ...(a.cord?{cns:a.cord.snapshot()}:{}),
     qpos:Float32Array.from(ph.pose),z:ph.thZ-1.32,v:ph.travel||0,airborne:!!on,liftUnconfirmed:inLift,
     takeoffs:ph.flights.total,takeoffTicks:ph.flights.starts.slice(),airTicks:ph.flights.air,
     meanUpwardMicroN:ph.flights.meanSupport,unconfirmedBouts:ph.flights.unconfirmed,
     initiation:k.output,arousal:k.oa,wingRaise:k.wingSignal,legExtension:k.legSignal,
     frontOccupancy:ph.stimulus?.front??0,frontalInhibition:k.frontalInhibition??0,
     ...(a.eye?.front?{l2Input:a.eye.front.tone,l2Transient:a.eye.front.transient}:{}),
     ventralExpansion:b.wings.ventral,jumpSignal:b.jump,landingBrake:b.wings.arrest,startle:b.wings.startle,
     ...(a.notum?{leftDust:a.notum.load[0],rightDust:a.notum.load[1],notumDust:[...a.notum.load],rearSweep:[...a.notum.friction],rearDrive:[...a.notum.level],mgt:[...a.notum.mgt],odorAccess:ph.stimulus?.odorAccess??1-.7*a.dust}:{}),
     debris:a.dust,brush:ph.brush||[0,0],forelegSweep:[...a.care.contact],cleaning:ph.cleaning||0,
     dorsal:ph.dorsal||[0,0],righting:a.recovery.tone,wingPenetration:ph.wingDepth||0,
     ...(a.grip?{grasp:[...a.grip.hold]}:{}),
     tractionInput:a.grip?.force??0,tractionFraction:a.grip?.fraction??(a.grip?.active?1:0),
     ...(a.grip?.drive&&a.grip.force?{flexor15B:[...a.grip.drive.flexors],tendon15B:[...a.grip.drive.tendons]}:{}),
     up:ph.up,thoraxHeight:ph.thZ,lips:food.lips,footLoad:food.contact,
     ...(a.oral?{lipTouch:ph.stimulus?.lipTouch||[0,0],lobeDrive:a.oral.gate,oralFullness:a.oral.compression,pharyngealFilling:a.oral.dilation}:{}),
     lastSwallow:ph.lastSwallow??null,mouthVolume:a.digest.volume,
     mouthContact:!!ph.mouth,feeding:a.mealRate,haltere:ph.haltere,
     pitchRate:ph.pitchRate,bankRate:ph.rollRate,angularPitch:ph.pitch,
     airForce:ph.airForce||[0,0,0],wingContacts:ph.wingHits,wallFrames:ph.bumps,
     sweepGain:ph.sweepGain??1,sweepRadiansPerSecond:ph.sweepSpeed||[0,0],
     matchedSweepLoad:ph.stimulus?.sweepLoad??null,wingInputReduction:[...b.wings.sweepReduction],
     ...(a.tdt?{jumpActivation:[...a.tdt.activation],jumpVoltage:[...a.tdt.voltage],jumpPulses:[...a.tdt.spikes],gfcSensory:[...a.tdt.gfc],loadedT2:[...a.tdt.pads],bilateralT2:a.tdt.support}:{}),
     bodyTemperature:x.thorax,temperature:x.air,antennae:[x.ambientL,x.ambientR],
     thermalRate:[...e.thermal.derivative],temperatureGainSignal:e.thermal.salience,
     tlhOnActivity:[...e.thermal.output],thermalDescendingResponse:[...e.thermal.dn],
     odor:ph.olfactory||[0,0],arista:ph.arista,head:ph.head,tail:ph.tail,
     deflection:[...a.windSense.deflection],antennaDrive:[...a.windSense.position],
     ...(x.fluid?{pureNL:x.fluid.pure,absorbedNL:x.fluid.absorbed,isn:a.endocrine.isn[0],biT:a.endocrine.prwIn[0],fluid:{...x.fluid},reserves:{...a.reserves},waterSeek:e.janu}:{}),
     ...(a.sleep?{sleepDepth:a.sleep.depth,quietSeconds:a.sleep.quiet,sleepPressure:a.sleep.pressure,
       clockHour:a.sleep.phase/3600,light:a.sleep.light,arousalGate:a.sleep.wake,er5:a.sleep.ring,
       epgSleep:a.sleep.recruitment,capacity:a.vital.capacity,heatInjury:a.vital.neuralHeat,deathCause:a.vital.cause,coma:a.vital.coma}:{}),
     water:x.water,waterLossMgPerSecond:x.loss||0,watts:x.metabolic,legRate:x.tempo,heat:e.hot,cool:e.cool,
     wet:e.moist,dry:e.dry,drive:e.turn,haltSignal:e.brake,
     courtWings:[a.court.left,a.court.right],pulseFraction:a.court.modulation,touching:ph.meet.size>0,
     state:!a.alive?(deathLabels[a.vital?.cause]??labels.dead):a.vital?.coma?labels.coma:a.sleep?.quiet>=300?'睡眠候选':ph.up<=0?'翻转':a.intake>0?(x.fluid&&a.digest.pureSwallow?'饮水':'吞咽'):on?(b.alarm>.42?labels.escape:b.goal>.5?labels.airtrack:labels.fly):inLift?'离地':a.mode==='fly'||a.mode==='airtrack'?'近地':(a.mode==='search'&&ph.travel<.8?'停歇':labels[a.mode])
   })
 }
 let in1=0
 for(const value of d.in1)in1+=value/d.in1.length
 const meters=[b.retina,b.pn,b.activity,b.power,
   (f.vertical[0]+f.vertical[1])*.5,m.frequency,m.left,m.right,
   b.mn,d.swallow,in1,d.entry,
   pose.mdn,pose.backward,(f.jump[0]+f.jump[1])*.5,pose.ipc,
   Math.max(...b.compass.epg),Math.max(...b.compass.h),b.compass.confidence,b.compass.error]
 if(a.physical){
   const contraction=pose.jumpActivation?.reduce((sum,x)=>sum+x/2,0)??pose.jumpSignal
   meters.push(pose.heat,pose.cool,pose.dry,pose.wet,pose.arousal,pose.wingRaise,contraction,pose.landingBrake,Math.max(...pose.dorsal),pose.righting,pose.tractionInput,pose.tractionFraction)
   meters.push(pose.frontOccupancy,pose.l2Input??null,pose.l2Transient??null,pose.frontalInhibition)
   if(pose.modulation)meters.push(pose.modulation.previousOASpikes,pose.modulation.pamOccupancy,pose.modulation.mbonReduction,pose.modulation.peakReturn)
 }
 const quiet=a.physical&&(!a.alive||a.vital?.coma)
 if(quiet){neural.fill(0);meters.fill(0)}
 return {pose,neural,meters,...(a.cord?{raster:a.cord.core.raster()}:{}),spikes:quiet?new Uint32Array(10):Uint32Array.from(f.power.spikes)}
}

export class Timeline{
 constructor(w,seconds=60){
  this.w=w;this.capacity=1+Math.round(seconds/dt)
  this.frames=new Array(this.capacity)
  this.end=this.tick=0
  this.record()
 }
 get first(){return Math.max(0,this.end-this.capacity+1)}
 record(){
  const w=this.w
  this.frames[this.end%this.capacity]={tick:this.end,t:this.end*dt,point:w.lure&&{...w.lure},
   walls:w.stats?.map(s=>({over:s.over,around:s.around,top:s.top||0,collisions:s.collisions,clear:s.minClearance})),
   ...(w.rig?{physics:w.rig.snapshot(),events:w.events.slice(0,5),counts:{...w.count,swallows:w.flies.reduce((n,a)=>n+a.digest.sips,0)}}:{}),
   food:w.food.map(f=>f.amount),flies:w.flies.map(flyFrame)}
 }
 seek(n){this.tick=Math.max(this.first,Math.min(this.end,Math.round(n)))}
 advance(){
  if(this.tick===this.end){
   this.w.step();this.end++;this.record()
  }
  this.tick++
 }
 point(p){
  if(!this.w.lure||this.tick!==this.end)return
  this.w.drift=null
  this.w.lure={...p}
  this.record()
 }
 detail(index){
  const frame=this.frames[this.tick%this.capacity]
  const f=frame.flies[index]||frame.flies[0]
  const spikes=flightCells.map(([bodyId,type],i)=>[bodyId,type,Array.from(f.spikes).flatMap((bits,ms)=>bits>>i&1?[ms]:[])])
  return {seconds:frame.t,tick:frame.tick,subject:f.pose.id,food:frame.food,point:frame.point,walls:frame.walls,
   ...(frame.physics?{physics:{...frame.physics,scent:frame.physics.scent?[...frame.physics.scent]:undefined},events:frame.events,counts:frame.counts}:{}),
   pose:{...f.pose,leg:Array.from(f.pose.leg),...(f.pose.qpos?{qpos:Array.from(f.pose.qpos)}:{})},legOrder:'T1L T1R T2L T2R T3L T3R',
   legChannels:'phase[6] recruitment[6] stride[6] extension[6] coxaLean[2] reverse[6]',
   ...(f.raster?{networkColumns:['MaleCNS bodyId','spikes in last 10 ms','class'],
       network:Array.from(f.raster,e=>[this.w.flies[0].cord.core.graph.ids[e&262143],(e>>18)&63,e>>25?'motor':e>>24?'sensory':'other'])}:{}),
   relativeResponseColumns:['MaleCNS bodyId','type or instance','model display signal'],
   responses:annotated(f.neural),spikeColumns:['MaleCNS bodyId','type','ms bins since previous frame (0..9)'],spikes}
 }
 sample(index,brain){
  const f=this.frames[this.tick%this.capacity]
  const a=f.flies[index]||f.flies[0]
  let trail
  if(f.walls){
    const start=Math.max(this.first,this.tick-300)
    const n=Math.floor((this.tick-start)/2)+1
    trail=new Float32Array(n*3)
    for(let j=0;j<n;j++){
      const v=this.frames[(this.tick-2*j)%this.capacity].flies[0].pose
      trail[j*3]=v.x;trail[j*3+1]=v.y;trail[j*3+2]=v.thoraxHeight??v.z+1.25
    }
  }
  return {...f,trail,first:this.first,end:this.end,flies:f.flies.map(v=>v.pose),
   neural:brain?a.neural:null,meters:brain?a.meters:null,...(brain&&a.raster?{raster:a.raster}:{})}
 }
}
