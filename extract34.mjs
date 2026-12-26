
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const read=f=>JSON.parse(fs.readFileSync(f))
const data=read(process.argv[2]),rows=[...read('training34.json'),...read(process.argv[3])]
const seen=new Set(rows.map(r=>r.q.toLowerCase()))
const key=r=>createHash('sha256').update('v34'+r.key).digest('hex')
data.sort((a,b)=>key(a).localeCompare(key(b)))
for(const label of 'ABC'){
 let count=0
 for(const r of data){
  if(r.expected!==label||[...r.q].length>120||seen.has(r.q.toLowerCase()))continue
  seen.add(r.q.toLowerCase());rows.push(r)
  if(++count===16)break
 }
}
assert.equal(rows.length,108)
assert.deepEqual(rows.slice(36).map(r=>r.key),read('scores34.json').map(r=>r.key))
if(process.argv.includes('--check'))process.exit(0)
const {chromium}=await import('playwright')
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage()
 await p.goto('https://ukibash.github.io/encore-screening/?v=34#live')
 const out=[]
 for(const row of rows){
  const vec=await p.evaluate(request=>new Promise((resolve,reject)=>{
   const w=window.encoder??=new Worker('worker34.mjs?v=34',{type:'module'})
   w.onerror=()=>reject(Error('worker unavailable'))
   w.onmessage=({data})=>{if(data.error)reject(Error(data.error));else if(!data.notice)resolve(data.vec)}
   w.postMessage({request,system:'adapter34',extract:true})
  }),row.q)
  assert.equal(vec.length,2048)
  out.push({...row,vec})
 }
 fs.writeFileSync('batch34-results.json',JSON.stringify(out))
}finally{await b.close()}

