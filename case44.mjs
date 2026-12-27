const $=selector=>document.querySelector(selector)
const controls=[...document.querySelectorAll('#controls button')]
controls.forEach((button,index)=>{
 button.disabled=false
 button.onclick=()=>{
  const src=index?'cancel-after.jpg':'cancel-before.jpg'
  controls.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
  $('#shot').src=src
  $('#full').href=src
  $('#shot').alt=index?'Guarded Sentry SQL span showing no deletion. Open full size.':'Original Sentry SQL span showing the replacement deletion. Open full size.'
  $('#caption').textContent=index?'d457c331 · Target R1 · Found R2 · 0 rows deleted':'7bb07f3a · Target R1 · Found R2 · 1 row deleted'
 }
})
const key=$('#key'),result=$('#outcome')
try{
 const response=await fetch('olist44.json')
 if(!response.ok)throw Error('No audit')
 const {shadow,pairs}=await response.json()
 const labels=['buyer','products','sellers','prices','freight','receipt']
 if(pairs!==18||shadow.length!==labels.length||!shadow.every((r,i)=>r.through===labels[i]&&
    r.authorized_deletes===pairs && Number.isInteger(r.stale_deletes)&&r.stale_deletes>=0&&
    r.stale_deletes<=(i?shadow[i-1].stale_deletes:pairs)))throw Error('Invalid audit')
 for(const row of shadow){
  const tr=$('tbody').insertRow()
  for(const value of [row.through==='receipt'?'Order ID':row.through,row.stale_deletes,row.authorized_deletes]){
   tr.insertCell().textContent=value
  }
 }
 function render(){
  const {stale_deletes:lost,authorized_deletes:valid}=shadow[key.selectedIndex]
  $('#tiles').replaceChildren(...Array.from({length:pairs},(_,i)=>{
   const tile=document.createElement('span')
   tile.className=i<lost?'lost':''
   tile.textContent=i<lost?'×':'✓'
   return tile
  }))
  result.textContent=lost+' of '+pairs+' later orders wrongly deleted in replay'
  result.className=lost?'':'safe'
  $('#valid').textContent='Valid cancellations allowed · '+valid+' of '+pairs
 }
 key.addEventListener('change',render)
 render()
 key.disabled=false
}catch{
 result.textContent='Audit unavailable. Use the aggregate results link below or reload.'
}
