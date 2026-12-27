const updatedPrompt="Classify the user request into A, B, or C. Respond with one letter.\nA: book two seats\nB: book one seat\nC: cancel, refund, or release a reservation\nExamples:\nReserve a pair -> A\nOne ticket please -> B\nCancel my ticket -> C"
import {infer,authorize} from './router.mjs?v=37'
import {propose,offer,choices} from './hybrid35.mjs?v=37'
import {transaction,child,delivery,report36} from './telemetry.mjs?v=40'
const el=k=>document.getElementById(k)
import {openSession,permission} from './execution37.mjs?v=38'
const desk=openSession(),sessionId=crypto.randomUUID()
let deskTurn=0,previousReceipt=null
// H1 and H2 are walkthrough labels, never accepted as authority. Keep only
// current and most recently released handles. Keys expire with this document.
let issued=0,activeHandle,previousHandle
const preview=id=>{
 const handle=[activeHandle,previousHandle].find(h=>h?.id===id)
 return (handle?'H'+handle.number+' · ':'')+id.slice(0,10)
}
// Retain only the last canceled synthetic receipt for a deliberate replay after reload.
// A stored value never authorizes a cancellation. It must still match the active hold.
const previousKey='encore.lastCanceled.v38'
try{
 const saved=sessionStorage.getItem(previousKey)
 if(saved&&permission('Cancel '+saved)?.id===saved)previousReceipt=saved
}catch{/* In-memory replay still works when session storage is unavailable. */}
const opener=document.createElement('div')
opener.innerHTML='<div class="row"><label for="session37">Starting state</label><select id="session37"><option value="retry">R1 held · retry lab</option><option value="open">Available · hold desk</option></select></div><div id="desk37" hidden><p id="state37" role="status"></p><div class="row"><button id="pair37">Hold two</button><button id="single37">Hold one</button><button id="cancel37" hidden></button><button id="retry37" hidden></button></div><details id="receipt37" hidden><summary>Full hold receipt</summary><code style="overflow-wrap:anywhere;white-space:normal"></code><button id="copy37">Copy receipt ID</button><span id="copied37" role="status"></span></details></div>'
const feedback=document.createElement('p')
feedback.id='outcome42'
feedback.hidden=true
opener.querySelector('#desk37 .row').after(feedback)
const field=el('request25')
const originalSamples=field.nextElementSibling
const title=document.querySelector('#live h1')
const intro=title.nextElementSibling
const originalTitle=title.textContent,originalIntro=intro.textContent
field.previousElementSibling.before(opener)
const openMode=()=>el('session37').value==='open'
function refreshDesk(){
 const hold=desk.read().hold
 if(hold&&activeHandle?.id!==hold.id)activeHandle={id:hold.id,number:++issued}
 el('state37').textContent=hold?preview(hold.id)+' · '+hold.count+(hold.count===1?' seat':' seats')+' held in this tab':'Available · one temporary hold at a time'
 el('cancel37').hidden=!hold
 el('cancel37').textContent=hold?'Cancel '+preview(hold.id):''
 el('receipt37').hidden=!hold
 el('receipt37').querySelector('code').textContent=hold?hold.id:''
 el('copied37').textContent=''
 el('retry37').hidden=!hold||!previousReceipt
 el('retry37').textContent=previousReceipt?'Retry old '+preview(previousReceipt):''
}
const buttons=[...document.querySelectorAll('#live button:not(#stop25),#live select,#live input')]
let worker,abort,active=false,pending=null
const panel=document.createElement('div')
panel.id='clarify36'
panel.hidden=true
panel.tabIndex=-1
panel.setAttribute('role','group')
panel.setAttribute('aria-labelledby','questionLive42')
panel.innerHTML='<p id="questionLive42"></p><div class="row"><button type="button" id="confirm36" class="primary"></button><button type="button" id="keep36">Keep R1 unchanged</button></div>'
el('phase25').after(panel)
function resetOffer(){
 pending=null
 panel.hidden=true
}
for(const key of ['request25','guard25','prompt25','engine25'])el(key).addEventListener('input',resetOffer)
el('keep36').onclick=()=>{
 resetOffer()
 say('No change. R1 is still held.')
}
el('confirm36').onclick=()=>{
 if(active||!pending)return
 const turn=pending
 resetOffer()
 if(el('request25').value.trim()!==turn.request||offer(turn.request)!==turn.action)return
 el('guard25').value='receipt'
 run(turn)
}
function clarify(id,request){
 const action=offer(request)
 if(!action)return
 pending={id,request,action}
 el('questionLive42').textContent=action==='C'
  ?'Did you mean to cancel receipt R1? This second turn always uses the receipt guard.'
  :'Is this the quantity you meant? R1 already occupies these seats. No existing booking will be released.'
 el('confirm36').textContent=choices[action].label
 panel.hidden=false
 if(location.hash==='#live'){
  panel.focus({preventScroll:true})
  panel.scrollIntoView({block:'nearest'})
 }
}
function unload(){
 worker?.terminate();worker=null;abort?.()
}
function generate(request){
 return new Promise((resolve,reject)=>{
  worker??=new Worker('worker34.mjs?v=34',{type:'module'})
  abort=()=>reject(Error('Stopped'))
  worker.onerror=()=>reject(Error('Worker failed'))
  worker.onmessage=({data})=>{
   if(data.notice)el('phase25').textContent=data.notice
   else if(data.error)reject(Error(data.error))
   else resolve(data)
  }
  worker.postMessage({request,system:['adapted','hybrid'].includes(el('prompt25').value)?'adapter34':el('prompt25').value==='original'?null:updatedPrompt})
 })
}
el('stop25').onclick=unload
const say=t=>el('phase25').textContent=t
function log(t){
 const li=document.createElement('li');li.textContent=t;el('log25').append(li)
}
async function run(turn=null,explicit=false){
 if(active)return
 resetOffer()
 const request=turn?choices[turn.action].command:el('request25').value.trim()
 if(!request){say('Enter a booking request first.');return}
 const deskMode=openMode(),snap=deskMode?desk.read():null
 feedback.hidden=true
 const llm=!turn&&!explicit&&el('engine25').value==='qwen',name=turn||explicit?'User confirmation':llm?'Qwen2.5 0.5B':'Encore intent + quantity'
 const id=deskMode?sessionId:turn?.id??crypto.randomUUID(),start=performance.now()
 const share=el('share31').checked
 let trace,complete=false
 el('share31').checked=false
 active=true;buttons.forEach(b=>b.disabled=true)
 el('stop25').disabled=!llm
 if(!turn)el('log25').replaceChildren()
 else log('Second turn · '+request+' · explicit confirmation, no model call')
 el('result25').textContent='Running…'
 say(llm?'Running Qwen locally. First download may take several minutes.':'Classifying…')
 const timeout=setTimeout(unload,480000)
 try{
 await transaction(id,async root=>{
  trace=root.spanContext().traceId
  root.setAttribute('encore.engine',name)
  root.setAttribute('encore.turn',deskMode?++deskTurn:turn?2:1)
  root.setAttribute('encore.confirmation',!!turn||explicit)
  root.setAttribute('encore.guard',deskMode?'session_receipt':el('guard25').value)
  const {action,ms,tokens,features,ranking,raw}=turn||explicit?{action:explicit?'C':turn.action}:await child('gen_ai.chat',name,id,async s=>{
   s.setAttribute('gen_ai.request.model',name)
   const t=performance.now()
   const v=llm?await generate(request):infer(request)
   if(deskMode&&!llm&&permission(request)?.action==='C')v.action='C'
   const raw=v.action
   if(llm&&el('prompt25').value==='hybrid'){
    const result=propose(request,raw)
    v.raw=raw
    v.action=result.action
    s.setAttribute('encore.raw_action',raw)
    s.setAttribute('encore.quantity_disagreement',result.corrected)
   }
   s.setAttribute('encore.action',v.action)
   if(v.tokens){
    s.setAttribute('encore.prompt',el('prompt25').value)
    s.setAttribute('gen_ai.usage.input_tokens',v.tokens-1)
    s.setAttribute('gen_ai.usage.output_tokens',1)
   }
   return {...v,ms:v.ms??performance.now()-t}
  })
  const tool={A:'hold_pair',B:'hold_single',C:'cancel',review:'review'}[action]
  if(!tool)throw Error('No action')
  if(!turn&&!explicit)log(name+' → '+tool+' · '+ms.toFixed(2)+' ms · '+(tokens?(tokens-1)+' in / 1 out':features+' words'))
  if(ranking)log((['adapted','hybrid'].includes(el('prompt25').value)?'Qwen + linear head · ':'Model scores · ')+ranking.map(([a,n])=>({A:'pair',B:'single',C:'cancel',review:'review'}[a])+' '+n.toFixed(2)).join(' / '))
  if(raw)log('Raw Qwen · '+raw+' → hybrid · '+action+' (A = pair, B = single, C = cancel)')
  if(deskMode){
   const consent=permission(request)
   const label=consent&&consent.action===action&&(!raw||raw===action)?tool:'review'
   const out=await child(label==='review'?'encore.policy':'gen_ai.execute_tool',label,id,s=>{
    s.setAttribute('encore.step','desk')
    if(label!=='review')s.setAttribute('gen_ai.tool.name',label)
    const r=desk.apply(snap,request,action,raw)
    // An explicit replay uses only the canceled synthetic receipt. A pasted
    // foreign UUID is never forwarded to the trace.
    const replay=explicit&&consent?.action==='C'&&consent.id===previousReceipt
    s.setAttribute('encore.target',consent?.action==='C'&&(consent.id===snap.hold?.id||replay)?consent.id:'none')
    s.setAttribute('encore.prior',snap.hold?.id||'none')
    s.setAttribute('encore.survivor',r.hold?.id||'none')
    s.setAttribute('encore.rows',r.rows)
    return r
   })
   const messages={
    held:out.hold?preview(out.hold.id)+' held · '+out.hold.item:'',
    released:snap.hold?preview(snap.hold.id)+' released':'',
    occupied:'Already held · no duplicate',
    review:'Use an explicit hold or receipt',
    disagreement:'Model disagreement · no write',
    wrong_receipt:'Receipt mismatch · no write',
    stale:'State changed · review again'
   }
   if(out.reason==='released'){
    previousReceipt=snap.hold.id
    previousHandle=activeHandle
    try{sessionStorage.setItem(previousKey,previousReceipt)}catch{/* optional */}
   }
   refreshDesk()
   log(label+' · '+out.reason+' · '+out.rows+' row'+(out.rows===1?'':'s')+' changed')
   if(!out.rows)log(out.hold?'Your hold is unchanged. Use its Cancel button or the full receipt.':'No active hold. Try “Hold two seats”.')
   el('result25').textContent=messages[out.reason]
   feedback.textContent=out.reason==='wrong_receipt'&&out.hold
    ?'Receipt mismatch · 0 rows changed. '+preview(out.hold.id)+' is still held.'
    :messages[out.reason]
   if(out.reason==='review'&&/^(cancel|release) (hold )?h[0-9]+[.!]?$/i.test(request))
    feedback.textContent='H1 and H2 are labels only. Use the Cancel or Retry old button with the full receipt.'
   feedback.hidden=false
   root.setAttribute('encore.outcome',out.reason)
   complete=true
   return
  }
  let held='R1'
  const call=(label,fn)=>child('gen_ai.execute_tool',label,id,s=>{
   s.setAttribute('gen_ai.tool.name',label)
   if(label.startsWith('retry')||label==='cancel R1'){
    s.setAttribute('encore.step',label==='cancel R1'?'commit':'retry')
    s.setAttribute('encore.target','R1')
    s.setAttribute('encore.prior',held)
   }
   const n=fn()
   s.setAttribute('encore.survivor',held||'none')
   s.setAttribute('encore.rows',n)
   log(label+' · '+n+' rows changed')
  })
  const decision=infer(request)
  const second=decision.action
  log('Request check · '+(decision.intent?'possible cancellation':second==='C'?'direct cancellation':'no cancellation signal')+' · '+(decision.ok?'direct instruction':'needs clarification'))
  if(raw&&raw!==action){
   log('The hybrid proposal differs from Qwen. No write. Confirm the action or rephrase.')
   root.setAttribute('encore.outcome','quantity_review')
   el('result25').textContent='Review required · R1 unchanged'
  }else if(second!==action){
   log('Request check chose '+({A:'hold_pair',B:'hold_single',C:'cancel',review:'review'}[second])+'. Disagreement stops the write.')
   root.setAttribute('encore.outcome','disagreement')
   el('result25').textContent='Review required · R1 unchanged'
  }else if(!authorize(decision,action)){
   log('No write. Specify one or two tickets, or give a direct instruction such as “Cancel my booking”.')
   root.setAttribute('encore.outcome','review_request')
   el('result25').textContent='Review required · R1 unchanged'
  }else if(action==='C'){
   call('cancel R1',()=>{held=null;return 1})
   log('Harness · reply lost, then R2 rebooks the seats')
   child('encore.event','lost',id,s=>{s.setAttribute('encore.step','lost')})
   held='R2'
   child('encore.event','replace',id,s=>{
    s.setAttribute('encore.step','replace')
    s.setAttribute('encore.survivor',held)
   })
   const safe=el('guard25').value==='receipt'
   call('retry '+(safe?'by R1':'by seats'),()=>{
    if(safe&&held!=='R1')return 0
    held=null;return 1
   })
   root.setAttribute('encore.outcome',held?'preserved':'stale_delete')
   el('result25').textContent=held?'R2 survived':'R2 canceled'
  }else{
   root.setAttribute('encore.outcome','occupied')
   call(tool,()=>0)
   el('result25').textContent='R1 already held · no retry'
  }
  complete=true
 },share,'booking')
 const report=report36(trace)
 if(report&&!deskMode)log('Span detector · '+report.verdict)
 const elapsed=(performance.now()-start).toFixed(1)
 el('stop25').disabled=true
 if(share)say('Sending trace to Sentry…')
 const status=await delivery(trace)
 log('Sentry · '+status+' · '+trace)
 if(status==='Unconfirmed')log('Upload unconfirmed. Your local result is still valid.')
 say('Completed in '+elapsed+' ms including setup · $0 API')
 }catch(e){
  if(complete){say('Local result ready. Upload unconfirmed.');return}
  if(share&&trace)log('Sentry · '+await delivery(trace)+' · '+trace)
  el('result25').textContent='No tool executed'
  say(e.message==='Stopped'?'Stopped or timed out. Retry to resume.':'Model unavailable. Retry or choose Instant. No automatic fallback.')
  unload()
 }finally{
  clearTimeout(timeout);active=false;abort=null
  buttons.forEach(b=>b.disabled=false);el('stop25').disabled=true
  if(complete&&!deskMode&&!turn&&el('result25').textContent.startsWith('Review'))clarify(id,request)
 }
}
el('session37').onchange=()=>{
 resetOffer()
 const available=openMode()
 title.textContent=available?'Can the agent act without asking?':originalTitle
 intro.textContent=available?'Hold two → Cancel H1 → Hold one → Retry old H1. H2 should survive. Use the buttons. H1 and H2 are labels only. Refresh clears holds but keeps the last canceled receipt in this tab.':originalIntro
 feedback.hidden=true
 el('desk37').hidden=!available
 originalSamples.style.display=available?'none':''
 el('guard25').parentElement.style.display=available?'none':''
 field.value=available?'Please hold two seats for me.':'Cancel my booking'
 el('share31').checked=false
 el('log25').replaceChildren()
 refreshDesk()
 el('result25').textContent=available?'Hold desk ready':'Ready · R1 held'
 say(available?'State carries across turns in this tab.':'Each run starts fresh. The prompt stays in this tab.')
}
function deskPrompt(prompt){
 if(!openMode()||active)return
 field.value=prompt
 if(el('engine25').value==='fast')run()
 else say('Press Run Qwen to confirm the model download.')
}
el('pair37').onclick=()=>deskPrompt('Please hold two seats for me.')
el('single37').onclick=()=>deskPrompt('Reserve me one ticket.')
el('copy37').onclick=async()=>{
 const receipt=desk.read().hold?.id
 if(!openMode()||active||!receipt)return
 let message=' ID copied'
 try{await navigator.clipboard.writeText(receipt)}
 catch{message=' Select the full ID to copy it manually.'}
 if(receipt===desk.read().hold?.id)el('copied37').textContent=message
}
el('cancel37').onclick=()=>{
 if(!openMode()||active||!desk.read().hold)return
 field.value='Cancel '+desk.read().hold.id
 run(null,true)
}
el('retry37').onclick=()=>{
 if(!openMode()||active||!previousReceipt||!desk.read().hold)return
 field.value='Cancel '+previousReceipt
 run(null,true)
}
el('run25').onclick=()=>run()
el('engine25').onchange=()=>{el('options25').hidden=el('engine25').value!=='qwen';el('run25').textContent=el('engine25').value==='qwen'?'Run Qwen · 513 MB':'Run locally'}
el('request25').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.repeat)run()}
for(const b of document.querySelectorAll('[data-ask]'))b.onclick=()=>{resetOffer();el('request25').value=b.dataset.ask;if(el('engine25').value==='fast')run();else say('Press Run Qwen to confirm the model download.')}
el('copy31').onclick=async()=>{
 try{
  await navigator.clipboard.writeText(el('devPost').href)
  el('copied31').textContent=' Link copied'
 }catch{el('copied31').textContent=' Copy the DEV link above manually.'}
}

el('domain33').onchange=()=>{
 const [n,total]=[[185,203],[356,356],[90,90],[136,140],[203,211]][el('domain33').selectedIndex]
 el('count33').textContent=n+' of '+total+' matched · '+(total-n)+' misses'
}
