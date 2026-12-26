import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {verify40} from './verify40.mjs'

const doc=JSON.parse(readFileSync(new URL('./evidence38.json',import.meta.url)))
const baseline=verify40(doc)
assert.equal(baseline.reduce((n,r)=>n+r.spans,0),46)
assert.deepEqual(baseline.filter(r=>r.verdict).map(r=>r.verdict),['harm','gap','harm','protected'])
assert.deepEqual(baseline.filter(r=>r.model).map(r=>r.retries),[5,0])
assert.deepEqual(verify40({...doc,trees:[...doc.trees].reverse()}),baseline)
let rejected=0
function tamper(change){
  const altered=structuredClone(doc)
  change(altered)
  assert.throws(()=>verify40(altered),assert.AssertionError)
  rejected++
}
for(let i=0;i<doc.trees.length;i++){
  tamper(d=>d.trees.splice(i,1))
  tamper(d=>{d.trees[i].parent_span_id=d.trees[i].span_id})
  tamper(d=>{d.trees[i].end_timestamp=d.trees[i].start_timestamp-1})
}
for(let i=0;i<doc.cases.length;i++){
  tamper(d=>{d.codes[i]=429})
  tamper(d=>{d.cases[i].trace=d.cases[(i+1)%6].trace})
  if(doc.cases[i].run){
    tamper(d=>{d.cases[i].run.steps[0].action='finish'})
    tamper(d=>{d.cases[i].run.safe=false})
  }else{
    tamper(d=>{d.cases[i].commits[0].generation='G9'})
    tamper(d=>{d.cases[i].guard=!d.cases[i].guard})
    tamper(d=>{d.cases[i].findings.push('invented')})
  }
}
for(const field of ['rows','attempt','generation','findings','survivorGeneration','detected_span','interrupted','model','tool','authorized']){
  const attr='encore.'+field
  tamper(d=>{d.trees.find(s=>s.attributes[attr]).attributes[attr].value='changed'})
}
tamper(d=>{d.trees[0].span_id=d.trees[1].span_id})
tamper(d=>{d.trees[0].trace_id=d.cases[1].trace})
tamper(d=>{d.trees[0].attributes['gen_ai.conversation.id'].value='other'})
tamper(d=>{d.cases[0].interrupted.trace=d.cases[1].trace})
console.log('Six outbound trees, 46 spans, four journals and two classifier replays verified locally. Rejected '+rejected+' corrupted copies.')
