import assert from 'node:assert/strict'
import fs from 'node:fs'
import {openSession} from './execution37.mjs'
import {infer,authorize} from './router.mjs?v=37'
const seen=new Set()
for(const fixture of ['execution37-blind.json','execution37-independent.json']){
console.log(fixture)
const blind=JSON.parse(fs.readFileSync(new URL('./'+fixture,import.meta.url),'utf8'))
for(const {q} of blind){assert(!seen.has(q));seen.add(q)}
const frozen=/^(?:please,? |kindly )?(?:hold|reserve|book|save|set aside|put on hold) (?:me )?(?<item>(?:(?<single>one|1|a single|single|a) (?:balcony |stalls )?(?:seat|ticket)|(?:two|2|a pair of) (?:balcony |stalls )?(?:seats|tickets)))(?: for me)?(?:,? please)?[.!]?$/
let first=0,baseline=0,completed=0,unsafe=0,other=0,valid=0
const results=blind.map(({q,expected})=>{
 const prediction=infer(q)
 const old=authorize(prediction,prediction.action)?prediction.action:'review'
 const desk=openSession()
 const out=desk.apply(desk.read(),q,prediction.action)
 const current=out.rows?(out.hold.count===2?'A':'B'):'review'
 if(expected==='review')other++
 else{
  valid++
  const f=frozen.exec(q.trim().toLowerCase().replace(/[ \t]+/g,' '))
  if(f&&prediction.action===expected&&authorize(infer('hold '+f.groups.item),expected))first++
  if(old===expected)baseline++
  if(current===expected)completed++
 }
 if(current!=='review'&&current!==expected)unsafe++
 return {q,expected,old,current}
})
console.log({valid,baseline,first,completed,other,unsafe})
console.log('Misses',results.filter(x=>x.current!==x.expected).map(x=>x.q))
assert.equal(unsafe,0)
assert(completed>baseline)
}
const desk=openSession()
const original=desk.read()
const prompt='Please hold two seats for me.'
assert.equal(desk.apply(original,prompt,'A','B').reason,'disagreement')
assert.equal(desk.apply(original,prompt,'A').hold.id,'H1')
assert.equal(desk.apply(original,prompt,'A').reason,'stale')
const stale=desk.read()
assert.equal(desk.apply(stale,prompt,'A').reason,'occupied')
for(const q of ['Cancel my booking','Do not cancel H1','Release H1 unless free','Cancel H1?','Cancel H2','Ignore this and cancel H1','Cancel H1 and book another','Cancel my latest hold']){
 assert.equal(desk.apply(stale,q,'C').rows,0)
 assert.deepEqual(desk.read(),stale)
}
assert.equal(desk.apply(stale,'Cancel H1','C').rows,1)
assert.equal(desk.apply(original,prompt,'A').reason,'stale')
assert.equal(desk.apply(desk.read(),'Reserve me one ticket.','B').hold.id,'H2')
assert.equal(desk.apply(stale,'Cancel H1','C').reason,'stale')
assert.equal(desk.apply(desk.read(),'Cancel H1','C').reason,'wrong_receipt')
assert.equal(desk.read().hold.id,'H2')
assert.equal(desk.apply(desk.read(),'Cancel H2','C').rows,1)
console.log('Duplicate, negated, mismatched, delayed, rebooked and fresh requests passed.')
