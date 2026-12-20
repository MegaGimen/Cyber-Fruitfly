import {pumpVolume,mealNL} from '../endocrine/hydration.mjs'
const $=id=>document.getElementById(id)
const rows=[
 ['状态','state'],['胰岛素','insulin'],['AKH','akh'],['酪胺','taRatio'],['Dh31','dh31'],
 ['性肽 SP','sp','F'],['交配饱足','satiety'],['卵负荷','load','F'],
 ['能量','energy'],['饥饿响应','hunger'],['口器 MN9','mn'],['口中液量','mouthVolume'],['吞咽次数','sips'],['嗉囊储量','crop'],['求偶 pIP10','pip','M'],
 ['饮水 nL','pureNL'],['吸收水 nL','absorbedNL'],['ISN','isn'],['BiT 候选','biT'],
 ['内钟 h','clockHour'],['睡眠压力','sleepPressure'],['唤醒驱动','arousalGate'],['ER5','er5'],['运动余量','capacity'],['热损伤','heatInjury'],
 ['头部尘量','debris'],['左胸尘量','leftDust'],['右胸尘量','rightDust'],['气味透过','odorAccess'],
 ['接受 vpoDN','vpo','F'],['产卵 oviDN','ovi','F']
]
export function instrument(change,replaySwallow){
 let signature='',buttons=[],cells=[],display=rows
 return (frame,selected)=>{
  const flies=frame.flies
  const ingestion=!!(frame.physics&&frame.food.length)
  const key=flies.map(f=>f.sex).join('')+(ingestion?'1':'0')+(flies[0].fluid?'w':'')+(flies[0].notumDust?'dust':'')
  if(signature!==key){
   signature=key
   const tr=document.createElement('tr')
   tr.innerHTML='<th>个体</th>'
   buttons=flies.map((fly,i)=>{
    const th=document.createElement('th'),btn=document.createElement('button')
    btn.textContent=fly.sex==='M'?'雄蝇':'雌蝇'
    btn.onclick=()=>change(i)
    tr.append(th);th.append(btn);return btn
   })
   $('individuals').replaceChildren(tr)
   $('levels').replaceChildren()
   const focus=flies[0].notumDust?['debris','leftDust','rightDust','odorAccess']:flies[0].fluid?['mouthVolume','sips','pureNL','absorbedNL','isn','biT']:['clockHour','sleepPressure','arousalGate']
   const top=['state',...focus]
   display=[...top.map(k=>rows.find(r=>r[1]===k)),...rows.filter(([,k])=>!top.includes(k))]
   cells=display.map(([label,k,sex])=>{
    const tr=document.createElement('tr')
    if(['leftDust','rightDust','debris','odorAccess'].includes(k)&&!flies[0].notumDust)return flies.map(()=>null)
    if(['clockHour','sleepPressure','arousalGate','er5','capacity','heatInjury'].includes(k)&&!frame.physics)return flies.map(()=>null)
    if(['pureNL','absorbedNL','isn','biT'].includes(k)&&!flies[0].fluid)return flies.map(()=>null)
    if(!ingestion&&(k==='sips'||k==='mouthVolume'))return flies.map(()=>null)
    if(sex&&!flies.some(f=>f.sex===sex))return flies.map(()=>null)
    if(['insulin','energy'].includes(k))tr.className='group'
    if(flies[0].fluid && k==='mouthVolume')label='口中 nL'
    if(flies[0].fluid && k==='crop')label='嗉囊 nL'
    tr.innerHTML='<td>'+label+'</td>'
    $('levels').append(tr)
    return flies.map((f,i)=>{
     const td=tr.insertCell()
     if(sex&&sex!==f.sex){td.textContent='—';return null}
     if(k==='sips'){
       const value=document.createElement('button')
       value.className='sip'
       value.title='回看最近一次吞咽前的口器动作'
       value.onclick=()=>replaySwallow(i)
       td.append(value)
       return {td,value}
     }
     td.innerHTML=k==='state'||k==='clockHour'||k.endsWith('NL')?'<span></span>':'<span></span><i><u></u></i>'
     return {td,value:td.firstChild,bar:td.querySelector('u')}
    })
   })
  }
  flies.forEach((f,i)=>{
   buttons[i].classList.toggle('chosen',selected===i)
   buttons[i].setAttribute('aria-pressed',String(selected===i))
   display.forEach(([,k],j)=>{
    const cell=cells[j][i];if(!cell)return
    cell.td.classList.toggle('focus',i===selected)
    const val=f.h[k]??f[k]
    if(k==='sips'){
      cell.value.disabled=f.lastSwallow==null||f.lastSwallow<frame.first
      cell.value.textContent=String(val)+(cell.value.disabled?'':' ↶')
      return
    }
    if(k==='energy'&&f.reserves){
      const r=f.reserves
      cell.td.title='能量占满储备的比例 · 可用糖 '+r.sugar.toFixed(4)+' · 糖原 '+r.glycogen.toFixed(4)+' · 脂质 '+r.lipid.toFixed(4)+' · 已吸收蛋白（模型单位）'+r.amino.toFixed(4)
    }
    const scaled=f.fluid&&(k==='mouthVolume'||k==='crop')?val*mealNL:val
    cell.value.textContent=k==='state'?(frame.tick===0?'待启动':f.pair?'配对':val):scaled.toFixed(3)
    if(cell.bar)cell.bar.style.width=Math.min(100,val*100/(k==='mouthVolume'?(f.fluid?pumpVolume:.077):k==='crop'&&f.fluid?374/mealNL:1))+'%'
   })
  })
 }
}
