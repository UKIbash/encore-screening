// End-to-end kill test. Use node sandbox38.mjs --save to refresh the redacted evidence.
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,unlinkSync,rmdirSync,writeFileSync,existsSync} from 'node:fs'
import {request} from 'node:http'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('.',import.meta.url))
const pending = new Set()
async function boot(file,policy,fault,spans) {
  const key = randomUUID()
  const worker = fork(join(root,'sandbox38-worker.mjs'),[file,policy,fault],{
    cwd:root,execArgv:[],env:{SANDBOX38_KEY:key,...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{})}
  })
  pending.add(worker)
  const exited = once(worker,'exit')
  let phase, killSent = false
  const timer = setTimeout(()=>worker.kill('SIGKILL'),18000)
  worker.once('exit',()=>{clearTimeout(timer);pending.delete(worker)})
  worker.on('message',msg=>{
    if(msg.spans) spans.push(...msg.spans)
    if(msg.barrier) {
      phase = msg.barrier
      killSent = worker.kill('SIGKILL')
    }
  })
  const ready=await Promise.race([once(worker,'message'),exited])
  const {port,version}=ready[0]??{}
  assert.ok(port,'Worker did not start')
  assert.equal(version,'11.29.0')
  function cancel(operation,target) {
    return new Promise((resolve,reject)=>{
      const req=request({hostname:'127.0.0.1',port,method:'DELETE',path:'/'+operation+'/'+target,
        agent:false,headers:{authorization:'Bearer '+key}},res=>{
        let body=''
        res.on('data',b=>body+=b)
        res.on('end',()=>res.statusCode===200 ? resolve(JSON.parse(body)) : reject(Error('Unexpected HTTP '+res.statusCode)))
      })
      req.on('error',reject)
      req.setTimeout(12000,()=>req.destroy(Error('Client timeout')))
      req.end()
    })
  }
  async function stop() {
    if(worker.connected && !killSent) worker.send('stop')
    const [code,signal]=await exited
    if (fault==='none') assert.equal(code,0)
    else {
      assert.equal(phase,fault)
      assert.ok(killSent)
      assert.ok(signal==='SIGKILL' || (process.platform==='win32' && code===1))
    }
    return {barrier:phase??'none',killSent,code,signal}
  }
  return {cancel,stop}
}
function open(file) {
  return new DatabaseSync(file)
}
function readBack(file) {
  const db=open(file)
  const seat = db.prepare('SELECT generation FROM seat').get()?.generation??'none'
  const ledger=db.prepare('SELECT * FROM ledger ORDER BY rowid').all()
  db.close()
  return {seat,ledger}
}
async function run(policy,fault) {
  const dir = mkdtempSync(join(root,'.sandbox38-'))
  const file=join(dir,'trial.db')
  const spans=[]
  const db=open(file)
  db.exec(`
    PRAGMA journal_mode=DELETE;
    PRAGMA synchronous=FULL;
    CREATE TABLE seat (receipt TEXT PRIMARY KEY, generation TEXT UNIQUE NOT NULL);
    CREATE TABLE ledger (attempt TEXT PRIMARY KEY, target TEXT, removed TEXT, receipt TEXT, trace TEXT, span TEXT);
    CREATE TRIGGER record_delete AFTER DELETE ON seat BEGIN
      INSERT INTO ledger VALUES(op_attempt(),op_target(),OLD.generation,OLD.receipt,op_trace(),op_span());
    END;
    INSERT INTO seat VALUES('R1','P1');`)
  db.close()
  const initial = await boot(file,policy,fault,spans)
  let first
  try {
    first=await initial.cancel('first','P1')
  } catch(error) {
    if(fault==='none' || !['ECONNRESET','EPIPE'].includes(error.code)) throw error
    first={error:error.code}
  }
  const termination=await initial.stop()
  assert.equal(Boolean(first.error),fault!=='none')
  const durable=readBack(file)
  assert.equal(durable.seat,fault==='beforeCommit'?'P1':'none')
  assert.equal(durable.ledger.length,fault==='beforeCommit'?0:1)
  const received = spans.some(s=>s.attributes['encore.attempt']==='first')
  assert.equal(received,fault==='afterExport'||fault==='none')
  const recovery = await boot(file,policy,'none',spans)
  // After rollback the original request is still valid. Otherwise a separate
  // checkout reuses the display label before the delayed cancellation arrives.
  if(durable.seat==='none') {
    const checkout=open(file)
    checkout.exec("INSERT INTO seat VALUES('R1','P2')")
    checkout.close()
  }
  const retry = await recovery.cancel('retry','P1')
  const afterRetry=readBack(file)
  assert.equal(retry.survivor,afterRetry.seat)
  assert.equal(afterRetry.seat,durable.seat==='none'&&policy==='generation'?'P2':'none')
  assert.equal(retry.rows,afterRetry.seat==='P2'?0:1)
  // A newly authorized cancellation must still work. If the seat is empty,
  // make a new purchase rather than credit the guard for refusing everything.
  const freshTarget = afterRetry.seat==='P2'?'P2':'P3'
  if(freshTarget==='P3') {
    const checkout=open(file)
    checkout.exec("INSERT INTO seat VALUES('R1','P3')")
    checkout.close()
  }
  const fresh=await recovery.cancel('fresh',freshTarget)
  assert.equal(fresh.rows,1)
  await recovery.stop()
  const {seat,ledger}=readBack(file)
  assert.equal(seat,'none')
  assert.equal(ledger.at(-1).removed,freshTarget)
  const missing = ledger.filter(r=>!spans.some(s=>s.trace_id===r.trace&&s.span_id===r.span)).map(r=>r.attempt)
  const wrong = ledger.filter(r=>r.target!==r.removed).map(r=>r.attempt)
  assert.deepEqual(missing,fault==='afterCommit'?['first']:[])
  assert.deepEqual(wrong,policy==='receipt'&&fault!=='beforeCommit'?['retry']:[])
  assert.equal(spans.length,received?12:8)
  const path=['encore.policy','gen_ai.execute_tool','db.sql.query']
  for(const attempt of ['retry','fresh',...(received?['first']:[])]) {
    const agent=spans.find(s=>s.attributes['encore.attempt']===attempt)
    assert.equal(agent.attributes['sentry.op'],'gen_ai.invoke_agent')
    const group=spans.filter(s=>s.trace_id===agent.trace_id)
    assert.equal(group.length,4)
    const [decision,tool,sql]=path.map(op=>group.find(s=>s.attributes['sentry.op']===op))
    assert.equal(decision.parent_span_id,agent.span_id)
    assert.equal(tool.parent_span_id,agent.span_id)
    assert.equal(sql.parent_span_id,tool.span_id)
    assert.equal(sql.attributes['encore.rows'],ledger.filter(r=>r.attempt===attempt).length)
  }
  for(const suffix of ['','-journal']) if(existsSync(file+suffix)) unlinkSync(file+suffix)
  rmdirSync(dir)
  return {policy,fault,termination,first,atRestart:durable.seat,retry,fresh,missing,wrong,ledger,spans}
}

const trials=[]
try {
  for(const fault of ['beforeCommit','afterCommit','afterExport','none']) {
    const results=await Promise.all(['receipt','generation'].map(policy=>run(policy,fault)))
    trials.push(...results)
    for (const r of results) console.log(r.policy,r.fault,'untraced',r.missing.length,'wrong',r.wrong.length,'survivor',r.retry.survivor)
  }
  const evidence={runtime:process.version,sdk:'@sentry/node 11.29.0',transport:'local IPC only',trials}
  if(process.argv.includes('--save')) writeFileSync(join(root,'sandbox38.json'),JSON.stringify(evidence,null,2)+'\n')
  console.log('PASS',trials.length,'trials,',trials.filter(t=>t.termination.killSent).length,'kills,',trials.flatMap(t=>t.spans).length,'sanitized SDK spans')
}finally{
  for (const worker of pending) worker.kill('SIGKILL')
}
