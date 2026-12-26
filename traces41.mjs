const pair=document.getElementById('pair'),note=document.getElementById('note')
const views={
 decisions:['53cd8d6b','115bd9a8','The old root counted mutation events. It missed retries that the guard refused. Count the retry tool calls below, then compare the rows they changed.'],
 receipt:['6305b4ec','92a3a2cc','Receipt R1 was issued twice. Compare cancel #2 against the journal. Only generation G1 was authorized.'],
 crash:['3d69b723','7ff23b0d','The worker stopped after commit. No completed span exists for the first credit. Count durable credits, then look at the completed tool calls.']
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
 add(card,'p','Root verdict · '+value(root,'encore.detector')+' / '+rows.length+' spans')
 if(c.run)add(card,'p',c.run.outcome+' · '+c.run.remaining+' remains')
 else{
  add(card,'p','Journal · '+value(journal,'encore.verdict')+' / '+c.commits.length+' writes / '+tools.length+' completed tool calls')
  const detail=add(card,'details','')
  add(detail,'summary','Independent transaction journal')
  add(detail,'pre',JSON.stringify({commits:c.commits,findings:c.findings,interrupted:c.interrupted},null,2))
 }
 for(const s of [root,...children]){
  const item=add(card,'details','',s===root?'root':'child')
  const title=add(item,'summary',s.name)
  add(title,'time',((s.end_timestamp-s.start_timestamp)*1000).toFixed(2)+' ms')
  const op=value(s,'sentry.op')
  const fields=Object.fromEntries(Object.entries(s.attributes).filter(([k])=>k.startsWith('encore.')).map(([k,v])=>[k,v.value]))
  const step=c.run?.steps[tools.indexOf(s)]
  if(step)add(item,'p',step.observation+' → '+step.action+' → '+step.result+' ('+step.rows+' rows)')
  add(item,'pre',JSON.stringify({op,span:s.span_id,parent:s.parent_span_id??null,status:s.status,fields},null,2))
 }
}
try{
 const r=await fetch('./evidence38.json')
 if(!r.ok)throw Error('Missing capture')
 const data=await r.json()
 function show(){
  const id=Object.hasOwn(views,location.hash.slice(1))?location.hash.slice(1):'decisions'
  const [a,b,why]=views[id]
  for(const link of document.querySelectorAll('nav a')){
   if(link.hash==='#'+id)link.setAttribute('aria-current','page')
   else link.removeAttribute('aria-current')
  }
  document.querySelector('h1').textContent=({decisions:'When the trace says “no retry”',receipt:'Same receipt, different purchase',crash:'One credit span, two balances'})[id]
  pair.replaceChildren()
  try{render(data,a,0);render(data,b,1);note.textContent=why}
  catch{pair.replaceChildren();note.textContent='Incomplete trace pair. Inspect the original span trees above.'}
 }
 window.addEventListener('hashchange',show)
 show()
}catch{note.textContent='The saved traces could not be loaded. Check your connection and refresh.'}
