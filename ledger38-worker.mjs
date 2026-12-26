// Run a real transaction in a disposable worker. The coordinator receives only
// a fault-injection signal, never the tool result. The fault run ends before the tool span can finish.
import {transaction,child,onLocalSpan38} from './telemetry.mjs?v=38'
import {connect38,mutate38} from './ledger38-db.mjs'
self.onmessage=async ({data:id})=>{
 try{
  const db=await connect38(id)
  const off=onLocalSpan38(record=>self.postMessage({record}))
  await transaction(id,async root=>{
   await child('gen_ai.execute_tool','Issue credit',id,async span=>{
    span.setAttribute('gen_ai.tool.name','credit')
    span.setAttribute('encore.attempt',1)
    const signal={trace:root.spanContext().traceId,span:span.spanContext().spanId}
    const change=await mutate38(db,{kind:'credit',attempt:1,guarded:true})
    span.setAttribute('encore.rows',change.rows)
    span.setAttribute('encore.generation',change.generation)
    span.setAttribute('encore.claim',true)
    db.close()
    // The control releases this barrier, proving a finished span is observable.
    // The fault path terminates this worker before the tool returns.
    await new Promise(resume=>{
     self.onmessage=({data})=>{if(data==='resume')resume()}
     self.postMessage(signal)
    })
   })
  },false,'refund')
  off()
  self.postMessage({done:true})
 }catch{self.postMessage({error:true})}
}
