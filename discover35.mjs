/* Standalone finite model. A purchase ID belongs to one checkout forever.
   The observer reads the append-only journal, independently of receipt fields. */
const graph={release:[],reply:['release'],sale:['release'],lookup:['release'],delay:['reply'],retry:['reply']}
const names={release:'Cancel purchase 1',reply:'Reply lost',sale:'Book purchase 2',lookup:'Read seats',delay:'Model delay',retry:'Retry'}
export const checks=['Seats','Buyer','Receipt','Purchase ID']
export function legal(order){
 const done=new Set()
 for(const e of order){
  if(!Object.hasOwn(graph,e)||done.has(e)||!graph[e].every(x=>done.has(x)))return false
  done.add(e)
 }
 return done.has('sale')&&done.has('reply')&&(!done.has('delay')||order.indexOf('retry')>order.indexOf('delay'))
}
export function* orders(path=[]){
 if(legal(path))yield path
 for(const [event,deps] of Object.entries(graph)){
  if(!path.includes(event)&&deps.every(x=>path.includes(x)))yield* orders([...path,event])
 }
}
export function observe(journal){
 return journal.some(change=>change.operation==='delete'&&change.purchase!==1)
}
export function replay({order,buyer,reused,check}){
 if(!legal(order)||!checks.includes(check)||!['Ada','Ben'].includes(buyer)||typeof reused!=='boolean')throw Error('Invalid case')
 let row={purchase:1,owner:'Ada',receipt:'R1'}
 const journal=[]
 let affected=0,prior
 for(const e of order){
  if(e==='sale'){
   row={purchase:2,owner:buyer,receipt:reused?'R1':'R2'}
   journal.push({operation:'insert',purchase:2})
  }
  if(e==='retry')prior=row
  if((e==='release'||e==='retry')&&row){
   const permits=[true,row.owner==='Ada',row.owner==='Ada'&&row.receipt==='R1',row.purchase===1]
   if(permits[checks.indexOf(check)]){
    journal.push({operation:'delete',purchase:row.purchase})
    row=null
    if(e==='retry')affected++
   }
  }
 }
 return {journal,wrong:observe(journal),survivor:row?.purchase,prior,affected}
}
export function minimize(test){
 if(!replay(test).wrong)throw Error('Expected a failing case')
 const candidates=[]
 for(let m=1;m<2**test.order.length;m++){
  const order=test.order.filter((_,i)=>m&(1<<i))
  if(legal(order))candidates.push(order)
 }
 return candidates.sort((a,b)=>a.length-b.length).find(order=>replay({...test,order}).wrong)
}
export function search(){
 const rows=[]
 for(const order of orders())for(const buyer of ['Ada','Ben'])for(const reused of [true,false])for(const check of checks){
  const test={order,buyer,reused,check}
  rows.push({...test,...replay(test)})
 }
 return rows
}
function render(root){
 const rows=search(),fail=rows.filter(r=>r.wrong)
 const minima=new Set(fail.map(r=>minimize(r).join(',')))
 const summary=checks.map(check=>{
  const group=rows.filter(r=>r.check===check)
  return '<dt>'+check+'</dt><dd>'+group.filter(r=>r.wrong).length+' / '+group.length+'</dd>'
 }).join('')
 root.innerHTML=`<article>
 <small>Automatic failure discovery · Simulation</small>
 <h2>What if Ada gets the same receipt number again?</h2>
 <p>Exhausting ${[...orders()].length} legal event orders across two buyers, two receipt choices and four checks found ${fail.length} wrong deletions in ${rows.length} evaluations. These are constructed cases, not incident rates.</p>
 <h3>Wrong deletions by write check</h3><dl>${summary}</dl>
 <p>Removing events while preserving the failure leaves ${minima.size} shortest orders. Replay either one with Ada and a recycled R1.</p>
 <div class="row"><button class="primary" type="button" id="replay35">Replay shortest case</button><button id="switch35" type="button">Other order</button></div>
 <div role="status" id="result35"></div>
 <details><summary>What counts as a failure?</summary><p>A journal records the purchase behind each deletion. Only purchase 1 was authorized. The seat check ignores ownership. The receipt check also requires the buyer. A purchase ID is never recycled.</p>
 <p>The first cancellation commits before checkout or reply. A retry follows a lost reply. An optional model delay fits between them. A read can occur anywhere after commit. Without a retry the reply is acknowledged. Only orders with a checkout are included. The minimum is specific to this model. All events run locally without model calls or Sentry uploads.</p></details>
 </article>`
 const options=[...minima].map(key=>fail.filter(r=>r.check==='Receipt'&&minimize(r).join(',')===key).sort((a,b)=>b.order.length-a.order.length)[0])
 let index=0
 function show(short){
  const example=options[index]
  const order=short?minimize(example):example.order
  const path=order.map(e=>names[e]).join(' → ')
  const cards=['Receipt','Purchase ID'].map(check=>{
   const r=replay({...example,order,check})
   return `<div><h3>${check}</h3><p>Target 1 · Found ${r.prior.purchase}<br>Receipt ${r.prior.receipt} · ${r.affected} rows deleted</p><b class="${r.wrong?'warn':'ok'}">Purchase 2 ${r.survivor===2?'survives':'lost'}</b></div>`
  }).join('')
  root.querySelector('#result35').innerHTML=`<p class="strip">Case ${index+1} · ${short?'Shortest':'Original'} · ${order.length} events<br>${path}</p><div class="grid">${cards}</div>`
 }
 root.querySelector('#replay35').onclick=()=>show(true)
 root.querySelector('#switch35').onclick=()=>{index=(index+1)%options.length;show(false)}
 show(false)
}
if(typeof document!=='undefined'){
 const root=document.querySelector('#discover35')
 if(root)render(root)
}
