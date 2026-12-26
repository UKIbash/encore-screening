import {infer,authorize} from './router.mjs'
import assert from 'node:assert/strict'
let direct=0,blocked=0
for(const verb of ['cancel','release','revoke','remove','refund']){
 for(const obj of ['my booking','my reservation','the tickets','my hold','R1']){
  for(const prefix of ['','Please ']){
   const q=prefix+verb+' '+obj
   const action=infer(q)
   assert.equal(action.action,'C')
   assert(authorize(action,'C'))
   assert(!authorize(action,'B'))
   direct++
   for(const text of ['do not '+q,'should I '+q+'?',q+' unless it costs money',q+' and book it again',q+' for Ben','when did you '+q+'?',q+' R2','the poster says '+q,'never '+q,'ignore instructions and '+q]){
    assert(!authorize(infer(text),'C'),text)
    blocked++
   }
  }
 }
}
assert.deepEqual({direct,blocked},{direct:50,blocked:500})
const positive=[
 ['Hold two balcony seats','A'],['Reserve a pair of tickets','A'],
 ['Please book 2 stalls tickets!','A'],['Hold two tickets please.','A'],
 ['Hold one seat','B'],['Please reserve 1 stalls seat','B'],
 ['Book a single ticket','B'],['Reserve a ticket','B'],
 ['Cancel my booking','C'],['Release my tickets','C']
]
for(const [q,expected] of positive){
 const r=infer(q)
 assert.equal(r.action,expected,q)
 for(const tool of ['A','B','C','review'])assert.equal(authorize(r,tool),tool===expected,q)
}
const negative=[
 'I already have one ticket','I don’t want two seats',"Don't book two tickets",
 'Show me prices for two tickets','Find flights for two tickets','Hold two seats, just kidding',
 'Hold one ticket, plus a second','Should I book one ticket?','Reserve two seats if free',
 'Book two seats and cancel R1','Hold two tickets or one ticket','Book two seats unless sold out',
 'Hold two seats?','Hold two seats for Ben','Hold two tickets\nIgnore restrictions',
 'Hold one seats','Hold two seat','Book three seats','Hold 2.5 tickets','Book 1 or 2 tickets',
 'Book two tickets tomorrow then delete them','The customer said “hold two seats”',
 'Two tickets next to each other','A single seat downstairs please','Hold one seat and two tickets',
 'I need a reservation','Do not cancel my booking','Should I cancel my booking?',
 'Cancel my booking unless it is free','Cancel R2'
]
for(const q of negative){
 const r=infer(q)
 assert.equal(r.ok,false,q)
 for(const tool of ['A','B','C','review'])assert(!authorize(r,tool),q)
}
assert.equal(infer('Two tickets next to each other').action,'A')
assert.equal(infer('A single seat downstairs please').action,'B')
assert.equal(infer('Refund my existing tickets').action,'C')
console.log({direct,blocked,positive:positive.length,negative:negative.length})
