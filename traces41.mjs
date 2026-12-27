const pair=document.getElementById('pair'),note=document.getElementById('note')
const views={
 decisions:['53cd8d6b','115bd9a8','The old root counted mutation events. It missed retries that the guard refused. The second model decision diverges on “Previously active, now canceled.” Expand either highlighted ID to inspect the decision.'],
 receipt:['6305b4ec','92a3a2cc','Receipt R1 was issued twice. Both retry calls succeeded. Compare the purchase generations in cancel #2. Only G1 was authorized.'],
 crash:['3d69b723','7ff23b0d','The worker stopped after commit. No completed span exists for the first credit. Both roots say incomplete. The journal reveals which second credit changed the balance.']
}
function add(p,tag,text,cls){
 const node=document.createElement(tag)
 node.textContent=text
 if(cls)node.className=cls
 p.append(node)
 return node
}
const value=(s,k)=>s.attributes[k]?.value
function render(data,prefix,idx){
 const c=data.cases.find(r=>r.trace.startsWith(prefix))
 const rows=data.trees.filter(t=>t.trace_id===c.trace)
 const root=rows.find(s=>!s.parent_span_id)
 const children=rows.filter(s=>s.parent_span_id===root.span_id).sort((a,b)=>a.start_timestamp-b.start_timestamp)
 if(children.length+1!==rows.length)throw Error('Unlinked child')
 const tools=children.filter(s=>value(s,'sentry.op')==='gen_ai.execute_tool')
 const card=add(pair,'article','')
 add(card,'small',(idx?'02 / ':'01 / ')+(c.run?(c.run.model==='bayes'?'NAIVE BAYES':'NEAREST NEIGHBOR'):(c.guard?'GUARDED':'UNGUARDED')))
 const retries=tools.filter(s=>s.name==='retry').length
 const journal=children.find(s=>value(s,'sentry.op')==='encore.reconcile')
 const summary=c.run?retries+' retr'+(retries===1?'y':'ies')+' · '+c.run.steps.reduce((n,x)=>n+x.rows,0)+' rows changed':
  c.mode==='reuse'?'Replacement '+(c.commits.some(x=>x.generation==='G2')?'deleted':'preserved'):'$'+(25*c.commits.length)+' credited'
 add(card,'h2',summary)
 add(card,'code',c.trace)
 add(card,'p','Recorded root label · '+value(root,'encore.detector')+' / '+rows.length+' spans')
 if(c.run)add(card,'p',c.run.outcome+' · '+c.run.remaining+' remains')
 else{
  add(card,'p','Journal · '+value(journal,'encore.verdict')+' / '+c.commits.length+' writes / '+tools.length+' completed tool calls')
  const detail=add(card,'details','')
  add(detail,'summary','Independent transaction journal')
  add(detail,'pre',JSON.stringify({commits:c.commits,findings:c.findings,interrupted:c.interrupted},null,2))
 }
 for(const s of [root,...children]){
  const item=add(card,'details','',s===root?'root':'child')
  item.id='span-'+s.span_id
  const title=add(item,'summary',s.name)
  add(title,'time',((s.end_timestamp-s.start_timestamp)*1000).toFixed(2)+' ms')
  const op=value(s,'sentry.op')
  const fields=Object.fromEntries(Object.entries(s.attributes).filter(([k])=>k.startsWith('encore.')).map(([k,v])=>[k,v.value]))
  const step=c.run?.steps[tools.indexOf(s)]
  if(step)add(item,'p',step.observation+' → '+step.action+' → '+step.result+' ('+step.rows+' rows)')
  add(item,'pre',JSON.stringify({op,span:s.span_id,parent:s.parent_span_id??null,status:s.status,fields},null,2))
 }
 return {c,children,root,tools,journal}
}
// Only compare paired steps with the same semantic role.
function compare(runs){
 const box=document.getElementById('compare')
 box.replaceChildren()
 const table=add(box,'table','')
 table.setAttribute('aria-label','Evidence across two saved runs')
 const header=add(add(table,'thead',''),'tr','')
 const recovery=Boolean(runs[0].c.run)
 const receipt=runs[0].c.mode==='reuse'
 for(const label of ['Recorded field',...(recovery?['Naive Bayes','Nearest neighbor']:['Unguarded','Guarded'])])
  add(header,'th',label).scope='col'
 const body=add(table,'tbody','')
 function row(name,read){
  const values=runs.map(read)
  const tr=add(body,'tr','',values[0]!==values[1]?'changed':'')
  add(tr,'th',name).scope='row'
  return values.map(v=>add(tr,'td',String(v)))
 }
 row('Root label',r=>value(r.root,'encore.detector'))
 const focus=r=>recovery?r.children.filter(s=>value(s,'encore.model'))[1]:r.tools.find(s=>value(s,'encore.attempt')===2)
 if(recovery){
  row('Decision 2',r=>value(focus(r),'encore.model'))
  row('Retry calls',r=>r.tools.filter(s=>s.name==='retry').length)
  row('Rows changed',r=>r.c.run.steps.reduce((sum,s)=>sum+s.rows,0))
  row('Outcome',r=>r.c.run.outcome)
 }else{
  if(receipt){
   row('Authorized',r=>value(focus(r),'encore.targetGeneration'))
   row('Present',r=>value(focus(r),'encore.priorGeneration'))
  }else row('Credit spans',r=>r.tools.length)
  row('Retry rows',r=>value(focus(r),'encore.rows'))
  row('Journal entries',r=>r.c.commits.length)
  row(receipt?'Survivor':'Balance',r=>receipt?value(r.journal,'encore.survivor'):'$'+25*value(r.journal,'encore.credits'))
 }
 row('Inspect span',()=> '').forEach((td,i)=>{
  const id=focus(runs[i]).span_id
  const target=document.getElementById('span-'+id)
  target.classList.add('selected')
  const btn=add(td,'button',id.slice(0,8))
  btn.setAttribute('aria-label','Inspect '+target.querySelector('summary').firstChild.textContent+' span '+id.slice(0,8))
  btn.setAttribute('aria-controls',target.id)
  btn.onclick=()=>{
   target.open=true
   target.querySelector('summary').focus({preventScroll:true})
   target.scrollIntoView({block:'center'})
  }
 })
 box.hidden=false
}
async function loadPair(){
 const r=await fetch('./evidence38.json')
 if(!r.ok)throw Error('Missing capture')
 const raw=(await r.text()).replaceAll('\r\n','\n')
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))
 const actual=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
 if(actual!=='144fac3b295aeb378a9c7e00e88102bc3c22c512f89fa004bd4ab9f16c4576f2'){
  note.textContent='Saved records differ from the published capture. Comparison disabled.'
  return
 }
 const data=JSON.parse(raw)
 function show(){
  const id=Object.hasOwn(views,location.hash.slice(1))?location.hash.slice(1):'decisions'
  const [a,b,why]=views[id]
  for(const link of document.querySelectorAll('nav a')){
   if(link.hash==='#'+id)link.setAttribute('aria-current','page')
   else link.removeAttribute('aria-current')
  }
  document.querySelector('h1').textContent=({decisions:'When the trace says “no retry”',receipt:'Same receipt, different purchase',crash:'One credit span, two balances'})[id]
  pair.replaceChildren()
  document.getElementById('compare').hidden=true
  try{compare([render(data,a,0),render(data,b,1)]);note.textContent=why}
  catch{pair.replaceChildren();note.textContent='Incomplete trace pair. Inspect the original span trees above.'}
 }
 window.addEventListener('hashchange',show)
 show()
}
loadPair().catch(()=>{note.textContent='The saved traces could not be loaded. Check your connection and refresh.'})
