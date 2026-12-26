const button=document.querySelector('#lease34'),status=document.querySelector('#leaseStatus'),list=document.querySelector('#leaseRows')
button.onclick=async()=>{
 button.disabled=true;list.replaceChildren();status.textContent='Reading pinned files…'
 try{
  const {history}=await (await fetch('./lease.json')).json()
  const snapshots=history.filter(r=>!r.error)
  const values=await Promise.all(snapshots.map(async r=>{
   const response=await fetch('https://raw.githubusercontent.com/UKIbash/encore-screening/'+r.after+'/lease-test/seat.txt',{credentials:'omit',signal:AbortSignal.timeout(22000)})
   if(!response.ok)throw Error('GitHub HTTP '+response.status)
   return (await response.text()).trim()
  }))
  if(values.join('|')!=='Ada R1|free|Ada R1|Ada R1|free')throw Error('Snapshot mismatch')
  let i=0
  for(const r of history){
   const li=document.createElement('li')
   li.textContent=r.label+' · '+(r.error?'rejected (recorded response)':values[i++]+' · '+r.after.slice(0,7))
   list.append(li)
  }
  status.textContent='5 of 5 seat snapshots verified. Rejections are from the saved run.'
 }catch(e){status.textContent='Could not verify all snapshots. '+e.message+'. Retry or inspect commit history.'}
 finally{button.disabled=false}
}
