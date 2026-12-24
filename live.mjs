import {infer} from './quick25.mjs'
import {transaction,child} from './telemetry.mjs'
const el=k=>document.getElementById(k)
const buttons=[...document.querySelectorAll('#live button:not(#stop25),#live select,#live input')]
let worker,abort,active=false
function unload(){
 worker?.terminate();worker=null;abort?.()
}
function generate(request){
 return new Promise((resolve,reject)=>{
  worker??=new Worker('worker25.mjs',{type:'module'})
  abort=()=>reject(Error('Stopped'))
  worker.onerror=()=>reject(Error('Worker failed'))
  worker.onmessage=({data})=>{
   if(data.notice)el('phase25').textContent=data.notice
   else if(data.error)reject(Error(data.error))
   else resolve(data)
  }
  worker.postMessage({request})
 })
}
el('stop25').onclick=unload
const say=t=>el('phase25').textContent=t
function log(t){
 const li=document.createElement('li');li.textContent=t;el('log25').append(li)
}
async function run(){
 if(active)return
 const request=el('request25').value.trim()
 if(!request){say('Enter a booking request first.');return}
 const llm=el('engine25').value==='qwen',name=llm?'Qwen2.5 0.5B':'Naive Bayes'
 const id=crypto.randomUUID(),start=performance.now()
 active=true;buttons.forEach(b=>b.disabled=true)
 el('stop25').disabled=!llm
 el('log25').replaceChildren()
 el('result25').textContent='Running…'
 say(llm?'Loading Qwen locally. First download may take several minutes.':'Classifying…')
 const timeout=setTimeout(unload,480000)
 try{
 await transaction(id,async root=>{
  const {action,ms,tokens,features}=await child('gen_ai.chat',name,id,async s=>{
   s.setAttribute('gen_ai.request.model',name)
   const t=performance.now()
   const v=llm?await generate(request):infer(request)
   if(v.tokens){
    s.setAttribute('gen_ai.usage.input_tokens',v.tokens-1)
    s.setAttribute('gen_ai.usage.output_tokens',1)
   }
   return {...v,ms:v.ms??performance.now()-t}
  })
  const tool={A:'hold_pair',B:'hold_single',C:'cancel'}[action]
  if(!tool)throw Error('No action')
  log(name+' → '+tool+' · '+ms.toFixed(2)+' ms · '+(tokens?(tokens-1)+' in / 1 out':features+' words'))
  let held='R1'
  const call=(label,fn)=>child('gen_ai.execute_tool',label,id,s=>{
   s.setAttribute('gen_ai.tool.name',label)
   const n=fn()
   s.setAttribute('encore.rows',n)
   log(label+' · '+n+' rows changed')
  })
  if(action==='C'){
   call('cancel R1',()=>{held=null;return 1})
   log('Harness · reply lost, then R2 rebooks the seats')
   held='R2'
   const safe=el('guard25').value==='receipt'
   call('retry '+(safe?'by R1':'by seats'),()=>{
    if(safe&&held!=='R1')return 0
    held=null;return 1
   })
   el('result25').textContent=held?'R2 survived':'R2 canceled'
  }else{
   call(tool,()=>0)
   el('result25').textContent='R1 already held · no retry'
  }
  log('Local Sentry SDK · '+root.spanContext().traceId.slice(0,10)+' · no upload')
  say('Completed in '+(performance.now()-start).toFixed(1)+' ms including setup · $0 API')
 })
 }catch(e){
  el('result25').textContent='No tool executed'
  say(e.message==='Stopped'?'Stopped or timed out. Retry to resume.':'Model unavailable. Retry or choose Instant. No automatic fallback.')
  unload()
 }finally{
  clearTimeout(timeout);active=false;abort=null
  buttons.forEach(b=>b.disabled=false);el('stop25').disabled=true
 }
}
el('run25').onclick=run
el('engine25').onchange=()=>{el('run25').textContent=el('engine25').value==='qwen'?'Run Qwen · 513 MB':'Run locally'}
el('request25').onkeydown=e=>{if(e.key==='Enter')run()}
for(const b of document.querySelectorAll('[data-ask]'))b.onclick=()=>{el('request25').value=b.dataset.ask;if(el('engine25').value==='fast')run();else say('Press Run Qwen to confirm the model download.')}
