/**
 * Cross-check the frozen evidence38 format, not Sentry's remote database.
 * The HTTP codes have no per-trace receipt ID and the JSON is unsigned.
 * This detects internal contradictions, not a coordinated rewrite of all records.
 */
import {runRecovery} from './recovery38.mjs'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const attr=(s,k)=>s.attributes[k]?.value
const field=(s,k)=>attr(s,'encore.'+k)
const operation=s=>attr(s,'sentry.op')
const traceId=/^(?!0{32}$)[a-f0-9]{32}$/
const spanId=/^(?!0{16}$)[a-f0-9]{16}$/

function tree(spans) {
  const roots=spans.filter(s=>s.parent_span_id===undefined)
  assert.equal(roots.length,1,'Expected one root per trace')
  const [root]=roots
  assert.equal(operation(root),'gen_ai.invoke_agent')
  const conversation=attr(root,'gen_ai.conversation.id')
  assert.ok(conversation)
  for(const span of spans){
    assert.match(span.span_id,spanId)
    assert.equal(span.status,'ok')
    assert.equal(span.is_segment,span===root)
    assert.equal(attr(span,'sentry.segment.id'),root.span_id)
    if(span!==root)assert.equal(span.parent_span_id,root.span_id,'All six exports use direct children')
    // The two SDK regression children inherit the segment but omit conversation ID.
    if(operation(span)!=='encore.regression'||attr(span,'gen_ai.conversation.id')!==undefined)
      assert.equal(attr(span,'gen_ai.conversation.id'),conversation)
    const a=span.start_timestamp,b=span.end_timestamp
    assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&root.start_timestamp<=a&&a<=b&&b<=root.end_timestamp,'Invalid span interval')
  }
  const children=spans.filter(s=>s!==root).sort((a,b)=>a.start_timestamp-b.start_timestamp||a.end_timestamp-b.end_timestamp)
  return {root,children}
}

function recovery(run,children,root){
  assert.equal(root.name,'Encore / recovery '+run.model)
  assert.equal(run.scenario,'reused')
  assert.equal(run.style,3)
  const replay=runRecovery({scenario:run.scenario,model:run.model,style:run.style})
  // The recorded runs preceded the addition of explicit decision sources.
  for(const step of replay.steps)delete step.source
  assert.deepEqual(run,replay,'Classifier and tool replay differs from saved steps')
  assert.equal(children.length,run.steps.length*2)
  for(const [i,step] of run.steps.entries()){
    const model=children[2*i],tool=children[2*i+1]
    assert.equal(operation(model),'encore.classify')
    assert.equal(model.name,run.model)
    assert.equal(field(model,'model'),step.action)
    assert.equal(operation(tool),'gen_ai.execute_tool')
    assert.equal(tool.name,step.action)
    assert.equal(field(tool,'tool'),step.result)
  }
  return {model:run.model,retries:run.steps.filter(s=>s.action==='retry').length,outcome:run.outcome}
}

function journal(c,children,root){
  const reuse=c.mode==='reuse'
  assert.equal(field(root,'domain'),reuse?'booking':'refund')
  assert.equal(field(root,'authorized'),'G1')
  const tools=children.filter(s=>operation(s)==='gen_ai.execute_tool')
  assert.deepEqual(children.map(operation),reuse
    ? ['gen_ai.execute_tool','encore.event','encore.event','gen_ai.execute_tool','db.read','encore.reconcile','encore.regression']
    : ['encore.fault','encore.event','gen_ai.execute_tool','db.read','encore.reconcile'])
  assert.equal(field(children[1],'step'),'lost')
  const first={attempt:1,generation:'G1',receipt:'R1'}
  const expected=c.guard?[first]:[first,{attempt:2,generation:reuse?'G2':'G1',receipt:'R1'}]
  const commits=[...c.commits].sort((a,b)=>a.attempt-b.attempt)
  assert.deepEqual(commits,expected,'Unexpected durable journal history')
  assert.deepEqual(tools.map(t=>field(t,'attempt')),reuse?[1,2]:[2])
  for(const t of tools){
    const attempt=field(t,'attempt')
    const write=commits.find(x=>x.attempt===attempt)
    assert.equal(field(t,'rows'),write?1:0,'Mutation row count disagrees with journal')
    assert.equal(field(t,'generation'),write?.generation??(reuse?'G2':'G1'))
    assert.equal(field(t,'claim'),true)
    if(reuse){
      assert.equal(field(t,'target'),'R1')
      assert.equal(field(t,'prior'),'R1')
      assert.equal(field(t,'targetGeneration'),'G1')
      assert.equal(field(t,'priorGeneration'),attempt===1?'G1':'G2')
      assert.equal(field(t,'survivorGeneration'),write?'none':'G2')
    }
  }
  const findings=[]
  if(commits.some(x=>x.generation!==field(root,'authorized')))findings.push('wrong_generation')
  if(commits.some(x=>!tools.some(t=>field(t,'attempt')===x.attempt)))findings.push('missing_span')
  if(new Set(commits.map(x=>x.generation)).size<commits.length)findings.push('duplicate')
  assert.deepEqual(c.findings,findings)
  const verdict=findings.some(x=>x!=='missing_span')?'harm':findings.length?'gap':'protected'
  const summary=children.find(s=>operation(s)==='encore.reconcile')
  const check={commits:commits.length,completed:tools.length,authorized:'G1',verdict,
    credits:reuse?0:commits.length,survivor:reuse?(c.guard?'G2':'none'):'G1',findings:findings.join(',')||'none'}
  for(const [key,value] of Object.entries(check))assert.equal(field(summary,key),value,'Reconciliation mismatch for '+key)
  if(reuse){
    const regression=children.at(-1)
    assert.equal(c.interrupted,null)
    assert.equal(field(children[2],'survivorGeneration'),'G2')
    assert.equal(field(regression,'detected_span'),tools.at(-1).span_id)
    assert.equal(field(regression,'detector'),verdict)
    assert.equal(field(root,'detector'),verdict)
  }else{
    assert.match(c.interrupted.trace,traceId)
    assert.match(c.interrupted.span,spanId)
    assert.equal(field(children[0],'interrupted'),c.interrupted.span)
  }
  return {scenario:c.mode,guard:c.guard,commits:commits.length,completed:tools.length,verdict}
}

export function verify40({cases,codes,trees}){
  assert.equal(cases.length,6)
  assert.deepEqual(codes,Array(6).fill(200),'Saved ingest status differs')
  assert.equal(trees.length,46)
  assert.equal(new Set(trees.map(s=>s.span_id)).size,trees.length,'Repeated span ID')
  assert.equal(new Set(cases.map(c=>c.trace)).size,cases.length,'Repeated case trace')
  assert.deepEqual(new Set(trees.map(s=>s.trace_id)),new Set(cases.map(c=>c.trace)))
  const seen=new Set()
  const reports=cases.map(c=>{
    assert.match(c.trace,traceId)
    assert.equal(c.delivery,'Accepted')
    if(!c.run)assert.equal(typeof c.guard,'boolean')
    const key=c.run?.model??c.mode+'-'+c.guard
    assert.ok(!seen.has(key),'Repeated scenario')
    seen.add(key)
    if(c.interrupted)assert.ok(!trees.some(s=>s.trace_id===c.interrupted.trace||s.span_id===c.interrupted.span),'Interrupted worker unexpectedly exported')
    const {root,children}=tree(trees.filter(s=>s.trace_id===c.trace))
    const facts=c.run?recovery(c.run,children,root):journal(c,children,root)
    return {trace:c.trace,spans:children.length+1,rootDetector:field(root,'detector'),...facts}
  })
  assert.deepEqual([...seen].sort(),['bayes','missing-false','missing-true','nearest','reuse-false','reuse-true'])
  return reports
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const reports=verify40(JSON.parse(readFileSync(new URL('./evidence38.json',import.meta.url))))
  console.table(reports)
  console.log('Offline only. The root detector tracks mutation events. Use the journal verdict for interrupted credits and classifier spans for attempted retries. For the separate dashboard comparison, run node hosted45-test.mjs.')
}
