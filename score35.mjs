import {route} from './hybrid35.mjs'
import {infer,authorize} from './router.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const read=p=>JSON.parse(fs.readFileSync(p))
const data=read(process.argv[2])
const map=new Map(data.map(r=>[r.key,r]))
const base=read('scores34.json')
const fresh=read(process.argv[3])
assert.equal(fresh.length,54)
const rows=[...base,...fresh].map(({key,prediction,action,expected})=>{
 const row=map.get(key)
 assert.equal(row.expected,expected)
 const raw=prediction??action
 assert(['A','B','C'].includes(raw))
 const result=route(row.q,raw)
 const instant=infer(row.q)
 if(result.allowed)assert.equal(raw,result.action)
 return {key,expected,raw,hybrid:result.action,instant:instant.action,allowed:result.allowed}
})
assert.equal(new Set(rows.map(r=>r.key)).size,126)
for(const g of [rows.slice(0,72),rows.slice(72,114),rows.slice(114),rows.slice(72)]){
 console.log(g.length,...['raw','hybrid','instant'].map(k=>g.filter(r=>r.expected===r[k]).length),g.filter(r=>r.allowed).length)
}
for(const key of ['A','B','C','review'])assert(!route('I don’t want two seats',key).allowed)
assert(!route('Hold two balcony seats','B').allowed)
assert(route('Hold two balcony seats','A').allowed)
assert(route('Cancel my booking','C').allowed)
fs.writeFileSync('scores35.json',JSON.stringify(rows,null,1))
