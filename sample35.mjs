import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const rows=JSON.parse(fs.readFileSync(process.argv[2]))
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage()
 await p.goto('https://ukibash.github.io/encore-screening/?v=35#live')
 const out=[]
 for(const {q,key,expected} of rows){
  const action=await p.evaluate(request=>new Promise((resolve,reject)=>{
   const w=window.encoder??=new Worker('worker34.mjs?v=34',{type:'module'})
   w.onerror=()=>reject(Error('Worker unavailable'))
   w.onmessage=({data})=>{if(data.error)reject(Error(data.error));else if(!data.notice)resolve(data.action)}
   w.postMessage({request,system:'adapter34'})
  }),q)
  assert(['A','B','C'].includes(action))
  out.push({key,expected,action})
 }
 fs.writeFileSync('new-predictions.json',JSON.stringify(out))
}finally{await b.close()}
