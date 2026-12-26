import assert from 'node:assert/strict'
import {observe36,analyze36,replay36} from './detector36.mjs?v=38'
let envelopes=[]
globalThis.fetch=async(url,opts)=>{
 envelopes.push(typeof opts.body==='string'?opts.body:new TextDecoder().decode(opts.body))
 return new Response('{}',{status:200})
}
const {child,transaction,delivery,report36}=await import('./telemetry.mjs?v=38')
const logs=[]
async function test(domain,prefix,guarded,share){
 let trace,parent
 const initial=prefix+'1',replacement=prefix+'2',id=crypto.randomUUID()
 await transaction(id,async root=>{
  trace=root.spanContext().traceId
  parent=root.spanContext().spanId
  root.setAttribute('encore.outcome',guarded?'stale_delete':'preserved') // Deliberately false.
  await child('gen_ai.chat','Local agent',id,async s=>s.setAttribute('unsafe','NEVER_UPLOAD'))
  const event=(step,more={})=>child(['commit','retry'].includes(step)?'gen_ai.execute_tool':'encore.event',step,id,s=>{
   s.setAttribute('encore.step',step)
   for(const [k,v] of Object.entries(more))s.setAttribute('encore.'+k,v)
  })
  event('commit',{target:initial,prior:initial,rows:1,survivor:'none'})
  event('lost')
  event('replace',{survivor:replacement})
  event('retry',{target:initial,prior:replacement,rows:guarded?0:1,survivor:guarded?replacement:'none'})
 },share,domain)
 const report=report36(trace)
 assert.equal(report.verdict,guarded?'protected':'harm',JSON.stringify(report))
 assert.equal(report.fixed.verified,true)
 assert.equal(report.fixed.rows,0)
 assert.equal(report.fixed.survivor,replacement)
 assert.equal(report.witness.length,4)
 assert.equal(report.domain,domain)
 assert.match(report.regressionSpan,/^[0-9a-f]{16}$/)
 for(let mask=0;mask<15;mask++){
  const sub=report.events.filter((_,i)=>mask&(1<<i))
  assert.equal(replay36(sub,false),null)
 }
 const incomplete=analyze36(trace,domain,report.events.filter(e=>e.step!=='lost'))
 assert.equal(incomplete.fixed.verified,false)
 assert.equal(incomplete.witness.length,0)
 assert.equal(analyze36(trace,domain,[{step:'retry',prior:'R2',target:'R1',rows:1}]).verdict,'incomplete')
 assert.equal(analyze36(trace,domain,[]).verdict,'no_retry')
 assert.equal(await delivery(trace),share?'Accepted':'Local only')
 logs.push({trace,parent,share,report})
}
for(const [domain,prefix] of [['booking','R'],['refund','O'],['cloud','V']]){
 await test(domain,prefix,false,false)
 await test(domain,prefix,false,true)
 await test(domain,prefix,true,true)
}
assert(!JSON.stringify(observe36({attributes:{'encore.step':'retry','encore.target':'NEVER_UPLOAD'}})).includes('NEVER_UPLOAD'))
// Overlap two conversations deliberately. Ended spans must never cross roots.
await Promise.all([test('booking','R',false,true),test('refund','O',true,false)])
const body=envelopes.join('\n')
assert(!body.includes('NEVER_UPLOAD'))
const records=body.split('\n').map(line=>JSON.parse(line)).flatMap(line=>line.items??[])
for(const {trace,parent,share,report} of logs){
 const matched=records.filter(r=>r.trace_id===trace)
 if(!share){assert.equal(matched.length,0);continue}
 const retry=matched.find(r=>r.span_id===report.span)
 const check=matched.find(r=>r.span_id===report.regressionSpan)
 assert.equal(check.parent_span_id,parent)
 assert.equal(retry.parent_span_id,parent)
 assert.equal(check.attributes['encore.detected_span'].value,retry.span_id)
 assert.equal(check.attributes['encore.regression_verified'].value,true)
}
console.log('3 domains × unsafe local, unsafe shared, protected shared. SDK parentage, simulated fixes, 15 proper subsets, redaction and opt-out passed. Mock transport only.')
// A new purchase can reuse both the public receipt and the original owner's ID.
const generationTrace=[
 {step:'commit',target:'R1',prior:'R1',targetGeneration:'G1',priorGeneration:'G1',rows:1,survivor:'none'},
 {step:'lost'},
 {step:'replace',survivor:'R1',survivorGeneration:'G2'},
 {step:'retry',target:'R1',prior:'R1',targetGeneration:'G1',priorGeneration:'G2',rows:1,survivor:'none',survivorGeneration:'none'}
]
const recycled=analyze36('reuse','booking',generationTrace)
assert.equal(recycled.verdict,'harm')
assert.equal(recycled.fixed.survivorGeneration,'G2')
assert.equal(recycled.fixed.verified,true)
const safe=structuredClone(generationTrace)
Object.assign(safe[3],{survivor:'R1',survivorGeneration:'G2',rows:0})
assert.equal(analyze36('ok','booking',safe).verdict,'protected')
assert.equal(analyze36('ok','booking',safe).fixed.verified,true)
safe[3].survivorGeneration='G1'
assert.equal(analyze36('wrong survivor','booking',safe).verdict,'incomplete')
const unversioned=generationTrace.map(event=>Object.fromEntries(Object.entries(event).filter(([k])=>!k.endsWith('Generation'))))
assert.equal(analyze36('legacy','booking',unversioned).issue,'identity_ambiguous')
for(const [index,key] of [[0,'targetGeneration'],[0,'priorGeneration'],[2,'survivorGeneration'],[3,'targetGeneration'],[3,'priorGeneration']]){
 const sub=structuredClone(generationTrace)
 delete sub[index][key]
 assert.equal(analyze36('partial','booking',sub).fixed.verified,false)
}
const fields=observe36({attributes:{'encore.step':'retry','encore.priorGeneration':'INVALID','encore.targetGeneration':{value:'G1'}}})
assert.equal(fields.priorGeneration,undefined)
assert.equal(fields.targetGeneration,'G1')
console.log('Same-label replacement, immutable generation, ambiguous legacy traces and incomplete evidence passed.')
