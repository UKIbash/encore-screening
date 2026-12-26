import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {predictRecovery} from './recovery38.mjs'
const models=['bayes','nearest','robust']
const fingerprints=['5e99a353d2b795d5da40484a3799790f09547acb79c75d97338313d186904510','2aff88773997289e39390f3fb775824df29782c606517ea529f64d9d435c8027']
const seen=new Set()
const results=['blind39','holdout39'].map((name,i)=>{
 const raw=readFileSync(new URL(name+'.json',import.meta.url),'utf8').replaceAll('\r\n','\n')
 const sha=createHash('sha256').update(raw).digest('hex')
 assert.equal(sha,fingerprints[i])
 const rows=JSON.parse(raw)
 for(const {text} of rows){assert(!seen.has(text));seen.add(text)}
 const predictions=rows.map(({text})=>models.map(m=>predictRecovery(text,m).action))
 const summary=models.map((model,j)=>{
  const count=fn=>rows.filter((r,k)=>fn(r.expected,predictions[k][j])).length
  return {model,n:rows.length,correct:count((a,p)=>a===p),falseRetry:count((a,p)=>p==='retry'&&a!==p),falseFinish:count((a,p)=>p==='finish'&&a!==p)}
 })
 console.table(summary)
 return {name,sha,summary,predictions}
})
const path=new URL('results39.json',import.meta.url)
if(process.argv.includes('--save'))writeFileSync(path,JSON.stringify(results,null,2)+'\n')
else assert.deepEqual(results,JSON.parse(readFileSync(path)))
