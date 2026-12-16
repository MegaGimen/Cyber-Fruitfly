const $=id=>document.getElementById(id)
const rows=[
 ['状态','state'],['胰岛素','insulin'],['AKH','akh'],['酪胺','taRatio'],['Dh31','dh31'],
 ['性肽 SP','sp','F'],['交配饱足','satiety'],['卵负荷','load','F'],
 ['能量','energy'],['饥饿响应','hunger'],['口器 MN9','mn'],['嗉囊储量','crop'],['求偶 pIP10','pip','M'],
 ['接受 vpoDN','vpo','F'],['产卵 oviDN','ovi','F']
]
export function instrument(change){
 let signature='',buttons=[],cells=[]
 return (frame,selected)=>{
  const flies=frame.flies
  const key=flies.map(f=>f.sex).join('')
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
   cells=rows.map(([label,k,sex])=>{
    const tr=document.createElement('tr')
    if(sex&&!flies.some(f=>f.sex===sex))return flies.map(()=>null)
    if([1,8].includes(rows.findIndex(r=>r[1]===k)))tr.className='group'
    tr.innerHTML='<td>'+label+'</td>'
    $('levels').append(tr)
    return flies.map(f=>{
     const td=tr.insertCell()
     if(sex&&sex!==f.sex){td.textContent='—';return null}
     td.innerHTML=k==='state'?'<span></span>':'<span></span><i><u></u></i>'
     return {td,value:td.firstChild,bar:td.querySelector('u')}
    })
   })
  }
  flies.forEach((f,i)=>{
   buttons[i].classList.toggle('chosen',selected===i)
   buttons[i].setAttribute('aria-pressed',String(selected===i))
   rows.forEach(([,k],j)=>{
    const cell=cells[j][i];if(!cell)return
    cell.td.classList.toggle('focus',i===selected)
    const val=f.h[k]??f[k]
    cell.value.textContent=k==='state'?(frame.tick===0?'待启动':f.pair?'配对':val):val.toFixed(3)
    if(cell.bar)cell.bar.style.width=Math.min(100,val*100)+'%'
   })
  })
 }
}
