import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
const server=createServer(async(req,res)=>{
 const file=req.url.slice(1).split('?')[0]
 if(!file){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'"});return res.end('<title>Ledger</title>')}
 if(!/^(ledger38(-worker|-db)?|telemetry|detector36)\.mjs$/.test(file)){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':'text/javascript'})
 res.end(await readFile(new URL(file,import.meta.url)))
})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage()
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:'))errors.push(r.url())})
 await p.goto('http://127.0.0.1:'+server.address().port+'/')
 const scenarios={reuse:['wrong_generation'],duplicate:['duplicate'],missing:['missing_span','duplicate'],false:['false_success'],clean:[]}
 const captures=await p.evaluate(async modes=>{
  const {runLedger38}=await import('./ledger38.mjs')
  return Promise.all(modes.flatMap(mode=>[false,true].map(g=>runLedger38(mode,g))))
 },Object.keys(scenarios))
 assert.equal(new Set(captures.map(x=>x.trace)).size,10)
 for(const r of captures){
  const expected=r.guarded? (r.mode==='missing'?['missing_span']:[]) :scenarios[r.mode]
  assert.deepEqual(r.findings,expected)
  assert.equal(r.verdict,expected.includes('duplicate')||expected.includes('wrong_generation')||expected.includes('false_success')?'harm':expected.length?'gap':'protected')
  assert.equal(r.survivor,r.mode==='reuse'?r.guarded?'G2':'none':'G1')
  if(r.mode!=='reuse')assert.equal(r.credits,r.commits.length)
  assert.equal(r.commits.length,r.guarded||r.mode==='clean'?1:r.mode==='false'?0:2)
  if(r.mode==='missing'){
   assert.match(r.interrupted.span,/^[a-f0-9]{16}$/)
   assert.equal(r.spans.length,1)
   assert.equal(r.spans[0].attempt,2)
   assert.equal(r.commits[0].attempt,1)
  }
  const root=r.capture.find(x=>x.is_segment)
  assert.ok(root)
  assert.equal(root.trace_id,r.trace)
  for(const span of r.capture){
   assert.equal(span.trace_id,r.trace)
   if(span!==root)assert.equal(span.parent_span_id,root.span_id)
   assert.ok(span.end_timestamp>=span.start_timestamp)
  }
  assert.equal(root.attributes['encore.detector_scope'],'journal')
  assert.equal(root.attributes['encore.detector'],r.verdict)
  assert.equal(r.capture.find(x=>x.attributes['sentry.op']==='encore.reconcile').attributes['encore.verdict'],r.verdict)
  console.log(r.mode,r.guarded,r.verdict,r.findings.join(','),r.capture.length,'SDK spans')
 }
 const control=await p.evaluate(async()=>{
  const {workerTrial38}=await import('./ledger38.mjs')
  const {connect38,mutate38,snapshot38}=await import('./ledger38-db.mjs')
  const id=crypto.randomUUID(),db=await connect38(id)
  try{
   await mutate38(db,{kind:'issue'})
   const t=await workerTrial38(id,false)
   return {...t,snapshot:await snapshot38(db)}
  }finally{db.close();indexedDB.deleteDatabase('encore-audit-'+id)}
 })
 assert.equal(control.snapshot.credits,1)
 assert.equal(control.snapshot.commits.length,1)
 const ended=control.records.find(r=>r.span_id===control.signal.span)
 assert.equal(ended.attributes['encore.attempt'],control.snapshot.commits[0].attempt)
 assert.equal(ended.attributes['encore.rows'],1)
 assert.equal(ended.trace_id,control.signal.trace)
 assert.equal(ended.parent_span_id,control.records.find(r=>r.is_segment).span_id)
 console.log('Uninterrupted worker control returned one completed credit span and a matching journal row.')
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 server.close()
}
