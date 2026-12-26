/** Run node execution37-external.mjs dev/ against the Google SGD dev split
 * pinned in evaluation.md. The dataset labels quantities, not consent.
 * No actual bookings are made. Keep only messages with a unique quantity.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {infer,authorize} from './router.mjs?v=37'
import {openSession} from './execution37.mjs'
const dir=process.argv[2]
const files=fs.readdirSync(dir).filter(f=>/^(dev)?dialogues_\d+\.json$/.test(f)).sort()
assert.equal(files.length,20)
const turns=new Map()
for(const f of files)for(const d of JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')))for(const t of d.turns){
 if(t.speaker!=='USER')continue
 const key=t.utterance.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
 for(const frame of t.frames)for(const a of frame.actions){
  if(a.act!=='INFORM'||!['number_of_seats','number_of_tickets'].includes(a.slot)||a.canonical_values.length!==1)continue
  const n=Number(a.canonical_values[0])
  if(!Number.isInteger(n)||n<1)continue
  if(!turns.has(key))turns.set(key,new Set())
  turns.get(key).add(n)
 }
}
let total=0,baseline=0,completed=0,wrongCount=0
for(const [q,nums] of turns){
 if(nums.size!==1)continue
 total++
 const p=infer(q)
 if(authorize(p,p.action)&&['A','B'].includes(p.action))baseline++
 const desk=openSession()
 const r=desk.apply(desk.read(),q,p.action)
 if(r.rows){
  completed++
  if(!nums.has(r.hold.count))wrongCount++
 }
}
console.log({split:'Google SGD dev · no consent labels',total,baseline,completed,wrongCount})
assert.equal(wrongCount,0)
