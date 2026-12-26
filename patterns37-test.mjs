import assert from 'node:assert/strict'
import {analyze36,replay37,observe36} from './detector36.mjs?v=37'
const packets=[]
globalThis.fetch=async(url,opts)=>{
 packets.push(typeof opts.body==='string'?opts.body:new TextDecoder().decode(opts.body))
 return new Response('{}',{status:200})
}
const {runLedger}=await import('./patterns37.mjs')
async function test(kind,guard,share){
 const ledger=new Set()
 const access=async policy=>{
  if(policy==='read')return ledger.size
  if(policy==='skip')return 0
  const n=ledger.size
  ledger.add(policy==='once'?0:n)
  return ledger.size-n
 }
 const {report:r,status,count,trace}=await runLedger(kind,guard,share,access)
 assert.equal(status,share?'Accepted':'Local only')
 assert.equal(count,guard?1:kind==='duplicate'?2:0)
 assert.equal(r.count,count)
 assert.equal(r.issue,guard?'once':kind)
 assert.equal(r.verdict,guard?'protected':'harm')
 assert.equal(r.span,r.events[2].span)
 assert.equal(r.fixed.verified,true)
 assert.equal(r.fixed.count,1)
 for(let bits=0;bits<15;bits++){
  const sub=r.events.filter((_,i)=>bits&(1<<i))
  assert.equal(replay37(sub),null)
  assert.equal(analyze36(trace,'refund',sub).fixed.verified,false)
 }
 for(const [i,key,value] of [[0,'target','O2'],[2,'target','O2'],[3,'count',count+1],[2,'claim',undefined],[2,'rows',2]]){
  const invalid=structuredClone(r.events)
  invalid[i][key]=value
  assert.equal(analyze36(trace,'refund',invalid).verdict,'incomplete')
 }
 if(!guard&&kind==='missing'){
  const pending=structuredClone(r.events)
  pending[2].claim=false
  assert.equal(analyze36(trace,'refund',pending).verdict,'pending')
 }
 const sent=packets.flatMap(s=>s.trim().split('\n').flatMap(l=>JSON.parse(l).items??[])).filter(s=>s.trace_id===trace)
 if(!share)return assert.equal(sent.length,0)
 const retry=sent.find(s=>s.span_id===r.span)
 const regression=sent.find(s=>s.span_id===r.regressionSpan)
 assert.equal(regression.parent_span_id,retry.parent_span_id)
 assert.equal(regression.attributes['encore.detected_span'].value,retry.span_id)
 assert.equal(regression.attributes['encore.issue'].value,r.issue)
 assert.equal(regression.attributes['encore.fixed_count'].value,1)
 assert.equal(sent.find(s=>s.span_id===r.events[3].span).attributes['encore.count'].value,count)
}
for(const kind of ['duplicate','missing'])for(const guard of [false,true]){
 await test(kind,guard,false)
 await test(kind,guard,true)
}
assert.equal(observe36({attributes:{'encore.step':'receipt','encore.count':-1}}).count,undefined)
assert(!packets.join('').includes('Refund my order'))
console.log('8 SDK traces, duplicate and false success, protected and pending controls, redaction, parentage, opt-out and malformed data passed. Mock transport, in-memory fixture.')
