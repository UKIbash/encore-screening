import {infer,quantity,authorize} from './router.mjs'
import {infer as old} from './quick25.mjs'
import fs from 'node:fs'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
const input=fs.readFileSync(process.argv[2])
assert.equal(crypto.createHash('sha256').update(input).digest('hex'),'ff1c2b5b43e4cdb6b9ea391b6dbefd258127253faefb3ed198b3eb24beee4dc5')
const rows=JSON.parse(input)
for(const unique of [false,true]){
 const seen=new Set(),m={}
 for(const {q,expected,task,domain} of rows){
  const key=task+q.toLowerCase().trim()
  if(unique&&seen.has(key))continue
  seen.add(key)
  const r=infer(q),before=old(q).action
  for(const k of [task,domain,task+' '+expected].filter(Boolean)){
   const x=m[k]??={n:0,old:0,new:0,autoCancel:0}
   x.n++
   x.old+=(task==='intent'&&before!=='C'?'other':before)===expected
   x.new+=(task==='intent'?(r.intent?'C':'other'):quantity(q))===expected
   x.autoCancel+=authorize(r,'C')
  }
 }
 console.log(unique?'Unique':'Full',m)
}
