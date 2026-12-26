// Saved SQLite trigger records provide labels independently of SDK export.
// Never use the trace ID, run order or injected fault as a predictive feature.
export const fields=['status','rows','survivor','target','prior']
export function proof(trials){
 const records=[],missing=[],seen=new Set()
 for(const trial of trials){
  for(const write of trial.ledger){
   const key=write.trace+'/'+write.span
   if(seen.has(key))throw Error('Duplicate journal key')
   seen.add(key)
   const matches=trial.spans.filter(s=>s.trace_id===write.trace&&s.span_id===write.span)
   if(!matches.length){missing.push(write);continue}
   const s=matches[0],a=s.attributes
   if(matches.length!==1||a['sentry.op']!=='db.sql.query')throw Error('Ambiguous span link')
   const data={status:s.status}
   for(const name of fields.slice(1))data[name]=a['encore.'+name]
   if(fields.some(f=>data[f]==null)||data.rows!==1||!write.target||!write.removed)throw Error('Incomplete write evidence')
   records.push({data,write,wrong:write.target!==write.removed})
  }
 }
 const pairs=records.filter(r=>!r.wrong).flatMap(good=>records.filter(r=>r.wrong).map(bad=>[good,bad]))
 if(!pairs.length)throw Error('Both outcomes required')
 const indistinguishable=keys=>pairs.filter(([a,b])=>keys.every(k=>a.data[k]===b.data[k]))
 const subsets=Array.from({length:2**fields.length},(_,mask)=>{
  const keys=fields.filter((_,i)=>mask&(1<<i))
  return {mask,keys,count:indistinguishable(keys).length}
 })
 const exact=subsets.filter(r=>!r.count)
 const minimal=exact.filter(r=>!exact.some(s=>s!==r&&(s.mask&r.mask)===s.mask))
 return {records,missing,pairs,indistinguishable,subsets,minimal}
}
export function showProof(parent,trials){
 const result=proof(trials)
 const {records,missing,pairs,indistinguishable,minimal,subsets}=result
 parent.innerHTML=`
 <small>Trace audit · saved HTTP crash trials</small>
 <h2>Which fields expose a wrong cancellation?</h2>
 <p>A valid cancellation and an unauthorized one both returned OK. Reveal fields to see how many pairs still look identical. The example changes to show a remaining match.</p>
 <div class="field39"><label><input type="checkbox" value="target"> Target · authorized purchase</label><label><input type="checkbox" value="prior"> Prior · purchase at the seat</label></div>
 <p class="count39" role="status"></p>
 <div class="grid"></div>
 <details><summary>How the comparison works</summary>
 <p class="method39"></p><p class="missing39"></p>
 <a href="sandbox38.json">Inspect the SQLite journal and local Sentry SDK trees</a> · <a href="https://github.com/UKIbash/encore-screening/blob/main/proof39.md">Method and model comparison</a>
 </details>`
 const set=(sel,value)=>{parent.querySelector(sel).textContent=value}
 set('.method39','Joined '+records.length+' writes to SQL spans using both trace and span IDs. For each valid write, compare it with each unauthorized write. The SQLite trigger records what was removed. Testing all '+subsets.length+' subsets of status, rows, survivor, target and prior found these minimal sets here: '+(minimal.map(r=>r.keys.join(' + ')).join(', ')||'none')+'. These pairs reuse observations and do not estimate accuracy on new traffic.')
 set('.missing39',missing.length+' other commits lacked an exported SQL span. They remain outside this comparison. Trace prefixes: '+missing.map(x=>x.trace.slice(0,8)).join(', ')+'.')
 const inputs=[...parent.querySelectorAll('input')]
 function draw(){
  const keys=fields.slice(0,3).concat(inputs.filter(x=>x.checked).map(x=>x.value))
  const matches=indistinguishable(keys)
  set('.count39',matches.length+' / '+pairs.length+' pairs still indistinguishable')
  const grid=parent.querySelector('.grid')
  grid.replaceChildren()
  for(const r of matches[0]||pairs[0]){
   const article=document.createElement('article')
   const title=document.createElement('h3')
   title.textContent=r.wrong?'Unauthorized deletion':'Valid cancellation'
   article.append(title)
   for(const k of fields){
    const row=document.createElement('div'),value=document.createElement('b')
    value.textContent=keys.includes(k)?String(r.data[k]):'hidden'
    row.append(k,value);article.append(row)
   }
   const trace=document.createElement('code')
   trace.textContent='Trace '+r.write.trace.slice(0,8)
   article.append(trace);grid.append(article)
  }
 }
 inputs.forEach(input=>input.onchange=draw)
 draw()
}
