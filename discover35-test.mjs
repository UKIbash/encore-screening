import assert from 'node:assert/strict'
import {orders,legal,search,replay,checks,minimize,observe} from './discover35.mjs'
const rows=search(),fail=rows.filter(r=>r.wrong)
assert.equal(new Set([...orders()].map(String)).size,47)
assert.equal(rows.length,752)
assert.equal(fail.length,196)
for(const order of [['release','sale','reply','random'],['release','sale','reply','delay'],['release','sale','retry','reply'],['release','sale','sale','reply']])assert(!legal(order))
assert(observe([{operation:'delete',purchase:2}]))
assert(!observe([{operation:'insert',purchase:2}]))
for(const r of rows){
 const exposed=r.order.indexOf('retry')>r.order.indexOf('sale')
 const expected=exposed&&(r.check==='Seats'||r.buyer==='Ada'&&(r.check==='Buyer'||r.check==='Receipt'&&r.reused))
 assert.equal(r.wrong,expected)
 assert.equal(r.survivor,expected?undefined:2)
 assert.equal(r.affected,Number(expected))
 assert.equal(r.journal[0].purchase,1)
 if(!r.wrong)continue
 const order=minimize(r)
 assert(legal(order)&&replay({...r,order}).wrong)
 assert.equal(order.length,4)
 for(const shorter of orders())if(shorter.length<order.length)assert(!replay({...r,order:shorter}).wrong)
}
assert.equal(new Set(fail.map(r=>minimize(r).join(','))).size,2)
console.log(rows.length,fail.length,checks.map(c=>fail.filter(r=>r.check===c).length))
