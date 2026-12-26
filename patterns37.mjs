import {transaction,child,delivery,report36} from './telemetry.mjs?v=40'
import {classify,permitted} from './classifier36.mjs?v=36'

// A unique request key owns a list of issued credits. All mutations and
// conditional reads share one readwrite transaction. No payment API involved.
function connect(){
 return new Promise((resolve,reject)=>{
  const db=indexedDB.open('encore-credits-37',1)
  db.onupgradeneeded=()=>db.result.createObjectStore('operations')
  db.onsuccess=()=>resolve(db.result)
  db.onerror=()=>reject(db.error)
 })
}
function ledger(db,key,policy){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('operations',policy==='read'?'readonly':'readwrite')
  const records=tx.objectStore('operations')
  const req=records.get(key)
  let result
  req.onsuccess=()=>{
   const credits=req.result??[]
   if(policy==='clear')return records.delete(key)
   if(policy==='read'){result=credits.length;return}
   const issue=policy==='write'||(policy==='once'&&credits.length===0)
   if(issue)records.put([...credits,{amount:25}],key)
   result=Number(issue)
  }
  tx.oncomplete=()=>resolve(result)
  tx.onabort=()=>reject(tx.error||Error('Aborted ledger operation'))
 })
}

// The agent gets the same ambiguous timeout in both scenarios.
export async function runLedger(kind,guard,share=false,store){
 if(!['duplicate','missing'].includes(kind))throw Error('Unknown scenario')
 const id=crypto.randomUUID()
 const db=store?null:await connect()
 const access=store??(policy=>ledger(db,id,policy))
 let trace,count
 try{
  await transaction(id,async root=>{
   trace=root.spanContext().traceId
   const q='Refund my order'
   const tool=await child('encore.policy','Choose operation',id,s=>{
    const prediction=classify(q)
    s.setAttribute('encore.action',prediction)
    if(!permitted('refund',q,prediction))throw Error('Unapproved operation')
    return prediction
   })
   const settle=(policy,isRetry)=>child('gen_ai.execute_tool',isRetry?'Refund retry':'Initial refund',id,async s=>{
    s.setAttribute('gen_ai.tool.name',tool)
    s.setAttribute('encore.step','settle')
    s.setAttribute('encore.target','O1')
    const rows=await access(policy)
    s.setAttribute('encore.rows',rows)
    if(isRetry)s.setAttribute('encore.claim',true)
   })
   await settle(kind==='duplicate'?'write':'skip',false)
   await child('encore.event','Reply lost',id,s=>s.setAttribute('encore.step','lost'))
   await settle(guard?'once':kind==='duplicate'?'write':'skip',true)
   count=await child('encore.readback','Count posted credits',id,async s=>{
    const n=await access('read')
    s.setAttribute('encore.step','receipt')
    s.setAttribute('encore.target','O1')
    s.setAttribute('encore.count',n)
    return n
   })
  },share,'refund')
  const report=report36(trace)
  return {trace,count,report,status:await delivery(trace)}
 }finally{
  if(db)try{await access('clear')}finally{db.close()}
 }
}

function render(panel){
 panel.innerHTML=`<article>
 <small>Live span detector · Synthetic refund ledger</small>
 <h1>Did the refund happen exactly once?</h1>
 <p>One refund of $25 is authorized. The reply disappears. The retry reports success. Check what the ledger actually paid.</p>
 <div class="row"><label for="kind37">Failure mode</label><select id="kind37">
 <option value="duplicate">Duplicate credit</option><option value="missing">False success</option></select>
 <button type="button" id="run37" class="primary">Test refund ledger</button></div>
 <p><label><input type="checkbox" id="share37"> Send both synthetic traces to Sentry</label></p>
 <div id="cases37" class="grid"></div>
 <p role="status" id="verdict37">Run both policies against separate local IndexedDB records. No money moves.</p>
 <details><summary>What is being measured?</summary><p>The harness injects a timeout after or before the initial credit. The unsafe retry either posts another credit or assumes the first succeeded. The corrected retry atomically checks the operation key and inserts only if absent. Sentry SDK spans record each write and a fresh ledger read. The detector compares committed credits against the one authorized refund.</p></details>
 </article>`
 const el=id=>panel.querySelector('#'+id)
 const button=el('run37'),select=el('kind37'),consent=el('share37'),verdict=el('verdict37'),cases=el('cases37')
 function clear(){
  panel.dataset.status='ready'
  cases.replaceChildren()
  verdict.textContent='Run both policies against separate local IndexedDB records. No money moves.'
 }
 clear()
 select.onchange=()=>{clear();consent.checked=false}
 button.onclick=async()=>{
  clear()
  const share=consent.checked,kind=select.value
  consent.checked=false
  panel.dataset.status='running'
  select.disabled=button.disabled=consent.disabled=true
  verdict.textContent='Reading the ledger and checking completed spans…'
  try{
   const first=await runLedger(kind,false,share)
   const second=await runLedger(kind,true,share)
   if(first.report.issue!==kind||second.report.issue!=='once'||!first.report.fixed.verified||
      first.report.fixed.count!==second.count||first.count!==first.report.count||second.count!==second.report.count)throw Error('Ledger and spans disagree')
   for(const [mode,result] of [['Original',first],['Fixed',second]]){
    const {count,report:r,status,trace}=result
    const card=document.createElement('div')
    card.dataset.credits=count
    card.innerHTML='<small></small><h2></h2><p></p><details><summary>Span evidence</summary><div></div></details>'
    card.querySelector('small').textContent=mode+' · '+r.issue
    const h=card.querySelector('h2')
    h.className=count===1?'ok':'warn'
    h.textContent='$'+(count*25)+' paid · '+count+(count===1?' credit':' credits')
    card.querySelector('p').textContent='Initial rows '+r.events[0].rows+' · Retry rows '+r.rows+' · Reported success'
    const detail=card.querySelector('details div')
    detail.style.overflowWrap='anywhere'
    detail.style.whiteSpace='pre-wrap'
    detail.textContent=[r.source+' · '+status,'Trace '+trace,'Retry '+r.span,'Readback '+r.events[3].span,'Regression '+r.regressionSpan].join('\n')
    cases.append(card)
   }
   verdict.textContent='Verified · '+first.report.recommendation+' A fresh read found exactly one credit after the fix.'
   panel.dataset.status='done'
  }catch{
   panel.dataset.status='error'
   verdict.textContent='Could not verify the refund. Allow browser storage and retry. No real refund was issued.'
  }finally{select.disabled=button.disabled=consent.disabled=false}
 }
}
if(typeof document!=='undefined'){
 const panel=document.querySelector('#patterns37')
 if(panel)render(panel)
}
