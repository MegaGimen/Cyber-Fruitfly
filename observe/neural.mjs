// Orthographic projection of MaleCNS skeletons. Rotation rebuilds the raster,
// activity only revisits the covered pixels (no second WebGL context).
export function buildBrain(buffer){
 const panel=document.getElementById('brain'),canvas=document.getElementById('neural')
 const c=canvas.getContext('2d')
 const [nv,ne]=new Int32Array(buffer,0,2)
 const cloud=new Int16Array(buffer,8,nv*3),seg=new Int16Array(buffer,8+nv*6,ne*4)
 const centres=new Int16Array(buffer,8+nv*6+ne*8)
 const mode=document.getElementById('spikesButton')
 const status=document.getElementById('spikesValue')
 let raster,showSpikes=document.body.classList.contains('whole'),index
 function legend(){
    mode.setAttribute('aria-pressed',String(showSpikes))
    mode.textContent=showSpikes?'全图脉冲':'局部活动'
 }
 mode.onclick=()=>{showSpikes=!showSpikes;legend();paint()}
 legend()
 const bars=document.getElementById('meters')
 const tabs=[...document.querySelectorAll('#meterTabs button')]
 const labels=[['视觉','嗅觉','足节律','肌放电'],['DNa10','胸振 Hz','左翼','右翼'],['MN9','吞咽','IN1','嗉囊口'],['MDN','退步','跳肌','IPC'],['EPG','hΔC','FC2','转向'],['热 VP2','冷 VP3','干 VP4','湿 VP5'],['唤醒 OA','抬翼','跳肌','触地抑制'],['背侧压力','翻身驱动','负荷整合','抓附增强']]
 labels.push(['正面占据','L2 输入','L2 瞬变','起飞抑制'])
 labels.push(['OA 脉冲','PAM 占据','去抑制','回传峰值'])
 let tab=0,last=new Float32Array(labels.length*4)
 bars.innerHTML=labels[0].map(()=>'<div><span>0.00</span><b></b><i><u></u></i></div>').join('')
 const texts=bars.querySelectorAll('span'),fills=bars.querySelectorAll('u'),caption=bars.querySelectorAll('b')
 function read(){
  for(let i=0;i<4;i++){
   const idx=4*tab+i,v=last[idx]
   texts[i].textContent=v==null?'—':v.toFixed(idx===5||idx===36?0:idx===35?3:2)
   const limit=idx===5?260:idx===6||idx===7?1.35:idx===35?.33:idx===36?10:1
   fills[i].style.width=Math.min(100,Math.abs(v??0)*100/limit)+'%'
  }
 }
 function select(k){
  tab=k
  tabs.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(tab===i)))
  caption.forEach((e,i)=>e.textContent=labels[k][i])
  read()
 }
 tabs.forEach((btn,i)=>btn.onclick=()=>select(i))
 select(0)
 let tilt=-.32,spin=.05,base,frame,coords,units,alpha,ref
 let levels=new Float32Array(0)
 function draw(){
   if(panel.hidden)return
   const w=canvas.width=Math.round(canvas.clientWidth*1.25),h=canvas.height=Math.round(canvas.clientHeight*1.25)
   if(!w||!h)return
   const scale=Math.min(w/800,h/790)
   const {cos,sin,round}=Math
   function project(arr,i){
    const x=arr[i]/8-390,y=250-arr[i+1]/8,z=500-arr[i+2]/8
    const zz=sin(tilt)*y+cos(tilt)*z
    return [w/2+scale*(cos(spin)*x+sin(spin)*zz),h/2-scale*(cos(tilt)*y-sin(tilt)*z)]
   }
   const density=new Float32Array(w*h),pixels=[],idx=[],opacity=[]
   function stamp(x,y,group,power){
    const x0=Math.floor(x),y0=Math.floor(y)
    if(x0<0||x0>=w-1||y0<0||y0>=h-1)return
    for(let j=0;j<2;j++)for(let i=0;i<2;i++){
     const p=(y0+j)*w+x0+i,v=(1-Math.abs(x-x0-i))*(1-Math.abs(y-y0-j))*power
     if(group<0)density[p]+=v
     else if(v>.01){pixels.push(p);idx.push(group);opacity.push(v)}
    }
   }
   for(let i=0;i<cloud.length;i+=3){
    const [x,y]=project(cloud,i)
    stamp(x,y,-1,1)
   }
   frame=c.createImageData(w,h)
   const data=frame.data
   for(let p=0;p<density.length;p++){
    const s=1-Math.exp(-density[p]*.34)
    data.set([10+s*92,33+s*144,40+s*162,255],4*p)
   }
   for(let i=0;i<seg.length;i+=8){
    const [x,y]=project(seg,i),[u,v]=project(seg,i+4)
    const steps=Math.max(1,round(Math.hypot(x-u,y-v)))
    for(let k=0;k<=steps;k++)stamp(x+(u-x)*k/steps,y+(v-y)*k/steps,seg[i+3],k===0?1.2:.65)
   }
   coords=Uint32Array.from(pixels);units=Uint16Array.from(idx);alpha=Float32Array.from(opacity)
   base=data.slice()
   // Reproject all skeleton centroids only on rotation or resize.
   if(document.body.classList.contains('whole')){
     index=new Int32Array(centres.length/3)
     for(let i=0;i<index.length;i++){
       const [x,y]=project(centres,i*3)
       index[i]=x<2||y<2||x>w-3||y>h-3?-1:4*(round(x)+w*round(y))
     }
   }
   paint()
 }
 function paint(){
   if(!frame||panel.hidden)return
   const p=frame.data;p.set(base)
   if(showSpikes&&index){
     if(raster)for(const e of raster){
       const xy=index[e&262143]
       if(xy<0)continue
       const motor=e>>25,sensory=e>>24&1,fired=e>>18&63
       const intensity=(.95+.24*fired)*(motor?1.35:sensory?.45:1)
       const r=motor?255:sensory?29:196,g=motor?110:sensory?169:224,b=motor?47:sensory?194:105
       const radius=motor?2:1
       for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++){
          const k=xy+4*(i+j*frame.width),level=intensity/(1+2*(i*i+j*j))
          p[k]+=level*r;p[k+1]+=level*g;p[k+2]+=level*b
       }
     }
   }else for(let i=0;i<coords.length;i++){
    const id=units[i],k=coords[i]*4,s=alpha[i]*(levels[id]||0)
    if(s<.003)continue
    if(id>=285){p[k]+=s*165;p[k+1]+=s*65;p[k+2]+=s*18}
    else{p[k]+=s*12;p[k+1]+=s*150;p[k+2]+=s*107}
   }
   c.putImageData(frame,0,0)
 }
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
 canvas.onpointermove=e=>{
  if(!canvas.hasPointerCapture(e.pointerId))return
  spin+=e.movementX*.012;tilt+=e.movementY*.012
  if(!ref)ref=requestAnimationFrame(()=>{ref=0;draw()})
 }
 function update(rates,meters,events,summary){
  raster=events
  if(summary){
    status.textContent=summary.fired+' 脉冲 · 运动 '+summary.motor
    status.title='10 ms 内全部细胞的脉冲总数和运动细胞子集 · 其中感觉 '+summary.sensory+' · 累计有 '+summary.active+' 个细胞至少放电一次'
  }
  if(!rates||panel.hidden)return
  if(levels.length!==rates.length)levels=new Float32Array(rates.length)
  for(let j=0;j<rates.length;j++)levels[j]=Math.min(1,Math.abs(rates[j])*(j<283?7:1))
  last=meters;read()
  paint()
 }
 draw()
 return {update,draw}
}
