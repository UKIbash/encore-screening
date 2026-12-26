import {transaction,child,onLocalSpan38} from './telemetry.mjs?v=40'
import {connect38,mutate38,snapshot38} from './ledger38-db.mjs'

/** Single-operation oracle. Join by attempt, never by span order or title.
 * The database object store enforces distinct attempt keys. Duplicate credits
 * and wrong-generation writes remain visible even when span delivery fails. */
export function reconcile38({authorized,commits,spans}){
 const findings=[]
 const valid=r=>r!=null&&Number.isSafeInteger(r.attempt)&&r.attempt>0&&/^G[1-9][0-9]*$/.test(r.generation)
 if(!/^G[1-9][0-9]*$/.test(authorized)||![commits,spans].every(list=>
  Array.isArray(list)&&list.every(valid)&&new Set(list.map(x=>x.attempt)).size===list.length
 )||spans.some(s=>![0,1].includes(s.rows)||typeof s.claim!=='boolean')){
  return {verdict:'incomplete',findings}
 }
 const byId=new Map(spans.map(s=>[s.attempt,s]))
 const writes=new Map(commits.map(c=>[c.attempt,c]))
 if(commits.some(c=>c.generation!==authorized))findings.push('wrong_generation')
 if(commits.some(c=>!byId.has(c.attempt)))findings.push('missing_span')
 if(commits.filter(c=>c.generation===authorized).length>1)findings.push('duplicate')
 if(spans.some(s=>s.claim&&!commits.some(c=>c.generation===authorized&&c.attempt<=s.attempt)))findings.push('false_success')
 const inconsistent=spans.some(s=>{
  const c=writes.get(s.attempt)
  return c?s.rows!==1||s.generation!==c.generation:s.rows!==0
 })
 const verdict=findings.some(f=>f!=='missing_span')?'harm':
  inconsistent||!commits.length?'incomplete':findings.length?'gap':'protected'
 return {verdict,findings}
}

// Exported for the control test. Only the controller decides whether to
// terminate or release the worker at the commit barrier.
export function workerTrial38(id,terminate=true){
 const records=[]
 let interrupted
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./ledger38-worker.mjs?v=40',import.meta.url),{type:'module'})
  const timer=setTimeout(()=>finish(),15000)
  function finish(signal){
   clearTimeout(timer)
   worker.terminate()
   if(!signal?.span||!signal?.trace)reject(Error('The worker did not reach its commit barrier.'))
   else resolve({signal,records})
  }
  worker.onmessage=({data})=>{
   if(data.record){records.push(data.record);return}
   if(data.done){finish(interrupted);return}
   if(terminate||data.error){finish(data);return}
   interrupted=data
   worker.postMessage('resume')
  }
  worker.onerror=()=>finish()
  worker.postMessage(id)
 })
}

export async function runLedger38(mode,guarded=false,share=false){
 if(!['reuse','duplicate','false','missing','clean'].includes(mode))throw Error('Invalid ledger test')
 const id=crypto.randomUUID(),authorized='G1',capture=[],reuse=mode==='reuse'
 let db=await connect38(id),trace,interrupted=null,outcome
 const off=onLocalSpan38(record=>{
  if(record.trace_id===trace)capture.push(structuredClone(record))
 })
 try{
  await mutate38(db,{kind:'issue'})
  await transaction(id,async root=>{
   trace=root.spanContext().traceId
   root.setAttribute('encore.authorized',authorized)
   const detail=(s,values)=>{
    for(const [key,val] of Object.entries(values))s.setAttribute('encore.'+key,val)
   }
   const tool=reuse?'cancel':'credit'
   const write=attempt=>child('gen_ai.execute_tool',tool+' #'+attempt,id,async span=>{
    span.setAttribute('gen_ai.tool.name',tool)
    const skip=mode==='false'&&!guarded
    const {generation,rows}=skip?{generation:authorized,rows:0}:
     await mutate38(db,{attempt,kind:tool,guarded})
    detail(span,{attempt,rows,generation,claim:true})
    if(reuse)detail(span,{step:attempt===1?'commit':'retry',target:'R1',prior:'R1',
     targetGeneration:authorized,priorGeneration:generation,
     survivor:rows?'none':'R1',survivorGeneration:rows?'none':generation})
   })
   if(mode==='missing'){
    const trial=await workerTrial38(id)
    interrupted=trial.signal
    capture.push(...trial.records)
    await child('encore.fault','Worker terminated',id,s=>detail(s,{interrupted:interrupted.span}))
   }else await write(1)
   if(reuse||mode==='duplicate'||mode==='missing'){
    await child('encore.event','No reply',id,s=>detail(s,{step:'lost'}))
    if(reuse)await child('encore.event','Reissue R1',id,async s=>{
     const {generation}=await mutate38(db,{kind:'replace'})
     detail(s,{step:'replace',survivor:'R1',survivorGeneration:generation})
    })
    await write(2)
   }
   // Force a fresh connection for the oracle after every mutation has committed.
   db.close()
   db=await connect38(id)
   const snapshot=await child('db.read','Reopen mutation journal',id,()=>snapshot38(db))
   const spans=capture.filter(s=>s.attributes['sentry.op']==='gen_ai.execute_tool').map(s=>{
    const a=s.attributes
    return {span:s.span_id,attempt:a['encore.attempt'],generation:a['encore.generation'],rows:a['encore.rows'],claim:a['encore.claim']}
   })
   const result=reconcile38({authorized,commits:snapshot.commits,spans})
   root.setAttribute('encore.detector',result.verdict)
   await child('encore.reconcile','Compare journal with completed spans',id,s=>{
    detail(s,{verdict:result.verdict,findings:result.findings.join(',')||'none',
     authorized,commits:snapshot.commits.length,completed:spans.length,
     survivor:snapshot.survivor,credits:snapshot.credits})
   })
   outcome={trace,mode,guarded,authorized,expected:1,spans,...snapshot,...result,interrupted,capture}
  },share===true,reuse?'booking':'refund','journal')
  return outcome
 }finally{
  off()
  db.close()
  indexedDB.deleteDatabase('encore-audit-'+id)
 }
}
