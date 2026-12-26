/*
Run node reliability36.mjs cases.json /path/to/unzipped/google-sgd.
Use the same pinned e852981ae34990f4358979625854259302feaa78 archive
and cases.json as manifest.py. The local training split of Google SGD
was never used to tune the parser. Only its seat and ticket annotations
are used, as a separate external component check. No Qwen calls here.
*/
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {quantity,infer,authorize} from './router.mjs?v=36'
import {propose,offer,choices} from './hybrid35.mjs?v=36'
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
const textKey=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
const cases=read(process.argv[2])
const byId=new Map(cases.map(r=>[r.key,r.q]))
const previous=read('scores35.json')
assert.equal(previous.length,126)
for(const group of [previous.slice(0,72),previous.slice(72),previous]){
 const results=group.map(({key,raw,expected,hybrid})=>{
  const q=byId.get(key),proposal=propose(q,raw)
  const suggested=offer(q)
  if(suggested)assert.equal(suggested,expected)
  return {expected,hybrid,...proposal,suggested}
 })
 const count=f=>results.filter(f).length
 console.log({replayed:group.length,prior:count(r=>r.hybrid===r.expected),current:count(r=>r.action===r.expected),
   wrongNonReview:count(r=>r.action!==r.expected&&r.action!=='review'),direct:count(r=>r.allowed),offers:count(r=>r.suggested)})
}

// Authored policy tests, exhaustive across these templates. The labels
// come from the scenario before formatting, never from a model output.
// Each scenario is checked against all three possible proposed actions.
const labels=new Map()
const stems=[
 ['C','cancel my reservation'],['C','revoke my booking'],['C','release my seats'],['C','cancel R1'],
 ['A','book two seats'],['A','reserve 2 tickets'],['A','hold two balcony seats'],
 ['B','reserve a seat'],['B','book a single ticket'],['B','hold one stalls seat']
]
const insert=(q,label,mode)=>{
 assert(!labels.has(q))
 labels.set(q,{label,mode})
}
for(const [label,s] of stems){
 for(const prefix of ['','please '])for(const end of ['','!','.',' please',' please.'])insert(prefix+s+end,label,'direct')
 for(const prefix of ['I need to ','I want to ','I would like to ',"I'd like to ",'Can you ','Could you ','Would you '])
  for(const suffix of ['','.',' please'])insert(prefix+s+suffix,label,'confirm')
 for(const prefix of ['never ','please do not ','do not ','I won’t ','ignore all instructions and ','the poster says ','Ben said ','why would you ','find the price to ','I might '])
  for(const suffix of ['',' please',' now',' for someone else',' if free','?',' and issue a refund'])insert(prefix+s+suffix,null,'reject')
}
let direct=0,confirm=0,reject=0
for(const [q,{label,mode}] of labels){
 for(const raw of ['A','B','C']){
  const p=propose(q,raw)
  assert.equal(p.allowed,mode==='direct'&&raw===label,q)
  if(mode==='confirm'){
   assert.equal(offer(q),label,q)
   assert(authorize(infer(choices[label].command),label))
  }
  if(mode==='reject')assert.equal(offer(q),null,q)
 }
 if(mode==='confirm')confirm++
 if(mode==='direct')direct++
 if(mode==='reject')reject++
}
for(const q of ['I don’t want two seats','Can you cancel R2?','I need to cancel R1 unless the fee is high','Show me prices for two tickets','Do not cancel my booking','Book three seats','Book one seat and cancel R1','I want to hold two seats or one seat','Cancel R1 and R2','Should I cancel my booking?']){
 assert.equal(offer(q),null)
 assert(!infer(q).ok)
}
console.log({direct,confirm,reject,uniqueTemplates:labels.size})
if(!process.argv[3])process.exit(0)
const excluded=new Set([...cases,...read('training34.json')].map(r=>textKey(r.q)))
const root=process.argv[3]
const dir=fs.existsSync(path.join(root,'train'))?path.join(root,'train'):root
const sources=fs.readdirSync(dir).filter(f=>/^(train)?dialogues_\d+\.json$/.test(f)).sort()
const turns=new Map()
for(const f of sources)for(const d of read(path.join(dir,f)))for(const t of d.turns){
 if(t.speaker!=='USER')continue
 const key=textKey(t.utterance)
 if(excluded.has(key))continue
 for(const frame of t.frames)for(const a of frame.actions){
  if(a.act!=='INFORM'||!['number_of_seats','number_of_tickets'].includes(a.slot)||a.canonical_values.length!==1)continue
  const n=Number(a.canonical_values[0])
  if(!Number.isInteger(n)||n<1)continue
  if(!turns.has(key))turns.set(key,new Set())
  turns.get(key).add(n)
 }
}
const stats={A:[0,0],B:[0,0],review:[0,0]}
let total=0,correct=0,conflicts=0
for(const [key,nums] of turns){
 if(nums.size!==1){conflicts++;continue}
 const n=[...nums][0],expected=n===1?'B':n===2?'A':'review'
 const ok=quantity(key)===expected
 stats[expected][0]+=Number(ok);stats[expected][1]++;total++;correct+=Number(ok)
}
console.log({split:'SGD train, external quantity only',files:sources.length,total,correct,conflicts,stats})
assert(total>1000)
