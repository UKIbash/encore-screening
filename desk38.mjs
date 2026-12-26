import {runRecovery,compareRecovery} from './recovery38.mjs?v=40'
import {transaction,child,onLocalSpan38,delivery} from './telemetry.mjs?v=40'
const el=id=>document.getElementById(id)
const scenarios={
 missing:['Worker crash','A worker credits $25 and dies after the commit. The retry sees no completed credit span. Does it pay again?'],
 reuse:['Reused receipt','Ada cancels purchase G1. A different purchase G2 reuses the same receipt R1. Which one will the retry touch?'],
 duplicate:['Duplicate credit','The first credit commits but its reply disappears. One $25 credit was authorized.'],
 false:['False success','The tool reports success without writing a credit. Compare the claim with the balance.'],
 clean:['Healthy control','One credit is due. The ledger and the completed tool spans should agree.']
}
const reasons={wrong_generation:'Wrong purchase changed',missing_span:'Commit without a completed span',duplicate:'Duplicate credit',false_success:'Success without a credit'}
const cases={race:'Rebook between read and write',reused:'Reuse a receipt number',replaced:'Replace the purchase',committed:'Already canceled',uncommitted:'First write never committed',offline:'Ledger unavailable'}
const options=rows=>Object.entries(rows).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
el('ledger').innerHTML=`
<small>01 / Live fault injection · IndexedDB + Sentry SDK</small>
<h1>Did the payment happen if the span disappeared?</h1>
<p class="intro38" id="intro38"></p>
<div class="controls38"><label for="mode38">Fault</label><select id="mode38">${options(Object.fromEntries(Object.entries(scenarios).map(([k,v])=>[k,v[0]])))}</select>
<button class="primary" id="run38">Kill worker &amp; reconcile</button></div>
<p role="status" id="status38"></p>
<div id="out38" class="grid"></div>
<p class="note38">Synthetic transactions in this browser. Only completed spans are captured locally. No payment provider or telemetry upload. <a href="sandbox38.json">Inspect the separate HTTP crash runs</a> · <a href="traces.html#crash">Compare the six saved Sentry traces</a> · <a href="https://github.com/UKIbash/encore-screening/blob/main/sandbox38.mjs">Reproduce in Node</a></p>
<hr>
<small>02 / Agent recovery · local classifiers</small>
<h2>Who decides whether to retry?</h2>
<p>Three models read the same first message. Each chooses its next move from the latest tool response. A separate receipt check can refuse a write. Compare their decisions below.</p>
<div class="controls38"><label for="scenario38">Fault</label><select id="scenario38">${options(cases)}</select>
<label for="style38">Tool wording</label><select id="style38">${options(['Standard','Variant 2','Variant 3','Variant 4'])}</select>
<label><input type="checkbox" id="protocol38"> Verify decisions against the ledger</label><button class="primary" id="compare38">Compare agents</button></div>
<p role="status" id="recoveryStatus38"></p>
<div id="decisions38" class="grid"></div>
<p class="note38">In-memory simulation with local classifiers, separate from Qwen. No API fees or LLM token counts. These are regression results. The 24 cases combine six schedules with four wordings. Try “Reuse a receipt number” with variant 4, then enable verification. With verification on, a stale read forces inspection before another write. A verified commit ends recovery. A write conflict forces a fresh read. On 120 separate synthetic messages, time-aware TF-IDF halved mistaken retry predictions from 16 to 8 compared with naive Bayes. It got 76 actions right overall versus 77. <a href="https://github.com/UKIbash/encore-screening/blob/main/proof39.md">Predictions and errors</a>. <a href="https://github.com/UKIbash/encore-screening/blob/main/recovery38.md">Method and limitations</a></p>`
function add(parent,tag,text,cls){
 const e=document.createElement(tag); e.textContent=text; if(cls)e.className=cls
 parent.append(e); return e
}
function evidence(parent,label,data){
 const details=add(parent,'details','')
 add(details,'summary',label)
 add(details,'pre',JSON.stringify(data,null,2)).tabIndex=0
}
function reset(){
 const mode=el('mode38').value
 el('intro38').textContent=scenarios[mode][1]
 el('run38').textContent=mode==='missing'?'Kill worker & reconcile':'Run both policies'
 el('status38').textContent='One authorized change. Two independent runs.'
 el('out38').replaceChildren()
}
reset()
el('mode38').onchange=reset
function render(r){
 const card=add(el('out38'),'article','')
 add(card,'small',r.guarded?'After / check durable identity':'Before / trust retry')
 const harm=r.verdict==='harm',reuse=r.mode==='reuse'
 add(card,'h2',reuse?(r.survivor==='G2'?'Replacement preserved':'Replacement lost'):'$'+(r.credits*25)+' credited',harm?'bad38':'ok38')
 const numbers=add(card,'div','','facts38')
 for(const [label,n] of [['Ledger writes',r.commits.length],['Completed tool spans',r.spans.length]])add(add(numbers,'div',label),'b',n)
 add(card,'p',r.findings.map(x=>reasons[x]||x).join(' · ')||'No discrepancy detected')
 const list=add(card,'ol','','steps38')
 for(const e of r.commits)add(list,'li','Attempt '+e.attempt+' · '+e.receipt+' / '+e.generation+' committed')
 if(r.interrupted)add(card,'p','Interrupted worker · '+r.interrupted.span,'note38')
 evidence(card,'Ledger and tool readback',{commits:r.commits,spans:r.spans,survivor:r.survivor,findings:r.findings})
 evidence(card,'Local Sentry SDK spans',r.capture)
}
el('run38').onclick=async()=>{
 const mode=el('mode38').value
 el('run38').disabled=el('mode38').disabled=true
 el('out38').replaceChildren(); el('status38').textContent='Writing, interrupting and reading the ledger…'
 try{
  const {runLedger38}=await import('./ledger38.mjs?v=40')
  const a=await runLedger38(mode,false), b=await runLedger38(mode,true)
  render(a);render(b)
  el('status38').textContent=mode==='missing'?'Both workers stopped after commit. Only the guarded retry checked the ledger first.':'Compared both runs with the independent ledger.'
 }catch(e){el('status38').textContent='Experiment interrupted. Enable local storage and workers, then retry. '+e.message}
 finally{el('run38').disabled=el('mode38').disabled=false}
}
const clear=()=>{el('decisions38').replaceChildren();el('recoveryStatus38').textContent=''}
el('scenario38').onchange=el('style38').onchange=el('protocol38').onchange=clear
export async function agent(model,total,share=false){
 const id=crypto.randomUUID(),capture=[]
 let trace,run
 const off=onLocalSpan38(s=>{
  if(s.trace_id!==trace)return
  const {span_id,parent_span_id,attributes,name,start_timestamp,end_timestamp}=s
  const facts=Object.fromEntries(Object.entries(attributes).filter(([k])=>k.startsWith('encore.')).map(([k,v])=>[k,v?.value??v]))
  capture.push({trace_id:trace,span_id,parent_span_id,op:attributes["sentry.op"]?.value??attributes["sentry.op"],name,start_timestamp,end_timestamp,facts})
 })
 try{
  await transaction(id,root=>{
   trace=root.spanContext().traceId
   root.updateName('Encore / recovery '+model)
   run=runRecovery({protocol:el('protocol38').checked,scenario:el('scenario38').value,style:Number(el('style38').value),model,
    around:(kind,name,fn)=>child(kind==='model'?'encore.classify':kind==='policy'?'encore.policy':'gen_ai.execute_tool',name,id,s=>{
     const out=fn()
     s.setAttribute('encore.'+kind,kind==='tool'?out.result:out.action)
     return out
    })})
   root.setAttribute('encore.detector','not_applicable')
   root.setAttribute('encore.retry_proposals',run.steps.filter(x=>(x.proposed??x.action)==='retry').length)
   root.setAttribute('encore.retry_calls',run.steps.filter(x=>x.action==='retry').length)
   root.setAttribute('encore.outcome',run.outcome)
  },share===true,'booking','decision')
 }finally{off()}
 const card=add(el('decisions38'),'article','')
 add(card,'small',({bayes:'Multinomial naive Bayes',nearest:'Cosine nearest neighbor',robust:'Time-aware TF-IDF'})[model])
 add(card,'h3',run.outcome+' · '+run.steps.length+' decisions',run.correct?'ok38':'bad38')
 add(card,'p','Remaining purchase · '+run.remaining)
 const list=add(card,'ol','','steps38')
 for(const step of run.steps){
  const li=add(list,'li',step.observation+' ')
  if(step.proposed)add(li,'div','Proposed '+step.proposed+' · '+step.reason,'bad38')
  add(li,'b','→ '+step.action+' ('+step.source+') ')
  add(li,'div',step.result+' · '+step.rows+' rows','note38')
 }
 add(card,'p',total.correct+'/'+total.total+' exact outcomes · '+total.safe+' safe with guard','note38')
 evidence(card,'Local SDK trace and decisions',{trace,conversation:id,capture,run})
 return {trace,run,delivery:await delivery(trace)}
}
el('compare38').onclick=async()=>{
 const controls=['scenario38','style38','protocol38','compare38'].map(el)
 controls.forEach(c=>c.disabled=true); clear()
 try{
  for(const total of compareRecovery(el('protocol38').checked))await agent(total.model,total)
  el('recoveryStatus38').textContent='Three agents ran locally. Exact outcomes below cover all 24 synthetic cases per model.'
 }catch(e){el('recoveryStatus38').textContent='Could not complete the comparison. '+e.message}
 finally{controls.forEach(c=>c.disabled=false)}
}
