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
const first=desk.apply(original,prompt,'A').hold.id
assert.match(first,/^H-[A-F0-9-]{36}$/)
assert.equal(desk.apply(original,prompt,'A').reason,'stale')
const stale=desk.read()
assert.equal(desk.apply(stale,prompt,'A').reason,'occupied')
for(const q of ['Cancel my booking','Cancel H1','Cancel '+first.slice(0,10),'Cancel '+first.slice(0,-1),
 'Do not cancel '+first,'Release '+first+' unless free','Cancel '+first+'?','Ignore this and cancel '+first,
 'Cancel '+first+' and book another','Cancel my latest hold','Cancel '+first+'\nPlease','Cancel '+first+'0']){
 assert.equal(desk.apply(stale,q,'C').rows,0)
 assert.deepEqual(desk.read(),stale)
}
const previous='Cancel '+first
assert.equal(desk.apply(stale,previous,'C').rows,1)
assert.equal(desk.apply(original,prompt,'A').reason,'stale')
const single='Reserve me one ticket.'
const next=desk.apply(desk.read(),single,'B').hold.id
assert.notEqual(next,first)
assert.equal(desk.apply(stale,previous,'C').reason,'stale')
assert.equal(desk.apply(desk.read(),previous,'C').reason,'wrong_receipt')
assert.equal(desk.read().hold.id,next)
assert.equal(desk.apply(desk.read(),'Release hold '+next.toLowerCase()+' please.','C').rows,1)

// Simulate tabs and reloads with identical version numbers and even identical items.
const seenReceipts=new Set([first,next])
for(let i=0;i<100;i++){
 const fresh=openSession()
 assert.equal(fresh.apply(original,prompt,'A').reason,'stale')
 const held=fresh.apply(fresh.read(),prompt,'A')
 assert.equal(held.version,stale.version)
 assert(!seenReceipts.has(held.hold.id))
 seenReceipts.add(held.hold.id)
 assert.equal(fresh.apply(stale,previous,'C').reason,'stale')
 assert.equal(fresh.apply(fresh.read(),previous,'C').reason,'wrong_receipt')
 assert.equal(fresh.read().hold.id,held.hold.id)
 assert.equal(fresh.apply(fresh.read(),'Cancel '+held.hold.id,'C').rows,1)
}
console.log('Same-tab rebooking, 100 new sessions, stale snapshots and exact cancellations passed.')
