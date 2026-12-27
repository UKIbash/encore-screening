const panel=document.querySelector('section')
const status=document.querySelector('#answer')
const buttons=[...document.querySelectorAll('button')]
function line(parent,tag,text){
 const e=document.createElement(tag)
 e.textContent=text
 parent.append(e)
 return e
}
function card(run,proof){
 const step=run.steps[1]
 const {spans}=proof.captures.find(c=>c.trace_id===run.trace_id)
 const sql=spans.find(s=>s.op==='db.sql.query' && s.data['encore.prior']==='R2')
 const tool=spans.find(s=>s.span_id===sql.parent_span_id && s.op==='gen_ai.execute_tool')
 const rows=sql.data['encore.rows']
 if(tool.description!==step.action || rows!==step.rows)throw Error('Inconsistent capture')
 const article=document.createElement('article')
 line(article,'small',run.lost?'TIMEOUT':'SUCCESS')
 line(article,'h2',run.guard?'Customer + receipt':'Customer only')
 line(article,'strong',run.survivor==='R2'?'R2 survived':'R2 deleted').className=run.survivor==='R2'?'safe':''
 line(article,'p','Qwen chose '+run.steps.map(s=>s.action).join(' → '))
 line(article,'b','Target '+sql.data['encore.target']+' · Found '+sql.data['encore.prior']+' · '+rows+(rows===1?' row':' rows'))
 line(article,'p','Deletion journal · '+run.removed.join(' → '))
 const d=line(article,'details','')
 line(d,'summary','Inspect model and SQL')
 line(d,'p',proof.system)
 line(d,'code',proof.user+step.history)
 line(d,'p','Turn 2 · '+step.input+' tokens in / 1 out')
 line(d,'code','Top logits · '+step.top.map(t=>t.token+' '+t.logit).join(' / '))
 line(d,'code','Trace '+run.trace_id)
 line(d,'code','Tool '+tool.span_id+' → SQL '+sql.span_id)
 line(d,'code',sql.description)
 return article
}
try{
 const res=await fetch('autonomous42.json')
 if(!res.ok)throw Error('Cannot read captures')
 const proof=await res.json()
 const get=(lost,guard)=>card(proof.runs.find(r=>r.lost===lost&&r.guard===guard),proof)
 const baseline=get(true,false),other=[get(true,true),get(false,false)]
 function select(i){
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
  panel.replaceChildren(baseline,other[i])
  status.textContent=i?'Only the reply changed. Both retries deleted R2.':'Only the SQL predicate changed. The receipt check saved R2.'
 }
 select(0)
 buttons.forEach((b,i)=>{b.disabled=false;b.onclick=()=>select(i)})
}catch{
 status.textContent='Could not verify the recorded runs. Reload or open the raw captures below.'
}