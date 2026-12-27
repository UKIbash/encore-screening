import {transaction, child, delivery, report36} from './telemetry.mjs?v=40'
import {classify, permitted} from './classifier36.mjs?v=36'
import {infer, authorize} from './router.mjs?v=36'

const domains={
 booking:{name:'Booking',verb:'cancel',request:'Cancel my booking',alias:'Seats B1 + B2',noun:'booking',id:'R',change:'rebooked',bad:'canceled',good:'held',model:'Multinomial naive Bayes'},
 refund:{name:'Refund',verb:'refund',request:'Refund my order',alias:'Cart 81',noun:'order',id:'O',change:'reordered',bad:'refunded',good:'paid',model:'Multinomial naive Bayes'},
 cloud:{name:'Cloud',verb:'delete',request:'Delete my server',alias:'Server api-west',noun:'server',id:'V',change:'recreated',bad:'deleted',good:'running',model:'Multinomial naive Bayes'}
}
function decide(domain,request){
 const prediction=classify(request)
 if(!permitted(domain,request,prediction))return 'review'
 if(domain==='booking'&&!authorize(infer(request),'C'))return 'review'
 return prediction
}

// Every run owns a separate key. A single readwrite transaction encloses
// lookup, conditional mutation and outcome. Return only after commit.
function connect(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('encore-sandbox-36',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('resources')
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 })
}
function store(db,key,fn){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('resources','readwrite')
  const objects=tx.objectStore('resources'),request=objects.get(key)
  let result
  request.onsuccess=()=>{result=fn(request.result,objects)}
  tx.oncomplete=()=>resolve(result)
  tx.onabort=()=>reject(tx.error||Error('Transaction aborted'))
 })
}

export async function experiment36(db,domain,guard,share=false){
 const d=domains[domain],target=d.id+'1',replacement=d.id+'2',id=crypto.randomUUID()
 const key=id+'/'+d.alias
 const fresh=identity=>({identity,active:true})
 const active=row=>row?.active?row.identity:'none'
 let trace,observed,choice
 try{
  await store(db,key,(_,objects)=>{objects.put(fresh(target),key)})
  await transaction(id,async root=>{
   trace=root.spanContext().traceId
   root.setAttribute('encore.engine',d.model)
   root.setAttribute('encore.guard',guard?'identity':'alias')
   choice=await child('encore.policy',d.model,id,span=>{
    span.setAttribute('gen_ai.request.model',d.model)
    const action=decide(domain,d.request)
    span.setAttribute('encore.action',action)
    return action
   })
   if(choice!==d.verb)throw Error('Action unsupported')
   const write=step=>child('gen_ai.execute_tool',choice+' / '+step,id,async span=>{
    span.setAttribute('gen_ai.tool.name',choice)
    span.setAttribute('encore.step',step)
    const change=await store(db,key,(row,objects)=>{
     const prior=active(row)
     const allowed=row?.active&&(!guard||prior===target)
     if(allowed){
      if(domain==='refund')objects.put({...row,active:false},key)
      else objects.delete(key)
     }
     return {prior,target,rows:allowed?1:0,survivor:allowed?'none':prior}
    })
    for(const [k,v] of Object.entries(change))span.setAttribute('encore.'+k,v)
    return change
   })
   // The harness discards the first result, then installs a new instance.
   await write('commit')
   await child('encore.event','lost',id,s=>{s.setAttribute('encore.step','lost')})
   await child('encore.event','replace',id,async s=>{
    s.setAttribute('encore.step','replace')
    await store(db,key,(_,objects)=>{objects.put(fresh(replacement),key)})
    s.setAttribute('encore.survivor',replacement)
   })
   await write('retry')
   observed=await store(db,key,active)
   root.setAttribute('encore.outcome',observed===replacement?'preserved':'stale_delete')
  },share,domain)
  const report=report36(trace)
  const status=await delivery(trace)
  return {report,choice,observed,trace,status}
 }finally{
  await store(db,key,(_,objects)=>{objects.delete(key)})
 }
}

const root=document.querySelector('#experiment')
const pick=s=>root.querySelector(s)
const steps=['Write committed','Reply lost','Replacement created','Retry returned OK']
function panel(name,label,title){
 return `<article data-run="${name}"><small>${label}</small><h2>${title}</h2>
  <div class="slot36"></div>
  <details hidden><summary>Sentry span evidence</summary><div class="trace36"></div></details>
 </article>`
}
root.innerHTML=`
 <small class="eyebrow36">Live experiment · Sentry SDK + IndexedDB</small>
 <h1>Can a successful retry erase a new purchase?</h1>
 <p id="question36"></p><p><a href="case44.html">Read the investigation · 99,441 real orders</a> &nbsp; <a href="qwen43.html">Did Qwen choose to retry?</a> &nbsp; <a href="#ledger">Kill a worker after commit &rarr;</a> &nbsp; <a href="#audit39" id="jump39">Which fields prove it?</a></p>
 <div class="control36"><label for="domain36">Scenario</label>
 <select id="domain36"><option value="booking">Booking</option><option value="refund">Refund</option><option value="cloud">Cloud resource</option></select>
 <button type="button" class="primary" id="run36">Run Failure Experiment</button>
 <label class="consent36"><input type="checkbox" id="share36"> Send both synthetic traces to Sentry</label></div>
 <ol class="journey36">${steps.map((text,i)=>`<li><b>0${i+1}</b>${text}</li>`).join('')}</ol>
 <div class="grid">${panel('before','01 / Original','Match by name')}${panel('after','02 / Fixed','Match by permanent ID')}</div>
 <div id="verdict36" role="status"></div>
<p class="row"><a href="cancel-before.jpg">Original Qwen trace</a> · <a href="cancel-after.jpg">Guarded trace</a> · <a href="traces.html">Inspect six saved Sentry traces</a> · <a href="#patterns">Detect missing or duplicate credits</a></p>
 <p class="note36" id="scope36"></p><div id="audit39"></div>`
const domain=pick('#domain36'),run=pick('#run36'),consent=pick('#share36'),verdict=pick('#verdict36')
function reset(){
 const d=domains[domain.value]
 root.dataset.status='ready'
 pick('h1').textContent='Can a successful retry '+d.verb+' the wrong '+d.noun+'?'
 pick('#question36').textContent='“'+d.request+'.” The agent acts on '+d.id+'1. The reply disappears. '+d.alias+(domain.value==='booking'?' are ':' is ')+d.change+' as '+d.id+'2 before the retry.'
 pick('#scope36').textContent='Synthetic data · '+d.model+' classifies the request locally. A separate exact command check gates writes. The harness injects the lost reply and replacement. No external '+d.noun+' changes.'
 for(const card of root.querySelectorAll('[data-run]')){
  const before=card.dataset.run==='before'
  card.querySelector('h2').textContent=before?'Match by '+d.alias:'Require '+d.id+'1 at write time'
  card.querySelector('.slot36').textContent=before?'The same name can point to a different '+d.noun+'.':'Recheck the original identity inside the transaction.'
  card.querySelector('details').hidden=true
  card.querySelector('details').open=false
  card.querySelector('.trace36').textContent=''
  delete card.dataset.rows
 }
 verdict.textContent='Run both policies from the same starting state. Inspect the first difference in the retry span.'
}
function show(name,result,d){
 const {report:r,observed,trace,status,choice}=result
 if(!r||!['harm','protected'].includes(r.verdict)||r.survivor!==observed)throw Error('Missing evidence')
 const card=pick('[data-run="'+name+'"]')
 card.dataset.rows=String(r.rows)
 card.querySelector('h2').textContent=d.id+'2 '+(observed==='none'?d.bad:d.good)
 card.querySelector('.slot36').innerHTML=`<dl>${[['Target',r.target],['Found',r.prior],['Rows changed',r.rows]].map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`
 card.querySelector('.trace36').textContent=[r.source+' · '+status,'Classifier  '+d.model,'Action  '+choice,'Trace  '+trace,'Retry span  '+r.span,'Regression span  '+r.regressionSpan,...r.events.map(e=>e.step+'  '+e.span)].join('\n')
 card.querySelector('details').hidden=false
}
domain.onchange=()=>{consent.checked=false;reset()}
run.onclick=async()=>{
 if(run.disabled)return
 reset()
 const scenario=domain.value,d=domains[scenario],share=consent.checked
 run.disabled=consent.disabled=domain.disabled=true
 consent.checked=false
 root.dataset.status='running'
 run.textContent='Running…'
 verdict.textContent='Writing to a temporary browser database…'
 let db
 try{
  db=await connect()
  const first=await experiment36(db,scenario,false,share)
  show('before',first,d)
  const r=first.report
  if(r.verdict!=='harm'||!r.fixed?.verified)throw Error('No verified witness')
  verdict.textContent='Wrong '+d.noun+' changed. '+r.recommendation+' Replaying…'
  const next=await experiment36(db,scenario,true,share)
  show('after',next,d)
  if(next.report.verdict!=='protected'||r.fixed.survivor!==next.observed||r.fixed.rows!==next.report.rows||next.observed!==d.id+'2')throw Error('Outcome mismatch')
  verdict.textContent='Verified · '+r.recommendation+' The retry changed '+r.rows+' row before the fix and '+next.report.rows+' after. A fresh database read confirmed '+next.observed+' survived.'
  root.dataset.status='done'
 }catch{
  root.dataset.status='error'
  verdict.textContent='Verification incomplete. Allow browser storage and retry, or open the recorded Retry lab. No production resource was changed.'
 }finally{
  db?.close()
  run.disabled=consent.disabled=domain.disabled=false
  run.textContent='Run Failure Experiment'
 }
}
reset()

const audit=document.getElementById('audit39')
const jump=document.getElementById('jump39')
jump.onclick=e=>{
 e.preventDefault()
 if(location.hash!=='#audit39')location.hash='#audit39'
 audit.tabIndex=-1
 audit.focus({preventScroll:true})
 audit.scrollIntoView({block:'start'})
}
Promise.all([import('./audit39.mjs'),fetch('./sandbox38.json').then(r=>{
 if(!r.ok)throw Error('Missing local captures')
 return r.json()
})]).then(([{showProof},{trials}])=>{
 showProof(audit,trials)
 if(location.hash==='#audit39')audit.scrollIntoView()
})
.catch(()=>{audit.textContent='Saved trace evidence unavailable. Reload the page to try again.'})
