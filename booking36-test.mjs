import {serve} from './booking36.mjs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const uri=process.env.ENCORE_DB
const token=randomUUID(), seat=randomUUID()
let api=await serve(uri,token)
async function call(method,id='',status=200,key=token){
 const r=await fetch(api.url+'/seat/'+seat+(id?'/'+id:''),{method,headers:{authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)})
 assert.equal(r.status,status)
 return r.json()
}
try{
 await call('GET','',401,'bad-key')
 const {purchase:old}=await call('POST','',201)
 await call('POST','',409)
 await call('DELETE','',405)
 const result=await Promise.all(Array.from({length:32},()=>call('DELETE',old)))
 assert.equal(result.reduce((s,r)=>s+r.rows,0),1)
 const {purchase:next}=await call('POST','',201)
 assert.notEqual(old,next)
 await api.close()
 api=await serve(uri,token)
 assert.equal((await call('GET')).purchase,next)
 const stale=await Promise.all(Array.from({length:100},()=>call('DELETE',old)))
 assert.equal(stale.reduce((s,r)=>s+r.rows,0),0)
 assert.equal((await call('GET')).purchase,next)
 assert.equal((await call('DELETE',next)).rows,1)
 await call('GET','',404)
 console.log('HTTP + PostgreSQL: 1/32 original deletes committed, restart survived, 0/100 stale deletes, 1/1 fresh delete. Authorization and conflict controls passed.')
}finally{await api.close()}
