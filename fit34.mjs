import fs from 'node:fs'
import {infer,authorize} from './router.mjs'
import {head,fit} from './head.mjs'
const rows=JSON.parse(fs.readFileSync(process.argv[2]||'batch34-results.json'))
const tr=rows.slice(0,36)
if(tr.length!==36)throw Error(rows.length)
const params=fit(tr.map(r=>({label:r.expected,x:r.vec.map(n=>+n.toFixed(4))})))
fs.writeFileSync('params.mjs','export default '+JSON.stringify(params))
const res=rows.slice(36).map(({key,q,expected,vec,ms})=>{
 const prediction=head(vec,params)[0][0],dispatch=authorize(infer(q),prediction)
 return {key,expected,prediction,dispatch,ms:Math.round(ms)}
})
for(let group of [res.slice(0,24),res.slice(24)]){
 console.log(group.length,group.filter(x=>x.expected===x.prediction).length,group.filter(x=>x.dispatch).length,group.filter(x=>x.dispatch&&x.prediction!==x.expected).length)
 console.log(group.filter(x=>x.expected!==x.prediction).map(x=>x.expected+x.prediction))
}
if(res.length===72)fs.writeFileSync('scores34.json',JSON.stringify(res,null,1))

