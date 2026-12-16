import {fruit} from './fruit.mjs'
import {interventions} from './interventions.mjs'
import {wallView} from './wall-view.mjs'
import {instrument} from './hormones.mjs'
import * as T from '../node_modules/three/build/three.module.js'
import {anatomy} from './body.mjs'
import {buildBrain} from './neural.mjs'
import {scenes} from './catalog.mjs'
const $=id=>document.getElementById(id),{abs,cos,sin,PI,min,max,exp}=Math
const clamp=(a,l,h)=>max(l,min(a,h))
const unpack=async b64=>new Response(new Blob([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
function surface(scene){
 const c=document.createElement('canvas');c.width=c.height=1024
 const ctx=c.getContext('2d')
 ctx.fillStyle='#dbe5df';ctx.fillRect(0,0,1024,1024)
 const data=ctx.getImageData(0,0,1024,1024)
 for(let j=0;j<data.data.length;j+=4){
   const l=(Math.random()-.5)*14
   for(let i=0;i<3;i++)data.data[j+i]+=l
 }
 ctx.putImageData(data,0,0)
 for(let x=32;x<1024;x+=64)for(let y=32;y<1024;y+=64){
  ctx.fillStyle='#638e832d';ctx.beginPath();ctx.arc(x,y,1.1,0,2*PI);ctx.fill()
  if(x%256===32&&y%256===32){ctx.fillRect(x-4,y-.5,8,1);ctx.fillRect(x-.5,y-4,1,8)}
 }
 const tex=new T.CanvasTexture(c)
 tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(48,48);tex.anisotropy=4
 const plate=new T.Mesh(new T.PlaneGeometry(768,768),new T.MeshStandardMaterial({map:tex,roughness:.82}))
 plate.receiveShadow=true;scene.add(plate)
 const frame=new T.Group();scene.add(frame)
 const rim=new T.MeshStandardMaterial({color:0x89a9a5,roughness:.24,metalness:.13,transparent:true,opacity:.42})
 for(const [x,y,w,h] of [[-52.35,0,.7,65.4],[52.35,0,.7,65.4],[0,-32.35,104,.7],[0,32.35,104,.7]]){
  const wall=new T.Mesh(new T.BoxGeometry(w,h,1.1),rim)
  wall.position.set(x,y,.55);frame.add(wall)
 }
 const ticks=[]
 for(let i=-51;i<=51;i++)for(const s of [1,-1])ticks.push(i,s*32,.01,i,s*(i%5?31.5:30.9),.01)
 for(let i=-31;i<=31;i++)for(const s of [1,-1])ticks.push(s*52,i,.01,s*(i%5?51.5:50.9),i,.01)
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(ticks,3))
 scene.add(new T.LineSegments(geo,new T.LineBasicMaterial({color:0x7e9b8d})))
 return plate
}
async function init(){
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
 const plate=surface(scene),barriers=wallView(scene)
 const floorMaterial=plate.material,lowFloor=new T.MeshBasicMaterial({map:plate.material.map,color:0xfff9e9})
 const [bytes,code,lod]=await Promise.all([unpack(data.mesh),unpack(data.worker),unpack(data.lod)])
 const makeFly=anatomy(data.body,bytes,lod),flies=[],food=[fruit(),fruit()]
 const dot=new T.Mesh(new T.SphereGeometry(1.65,40,28),new T.MeshStandardMaterial({color:0x2b3b3a,roughness:.4}))
 dot.castShadow=true
 scene.add(...food,dot)
 const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
 const worker=new Worker(url)
 let arena=false,subject=0,macro=false,stepPending=false
 const hormones=$('endocrine')
 const showLevels=instrument(i=>{
   subject=i;wide=false;pending=null
   worker.postMessage({subject,epoch})
   if(frame)status()
   dirty=true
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
 const args=new URLSearchParams(location.search),cut=$('intervention')
 for(const [key,label,help] of interventions){
  const option=new Option(label,key);option.title=help;cut.add(option)
 }
 let seed,swap=false,cycle=1
 function reset(reuse=false,keep=false,exchange=false){
  if(keep){cycle++;if(exchange)swap=!swap}
  else{cycle=1;swap=false}
  if(!reuse||seed===undefined)seed=crypto.getRandomValues(new Uint32Array(1))[0]
  cut.toggleAttribute('data-cut',cut.value!=='intact')
  cut.title=cut.selectedOptions[0].title+' · 同种子比较 '+seed

  id=+menu.value;epoch++;subject=0;closeUp(false);pending=null;stepPending=false;started=false;frame=null;dragBall=false;wide=false
  yaw=-1.09;tilt=.53;range=distance=8.8;center.set(-12,0,1.1)
  const spec=scenes[id]
  $('experience').hidden=!spec.memory
  $('repeat').disabled=$('swap').disabled=true
  $('trialStats').textContent='准备记录经验'
  arena=!!spec.walls
  barriers.set(spec)
  if(arena){
   yaw=-1.57;tilt=.81;center.set(5,0,1.8)
   distance=80
  }
  food.forEach((m,i)=>{m.visible=!!spec.food?.[i];if(m.visible)m.position.set(...spec.food[i],.02)})
  dot.visible=!!spec.lure;if(dot.visible)dot.position.set(...spec.lure,1.65)
  $('prev').disabled=$('next').disabled=$('start').disabled=true
  worker.postMessage({reset:id,seed,cut:cut.value,epoch,keep,swap})
  play(false)
 }
 function mini(){
  const c=ink;c.clearRect(0,0,268,158)
  c.save();c.translate(134,79);c.scale(2.38,-2.25)
  c.lineWidth=.6;c.strokeStyle='#bdcfc7';c.strokeRect(-52,-32,104,64)
  for(const x of [...food,dot])if(x.visible){
    c.fillStyle=x===dot?'#354442':'#efa235';c.beginPath();c.arc(x.position.x,x.position.y,x===dot?2.1:5.8,0,Math.PI*2);c.fill()
  }
  if(scenes[id].memory){
   c.save();c.scale(1,-1);c.fillStyle='#183f3b';c.font='bold 8px system-ui'
   c.fillText(swap?'B':'A',22,-10);c.fillText(swap?'A':'B',22,14);c.restore()
  }
  barriers.mini(c)
  if(scenes[id].wind){
   c.save();c.scale(1,-1);c.fillStyle='#196659';c.font='5px system-ui'
   c.fillText('← 风   10 mm/s',11,-24);c.restore()
  }
  frame.flies.forEach((a,i)=>{
   c.save();c.translate(a.x,a.y);c.rotate(a.yaw);c.fillStyle=i?'#a85c79':'#006b55';if(i===subject)c.scale(1.25,1.25)
   c.beginPath();c.moveTo(5,0);c.lineTo(-3.5,3);c.lineTo(-2,0);c.lineTo(-3.5,-3);c.fill();c.restore()
  })
  c.restore()
 }
 function status(){
  const a=frame.flies[subject],k=frame.tick
  const clock=String(Math.floor(k/6000)).padStart(2,'0')+':'+String(Math.floor(k/100)%60).padStart(2,'0')+'.'+String(k%100).padStart(2,'0')
  $('state').textContent=started?((k<frame.end?'回看 · ':run?'':'暂停 · ')+a.state):'待启动'
  document.querySelector('time').textContent=clock
  if(scenes[id].memory){
   const past=k<frame.end
   $('repeat').disabled=$('swap').disabled=past||k===0
   $('trialStats').textContent='第 '+cycle+' 轮 · '+a.changed+' 条突触改变'
   $('memorySignal').textContent='PAM '+a.pam.toFixed(2)+' · 效价 '+a.mbon.toFixed(2)
  }
  $('prev').disabled=k<=frame.first
  $('next').disabled=false
  $('position').textContent='#'+k
  $('seek').min=frame.first;$('seek').max=frame.end;$('seek').value=k
  $('latest').disabled=k===frame.end
  if(!hormones.hidden)showLevels(frame,subject)
  $('height').textContent=a.z.toFixed(1);$('velocity').textContent=a.v.toFixed(1)
  mini()
 }
 let lastStats=0
 worker.onerror=e=>{ $('loading').style.display='grid';$('loading').textContent='仿真加载失败：'+e.message }
 worker.onmessage=({data:m})=>{
   if(m.epoch!==epoch)return
  if(m.detail){
   const json=JSON.stringify({scene:scenes[id].name,seed,condition:cut.value,...m.detail},null,2)
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([json],{type:'application/json'}))
   link.download='cyber-fruitfly-'+seed+'-'+m.detail.tick+'.json'
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),2000)
   return
  }
   frame=m;dirty=true;barriers.update(frame)
   if(m.point)dot.position.set(m.point.x,m.point.y,m.point.z??1.65)
   if(m.stepped)stepPending=false
   if(!ready){ready=true;URL.revokeObjectURL(url)}
   $('start').disabled=false
   if(enabled&&m.neural)pending=m
   if(!run||m.t-lastStats>.08||m.t<lastStats||!m.t){status();lastStats=m.t}
 }
 scenes.forEach((s,i)=>menu.add(new Option(s.name,i)));menu.onchange=()=>{menu.blur();reset()}
 const key=args.get('scene')
 const sceneId=({wall:6,touch:10,chase:11,sweetener:12,plume:13,memory:14})[key]??Number(key)
 if(scenes[sceneId])menu.value=String(sceneId)
 if(interventions.some(([id])=>id===args.get('cut')))cut.value=args.get('cut')
 if(/^\d{1,10}$/.test(args.get('seed')))seed=Number(args.get('seed'))>>>0
 cut.onchange=()=>{cut.blur();reset(true)}
 function step(n){
   if(!frame)return
   const at=run?frame.tick:undefined
   started=true;play(false,false)
   worker.postMessage({epoch,step:n,seek:at})
 }
 function seek(tick){
   if(!frame)return
   started=true;play(false,false)
   worker.postMessage({epoch,seek:tick})
 }
 $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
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
  const target=new URL(location.href)
  target.search=new URLSearchParams({scene:id,seed,cut:cut.value})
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
  if(e.target instanceof HTMLSelectElement)return
  if(document.querySelector('dialog').open||e.altKey||e.metaKey||e.ctrlKey||!frame)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    if(!stepPending||!e.repeat){stepPending=true;step(e.key==='ArrowRight'?1:-1)}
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
   if(enabled&&pending&&brain){brain.update(pending.neural,pending.meters);pending=null}
   lastDraw=t
   const a=frame.flies[subject],aspect=cam.aspect
   // Reframe the visible area only; never move the simulated animal.
   const stacked=matchMedia('(max-width:760px) and (min-height:531px), (max-width:540px)').matches
   const left=hormones.hidden?0:hormones.offsetWidth+innerWidth*.03
   const right=panel.hidden?0:panel.offsetWidth+innerWidth*.03
   const span=stacked?innerWidth:innerWidth-left-right
   const fit=max(1,innerHeight*.89/span)
   const target=arena?max(60,84*innerHeight/span):wide?max(132,198*innerHeight/span):(macro?2.5:range)*max(fit,1.25/aspect)
   distance+=(target-distance)*(1-exp(-dt*6))
   focus.set(a.x,a.y,1.17+a.z)
   if(macro)focus.set(a.x+.86*cos(a.yaw),a.y+.86*sin(a.yaw),a.z+.96)
   if(arena)focus.set(5,0,1.8)
   if(wide)focus.set(0,0,2)
   if(!run||macro)center.copy(focus)
   else center.lerp(focus,1-exp(-dt*(wide?9:34)))
   if(abs(target-distance)>.01||center.distanceTo(focus)>.01)dirty=true
   const az=wide?-PI/2:macro?a.yaw-.94:yaw,el=wide?1.47:macro?.20:tilt
   cam.position.set(cos(el)*cos(az),cos(el)*sin(az),sin(el)).multiplyScalar(distance).add(center)
   cam.near=Math.max(.035,.025*distance);cam.far=distance+400
   cam.lookAt(center)
   const dx=stacked?0:(right-left)*.5
   const dy=stacked?-.41*max(panel.offsetHeight,hormones.offsetHeight):0
   cam.setViewOffset(innerWidth,innerHeight,dx,dy,innerWidth,innerHeight)
   scene.fog.density=.13/max(8,distance)
   const pixels=innerHeight*4.8/distance
   renderer.shadowMap.enabled=!cheap&&distance<46
   plate.material=renderer.shadowMap.enabled?floorMaterial:lowFloor
   sun.target.position.set(a.x,a.y,1+a.z*.55)
   sun.position.copy(sun.target.position).add(sunOffset)
   const radius=clamp(3.4+a.z*.8,4,11)
   Object.assign(shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius})
   shadow.camera.updateProjectionMatrix()
   flies.forEach(f=>f.hide())
   frame.flies.forEach((fly,i)=>{
     if(!flies[i])flies.push(makeFly(scene,fly.sex))
     flies[i].pose(fly,frame.t,pixels,cheap)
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
