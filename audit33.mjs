import {infer,quantity,authorize} from './router.mjs'
import {infer as old} from './quick25.mjs'
import fs from 'node:fs'
const [source,data]=process.argv.slice(2).map(p=>JSON.parse(fs.readFileSync(p)))
const norm=q=>q.trim().toLowerCase()
const known=new Set(['train','val','oos_train','oos_val'].flatMap(k=>source[k].map(([q])=>norm(q))))
const seen=new Set(),results=[]
for(const {key,q,task,expected,domain} of data){
 const r=infer(q),before=old(q).action
 const skip=task==='intent'?known.has(norm(q)):seen.has(norm(q))
 if(task==='quantity')seen.add(norm(q))
 const predicted=task==='intent'?(r.intent?'C':'other'):quantity(q)
 results.push({key,task,domain,expected,predicted,skip,cancel:authorize(r,'C'),legacy:task==='intent'&&before!=='C'?'other':before})
}
for(const t of ['intent','quantity']){
 const rows=results.filter(r=>r.task===t&&!r.skip)
 console.log(t,rows.length,rows.filter(r=>r.expected===r.predicted).length,rows.filter(r=>r.expected==='C').length,rows.filter(r=>r.predicted==='C').length,rows.filter(r=>r.cancel).length)
}
fs.writeFileSync('predictions.csv','key,task,expected,predicted,legacy,excluded,can_cancel\n'+results.map(r=>[r.key,r.task,r.expected,r.predicted,r.legacy,+r.skip,+r.cancel].join(',')).join('\n')+'\n')
