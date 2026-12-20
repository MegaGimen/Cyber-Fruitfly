import {temperatureAt} from './world/weather.mjs'
import {surface} from './floor.mjs'
import {fruit} from './fruit.mjs'
import {fieldView} from './field-view.mjs'
import {panel as climatePanel} from './climate.mjs'
import {interventions,physicalCuts,networkCuts} from './interventions.mjs'
import {wallView} from './wall-view.mjs'
import {instrument} from './hormones.mjs'
import * as T from '../node_modules/three/build/three.module.js'
import {anatomy} from './body.mjs'
import {buildBrain} from './neural.mjs'
import {scenes} from './catalog.mjs'
const $=id=>document.getElementById(id),{abs,cos,sin,PI,min,max,exp}=Math
const clamp=(a,l,h)=>max(l,min(a,h))
const unpack=async b64=>new Response(new Blob([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
async function init(){
 const args=new URLSearchParams(location.search)
 const mode=args.get('mode')==='fast'||location.protocol==='file:'?'fast':args.get('mode')==='body'?'body':'full'
 const physical=mode!=='fast',whole=mode==='full'
 document.body.classList.toggle('whole',whole)
 document.body.classList.toggle('fast',!physical)
 if(!physical){
    $('heightLabel').textContent='离地高度'
    $('statusEngine').textContent='轻量'
 }
 const data=window.assets,canvas=$('view'),panel=$('brain'),menu=$('scene')
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1,.035,490)
 cam.up.set(0,0,1);scene.background=new T.Color(0xe4edea)
 scene.fog=new T.FogExp2(0xe4edea,.017)
 const sun=new T.DirectionalLight(0xfff3db,2.2)
 sun.castShadow=true
 const shadow=sun.shadow
 shadow.mapSize.set(1024,1024);shadow.normalBias=.003;shadow.bias=-.00009;shadow.radius=3
 Object.assign(shadow.camera,{left:-4,right:4,bottom:-4,top:4,near:.1,far:52})
 shadow.camera.updateProjectionMatrix()
 const edge=new T.DirectionalLight(0xfff8e6,1.4);edge.position.set(-3,2,1)
 scene.add(sun,sun.target,edge,new T.HemisphereLight(0xe8f4ff,0xb7a881,1.45))
 const plate=surface(scene),barriers=wallView(scene),field=fieldView(scene)
 const floorMaterial=plate.material,lowFloor=new T.MeshBasicMaterial({map:plate.material.map,color:0xfff9e9})
 const [bytes,code,lod]=await Promise.all([unpack(data.mesh),physical?null:unpack(data.worker),unpack(data.lod)])
 const makeFly=anatomy(data.body,bytes,lod),flies=[],food=[fruit(),fruit()]
 const fruitMaterial=food.map(m=>m.material)
 const liquid=new T.MeshStandardMaterial({color:0x57bce6,roughness:.19})
 const dot=new T.Mesh(new T.SphereGeometry(1.65,40,28),new T.MeshStandardMaterial({color:0x2b3b3a,roughness:.4}))
 dot.castShadow=true
 scene.add(...food,dot)
 const url=physical?'./lab/arena.js?v=0.5.0':URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
 const worker=new Worker(url,physical?{type:'module'}:undefined)
 let arena=false,subject=0,macro=false,stepPending=false
 const hormones=$('endocrine')
 const showLevels=instrument(i=>{
   subject=i;wide=false;pending=null
   worker.postMessage({subject,epoch})
   if(frame)status()
   dirty=true
 },i=>{
   const tick=frame?.flies[i]?.lastSwallow
   if(tick==null||tick<frame.first)return
   subject=i;pending=null
   worker.postMessage({subject,epoch})
   closeUp(true)
   seek(max(frame.first,tick-25))
 })
 function closeUp(on){
   macro=on;wide=false;arena=false
   $('focus').classList.toggle('on',on);$('focus').textContent=on?'退出特写':'口器特写'
   dirty=true
 }
 let ready=false,run=false,epoch=0,frame=null,id=0,rate=1,brain,dragBall=false,enabled=false,wide=false,started=false
 let yaw=-1.09,tilt=.53,range=8.8,distance=range,last=performance.now(),dirty=true,frames=0,slow=0
 const center=new T.Vector3(-12,0,1.1),focus=center.clone(),sunOffset=new T.Vector3(8,-10,16)
 let lite=false,pending=null;let ratio=Math.min(devicePixelRatio,1.6),lastDraw=0
 const raycast=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,0,1),-1.65)
 const map=$('map'),ink=map.getContext('2d')
 function resize(){
  renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight,false)
  cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()
  dirty=true;brain?.draw()
 }
 resize();window.addEventListener('resize',resize)
 function play(flag,send=true){
  run=flag;document.body.classList.toggle('live',run)
  $('play').setAttribute('d',run?'M6 4H10V20H6ZM14 4H18V20H14Z':'M6 3L21 12L6 21Z')
  $('start').querySelector('span').textContent=run?'暂停':started?'继续':'启动'
  if(run&&!started){started=true;if(range===8.8&&!macro)range=17}
  $('tip').textContent=started?'':'拖动旋转 · 滚轮缩放 · 小地图切换全景'
  if(send)worker.postMessage({run,epoch})
  $('timeline').hidden=run||!started
  dirty=true
 }
 const cut=$('intervention')
 const choices=physical?[...interventions,...physicalCuts,...(whole?networkCuts:[])]:interventions
 let fine=false,lastScene=-1
 const settings=()=>{
  const target=new URL(location.href)
  target.search=new URLSearchParams({scene:id,seed,cut:cut.value})
  return target
 }
 const climate=climatePanel(mode,cmd=>cmd.restart?reset(true):worker.postMessage({...cmd,epoch}),flag=>{
   const was=run
   if(!flag&&run)play(false)
   if(flag)play(true)
   return was
 },settings)
 for(const [key,label,help] of choices){
  const option=new Option(label,key);option.title=help;cut.add(option)
 }
 let seed,swap=false,cycle=1
 function reset(reuse=false,keep=false,exchange=false){
  if(keep){cycle++;if(exchange)swap=!swap}
  else{cycle=1;swap=false}
  if(!reuse||seed===undefined)seed=crypto.getRandomValues(new Uint32Array(1))[0]
  id=+menu.value;epoch++;subject=0;closeUp(false);pending=null;stepPending=false;started=false;frame=null;dragBall=false;wide=false
  yaw=-1.09;tilt=.53;range=distance=8.8;center.set(-12,0,1.1)
  const spec=scenes[id]
  const env=lastScene===id?climate.env:climate.setup(id,lastScene===-1?args:null)
  plate.userData.enclosure(climate.posture.habitat)
  lastScene=id
  if(physical){
    $('loading').style.display='grid'
    if(whole&&!ready){
     const skip=settings()
     climate.applyQuery(skip);skip.searchParams.set('mode','body')
     $('loadBody').href=skip.href
     $('loading').replaceChildren($('loadPanel'))
    }else $('loading').textContent=ready?'正在初始化场地…':'正在加载 MuJoCo 与神经回路…'
  }
  $('experience').hidden=!spec.memory
  $('repeat').disabled=$('swap').disabled=true
  $('trialStats').textContent='准备记录经验'
  arena=!!spec.walls
  barriers.set(spec)
  if(arena){
   yaw=-1.57;tilt=.81;center.set(5,0,1.8)
   distance=80
  }
  const patches=[...spec.food||[],...spec.water||[]]
  food.forEach((m,i)=>{
    m.visible=!!patches[i]
    m.material=i<(spec.food?.length||0)?fruitMaterial[i]:liquid
    if(m.visible)m.position.set(patches[i][0],patches[i][1],.02)
  })
  dot.visible=!!spec.lure;if(dot.visible)dot.position.set(...spec.lure,1.65)
  $('prev').disabled=$('next').disabled=$('start').disabled=true
  for(const option of cut.options) if(option.value.startsWith('tdt')){
    option.hidden=option.disabled=!climate.tdt
    if(option.disabled&&option.selected)cut.value='intact'
  }
  cut.toggleAttribute('data-cut',cut.value!=='intact')
  const probe=whole&&cut.value.startsWith('slowPAM')
  $('modTab').hidden=!probe
  $('labLink').hidden=probe
  if(!probe&&$('modTab').getAttribute('aria-pressed')==='true')$('flightTab').click()
  cut.title=cut.selectedOptions[0].title+' · 同种子比较 '+seed
  worker.postMessage({reset:id,seed,cut:cut.value,epoch,keep,swap,env,whole,energy:climate.initialEnergy,tdt:climate.tdt,portion:climate.portion,...climate.posture})
  play(false)
 }
 function mini(){
  const c=ink;c.clearRect(0,0,268,158)
  const room=frame.physics?.bounds
  const w=room?.x??52,h=room?.y??32,z=room?72/h:1
  c.save();c.translate(134,79);c.scale(room?z:2.38,room?-z:-2.25)
  c.lineWidth=room?3:.6;c.strokeStyle='#bdcfc7';c.strokeRect(-w,-h,2*w,2*h)
  for(const x of [...food,dot])if(x.visible){
    c.fillStyle=x===dot?'#354442':'#efa235';c.beginPath();c.arc(x.position.x,x.position.y,x===dot?2.1:5.8,0,Math.PI*2);c.fill()
  }
  if(scenes[id].memory){
   c.save();c.scale(1,-1);c.fillStyle='#183f3b';c.font='bold 8px system-ui'
   c.fillText(swap?'B':'A',22,-10);c.fillText(swap?'A':'B',22,14);c.restore()
  }
  barriers.mini(c)
  c.save()
  if(room)c.scale(1/z*2.25,1/z*2.25)
  const flow=frame.physics?.air||{windX:scenes[id].wind||0,windY:0}
  if(frame.physics?.air.gradient){
   c.save();c.scale(1,-1);c.font='5px system-ui';c.fillStyle='#213734'
   c.fillText('北 '+ Number(temperatureAt(flow,0,h).toFixed(1))+'°',-49,-26)
   c.fillText('南 '+ Number(temperatureAt(flow,0,-h).toFixed(1))+'°',-49,29);c.restore()
  }
  if(Math.hypot(flow.windX,flow.windY)>1){
   c.save();c.translate(36,24);c.rotate(Math.atan2(flow.windY,flow.windX))
   c.strokeStyle='#08746a';c.lineWidth=.85;c.beginPath();c.moveTo(-9,0);c.lineTo(8,0);c.lineTo(5,2);c.moveTo(8,0);c.lineTo(5,-2);c.stroke();c.restore()
  }
  c.restore()
  frame.flies.forEach((a,i)=>{
   c.save();c.translate(a.x,a.y);c.rotate(a.yaw);c.fillStyle=i?'#a85c79':'#006b55';if(i===subject)c.scale(1.25,1.25)
   if(room)c.scale(5,5)
   c.beginPath();c.moveTo(5,0);c.lineTo(-3.5,3);c.lineTo(-2,0);c.lineTo(-3.5,-3);c.fill();c.restore()
  })
  c.restore()
 }
 function status(){
  const a=frame.flies[subject]||frame.flies[0],k=frame.tick
  climate.update(frame,a)
  if(frame.physics){
   sun.intensity=a.light===0?.6:2.2
   const tint=a.light===0?0x9baebd:0xe4edea
   scene.background.setHex(tint);scene.fog.color.setHex(tint)
   $('flights').textContent=a.takeoffs
   $('reflight').disabled=!a.takeoffTicks?.some(t=>t>=frame.first)
   $('bodyHeat').textContent=a.bodyTemperature.toFixed(2)+'°C'
   $('hydrated').textContent=(a.water*100).toFixed(1)+'%'
   const detailed=k>frame.fineStart||k===frame.end
   $('fine').disabled=!detailed
   $('fine').textContent=fine&&detailed?'0.5 ms':'10 ms'
  }
  const clock=String(Math.floor(k/6000)).padStart(2,'0')+':'+String(Math.floor(k/100)%60).padStart(2,'0')+'.'+String(k%100).padStart(2,'0')
  $('state').textContent=started?((k<frame.end||frame.part?'回看 · ':run?'':'暂停 · ')+a.state):'待启动'
  $('state').title=a.liftUnconfirmed?'振翅且离开支撑，尚未满足飞行确认条件':''
  document.querySelector('time').textContent=frame.part?frame.t.toFixed(4)+' s':clock
  if(scenes[id].memory){
   const past=k<frame.end||frame.part>0
   $('repeat').disabled=$('swap').disabled=past||k===0
   $('trialStats').textContent='第 '+cycle+' 轮 · '+a.changed+' 条突触改变'
   $('memorySignal').textContent='PAM '+a.pam.toFixed(2)+' · 效价 '+a.mbon.toFixed(2)
  }
  $('prev').disabled=k<=frame.first
  $('next').disabled=false
  $('position').textContent='#'+k+(frame.part?'.'+frame.part:'')
  $('seek').min=frame.first;$('seek').max=frame.end;$('seek').value=k
  $('latest').disabled=k===frame.end&&!frame.part
  if(!hormones.hidden)showLevels(frame,subject)
  $('height').textContent=(a.thoraxHeight??a.z).toFixed(1);$('velocity').textContent=a.v.toFixed(1)
  mini()
 }
 let lastStats=0
 function failure(message){
   run=false
   const n=$('loading')
   n.style.display='grid'
   const target=settings();climate.applyQuery(target);target.searchParams.set('mode',whole?'body':'fast')
   const box=document.createElement('div')
   box.textContent='物理仿真暂停 · '+message
   const link=document.createElement('a');link.href=target.href;link.textContent=whole?'打开关节模型与局部回路':'打开轻量模型'
   box.append(document.createElement('br'),link);n.replaceChildren(box)
 }
 worker.onerror=e=>failure(e.message)
 worker.onmessage=({data:m})=>{
   if(m.epoch!==epoch)return
   if(m.error){failure(m.error);return}
   if(m.progress!==undefined){
     if($('networkProgress')){
       $('networkProgress').value=m.progress
       $('graphPercentage').textContent=Math.round(100*m.progress)+'%'
     }
     return
   }
  if(m.detail){
   const json=JSON.stringify({scene:scenes[id].name,seed,condition:cut.value,mode,...(physical?{jump:climate.tdt?'tdt':'graded',initialEnergy:climate.initialEnergy,portion:climate.portion??3.4,...climate.posture}:{}),...m.detail},null,2)
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([json],{type:'application/json'}))
   link.download='cyber-fruitfly-'+seed+'-'+m.detail.tick+'.json'
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),2000)
   return
  }
   m.received=performance.now()
   frame=m;dirty=true;barriers.update(frame)
   if(physical)$('loading').style.display='none'
   if(m.point)dot.position.set(m.point.x,m.point.y,m.point.z??1.65)
   if(m.stepped)stepPending=false
   if(!ready){ready=true;if(!physical)URL.revokeObjectURL(url)}
   $('start').disabled=false
   if(enabled&&m.neural){
     if(!run&&brain){
       brain.update(m.neural,m.meters,m.raster,(m.flies[subject]||m.flies[0]).cns)
       pending=null
     }else pending=m
   }
   if(!run||m.received-lastStats>80||!m.t){status();lastStats=m.received}
 }
 scenes.forEach((s,i)=>{if(physical||!s.physicalOnly)menu.add(new Option(s.name,i))});menu.onchange=()=>{menu.blur();reset()}
 const key=args.get('scene')
 const sceneId=({wall:6,touch:10,chase:11,sweetener:12,plume:13,memory:14,loom:15,heat:16,gust:17,fruit:1,social:3,blank:4,free:18,dust:19,water:20,hydrated:21,seekWater:22,choice:23,vinegar:24,night:25,groom:26,leftDust:27,rightDust:28,morning:29})[key]??(key==null&&physical?18:Number(key))
 if(scenes[sceneId]&&(physical||!scenes[sceneId].physicalOnly))menu.value=String(sceneId)
 if(choices.some(([id])=>id===args.get('cut')))cut.value=args.get('cut')
 if(/^\d{1,10}$/.test(args.get('seed')))seed=Number(args.get('seed'))>>>0
 cut.onchange=()=>{cut.blur();reset(true)}
 function step(n,micro=fine){
   if(!frame)return
   const at=run?frame.tick:undefined
   started=true;play(false,false)
   worker.postMessage({epoch,step:n,seek:at,fine:physical&&micro})
 }
 function seek(tick){
   if(!frame)return
   started=true;play(false,false)
   worker.postMessage({epoch,seek:tick})
 }
 $('fine').onclick=()=>{
   fine=!fine
   $('fine').setAttribute('aria-pressed',String(fine))
   status()
 }
 $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
 $('reflight').onclick=()=>{
   const a=frame.flies[subject]||frame.flies[0]
   const tick=a.takeoffTicks?.at(-1)
   if(tick>=frame.first)seek(max(frame.first,tick-25))
 }
 $('latest').onclick=()=>seek(frame.end)
 $('seek').oninput=e=>seek(+e.target.value)
 $('repeat').onclick=()=>reset(true,true)
 $('swap').onclick=()=>reset(true,true,true)
 $('reset').onclick=()=>reset();$('start').onclick=()=>play(!run)
 $('speed').onclick=()=>{rate=rate===1?.25:rate===.25?.5:1;$('speed').textContent=rate+'×';worker.postMessage({rate})}
 $('overview').onclick=()=>{if(macro)closeUp(false)
   if(arena){arena=false;range=16}
   else if(wide){wide=false;arena=!!scenes[id].walls}
   else wide=true
   dirty=true}
 $('showOdor').onchange=()=>{dirty=true}
 $('focus').onclick=()=>closeUp(!macro)
 $('hormone').onclick=()=>{
  hormones.hidden=!hormones.hidden
  $('hormone').classList.toggle('on',!hormones.hidden)
  $('hormone').setAttribute('aria-pressed',String(!hormones.hidden))
  if(frame&&!hormones.hidden)showLevels(frame,subject)
  dirty=true
 }
 $('hideHormone').onclick=()=>$('hormone').click()
 $('help').onclick=()=>{
  if(run)play(false)
  const target=settings()
  climate.applyQuery(target)
  $('share').href=target.href
  $('share').textContent='重开同一实验 · '+seed
  $('detail').disabled=!frame
  document.querySelector('dialog').showModal()
 }
 $('detail').onclick=()=>worker.postMessage({detail:true,epoch})
 $('back').onclick=()=>document.querySelector('dialog').close()
 document.onvisibilitychange=()=>worker.postMessage({visible:!document.hidden})
 $('neuro').onclick=async()=>{
   enabled=!enabled;panel.hidden=!enabled;dirty=true
   $('neuro').setAttribute('aria-pressed',enabled);$('neuro').classList.toggle('on',enabled)
   if(enabled&&!brain)brain=buildBrain(await unpack(data.anatomy))
   else if(enabled)brain.draw()
   worker.postMessage({brain:enabled})
 }
 $('close').onclick=()=>$('neuro').click()
 const pointers=new Map()
 function ray(e){
  raycast.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),cam)
 }
 canvas.onpointerdown=e=>{
   canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])
   ray(e);dragBall=frame&&frame.tick===frame.end&&dot.visible&&pointers.size===1&&raycast.intersectObject(dot).length>0
 }
 canvas.onpointerup=canvas.onpointercancel=e=>{pointers.delete(e.pointerId);dragBall=false}
 canvas.onpointermove=e=>{
   if(!pointers.has(e.pointerId))return
   const prev=pointers.get(e.pointerId)
   if(pointers.size===2){
     if(arena){range=distance/1.6;arena=false}
     const other=Array.from(pointers.entries()).find(([k])=>k!==e.pointerId)[1]
     if(macro){range=2.5;closeUp(false)}
     range=clamp(range*Math.hypot(prev[0]-other[0],prev[1]-other[1])/max(1,Math.hypot(e.clientX-other[0],e.clientY-other[1])),1.65,130);wide=false
   }else if(dragBall){
     ray(e)
     const hit=raycast.ray.intersectPlane(ground,new T.Vector3())
     if(hit){
       const point={x:clamp(hit.x,-50,50),y:clamp(hit.y,-30,30)}
       dot.position.set(point.x,point.y,1.65);worker.postMessage({point,epoch});mini()
     }
   }else{
    if(macro){range=2.5;yaw=frame.flies[subject].yaw-.94;tilt=.2;closeUp(false)}
    if(wide){wide=false;range=85}
    yaw-=(e.clientX-prev[0])*.007;tilt=clamp(tilt+(e.clientY-prev[1])*.006,.13,1.54)
   }
   pointers.set(e.pointerId,[e.clientX,e.clientY]);dirty=true
 }
 canvas.onwheel=e=>{
   e.preventDefault()
   if(wide){wide=false;range=85}
   if(macro){range=2.5;yaw=frame.flies[subject].yaw-.94;tilt=.2;closeUp(false)}
   range=clamp(range*exp(e.deltaY*.0012),1.65,135);dirty=true
 }
 window.addEventListener('keydown',e=>{
  if(e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement||$('climate').open)return
  if(document.querySelector('dialog[open]')||e.altKey||e.metaKey||e.ctrlKey||!frame)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    if(!stepPending||!e.repeat){stepPending=true;step(e.key==='ArrowRight'?1:-1,e.shiftKey||fine)}
  }else if(e.code==='Space'&&!e.repeat){e.preventDefault();play(!run)}
 })
 function render(t){
   requestAnimationFrame(render)
   if(!frame||document.hidden||!dirty||t-lastDraw<15)return
   dirty=false
   const dt=clamp((t-last)/1000,0,.12);last=t
   if(run&&t-lastDraw>49)slow++;else slow=max(0,slow-1)
   if(slow>=5){
     lite=true
     if(ratio>.63){ratio=max(.62,ratio*.72);resize()}
     slow=0
   }
   const cheap=run&&(lite||wide||arena)
   const desiredRatio=run?ratio:min(devicePixelRatio,1.6)
   if(renderer.getPixelRatio()!==desiredRatio)renderer.setPixelRatio(desiredRatio)
   if(enabled&&pending&&brain){brain.update(pending.neural,pending.meters,pending.raster,(pending.flies[subject]||pending.flies[0]).cns);pending=null}
   lastDraw=t
   const actor=frame.flies[subject]||frame.flies[0],aspect=cam.aspect
   let a=actor
   let part=19
   if(run&&frame.subframes){
     part=Math.min(19,Math.max(0,Math.floor(20*(t-frame.received)/Math.max(12,frame.wallMs||24))))
     const pose=frame.subframes[subject]||frame.subframes[0]
     if(pose){
       const o=part*data.body.nq
       const w=pose[o+3],i=pose[o+4],j=pose[o+5],k=pose[o+6]
       a={x:10*pose[o],y:10*pose[o+1],z:10*pose[o+2]-1.32,yaw:Math.atan2(2*(w*k+i*j),1-2*(j*j+k*k))}
     }
     if(part<19)dirty=true
   }
   field(frame.physics,frame.t,$('showOdor').checked)
   // Reframe the visible area only; never move the simulated animal.
   const stacked=matchMedia('(max-width:760px) and (min-height:531px), (max-width:540px)').matches
   const left=hormones.hidden?0:hormones.offsetWidth+innerWidth*.03
   const right=panel.hidden?0:panel.offsetWidth+innerWidth*.03
   const span=stacked?innerWidth:innerWidth-left-right
   const fit=max(1,innerHeight*.89/span)
   const box=frame.physics?.bounds
   const target=arena?max(60,84*innerHeight/span):wide?(box?max(895,960*innerHeight/span):max(132,198*innerHeight/span)):(macro?2.5:range)*max(fit,1.25/aspect)
   distance+=(target-distance)*(1-exp(-dt*6))
   focus.set(a.x,a.y,1.17+a.z)
   if(macro)focus.set(a.x+.86*cos(a.yaw),a.y+.86*sin(a.yaw),a.z+.96)
   if(arena)focus.set(5,0,1.8)
   if(wide)focus.set(0,0,box?box.roof/2:2)
   if(!run||macro)center.copy(focus)
   else center.lerp(focus,1-exp(-dt*(wide?9:34)))
   if(abs(target-distance)>.01||center.distanceTo(focus)>.01)dirty=true
   const az=wide?-PI/2:macro?a.yaw-.94:yaw,el=wide?1.47:macro?.20:tilt
   cam.position.set(cos(el)*cos(az),cos(el)*sin(az),sin(el)).multiplyScalar(distance).add(center)
   cam.near=Math.max(.035,.025*distance);cam.far=distance+(box?850:400)
   cam.lookAt(center)
   const dx=stacked?0:(right-left)*.5
   const dy=stacked?-.41*max(panel.offsetHeight,hormones.offsetHeight):0
   cam.setViewOffset(innerWidth,innerHeight,dx,dy,innerWidth,innerHeight)
   scene.fog.density=.13/max(box?65:8,distance)
   const pixels=innerHeight*4.8/distance
   renderer.shadowMap.enabled=!cheap&&distance<46
   plate.material=renderer.shadowMap.enabled?floorMaterial:lowFloor
   sun.target.position.set(a.x,a.y,1+a.z*(box?1:.55))
   sun.position.copy(sun.target.position).add(sunOffset)
   const radius=clamp(3.4+a.z*.8,4,11)
   Object.assign(shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius})
   shadow.camera.updateProjectionMatrix()
   flies.forEach(f=>f.hide())
   frame.flies.forEach((fly,i)=>{
     if(!flies[i])flies.push(makeFly(scene,fly.sex))
     const q=frame.subframes?.[i]
     const sample=q?q.subarray(part*data.body.nq,(part+1)*data.body.nq):undefined
     flies[i].pose(fly,frame.t,pixels,cheap,sample)
   })
   food.forEach((x,i)=>{if(frame.food[i]!==undefined)x.visible=frame.food[i]>0})
   renderer.render(scene,cam)
   if(!frames++)$('loading').style.display='none'
 }
 $('hormone').click()
 await $('neuro').onclick()
 reset(true);resize();requestAnimationFrame(render)
}
init().catch(e=>{$('loading').textContent='请使用支持 WebGL 2 的浏览器。'+e.message;console.error(e)})
