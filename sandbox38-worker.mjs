// Disposable HTTP worker. The parent owns the kill switch and the export sink.
import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import * as Sentry from '@sentry/node'
import {infer,authorize} from './router.mjs'
if (!process.send) throw Error('Start with node sandbox38.mjs')
const [file,policy,fault] = process.argv.slice(2)
const token = process.env.SANDBOX38_KEY
if(!token || !['receipt','generation'].includes(policy)) throw Error('Bad setup')
const db = new DatabaseSync(file)
db.exec('PRAGMA synchronous=FULL')
let attempt, target, trace, span
for(const [key,read] of Object.entries({attempt:()=>attempt, target:()=>target, trace:()=>trace, span:()=>span}))
  db.function('op_'+key,read)

const notify = message => new Promise((resolve,reject) =>
  process.send(message,err=>err?reject(err):resolve()))
async function barrier(phase) {
  if(fault!==phase) return
  await notify({barrier:phase})
  // The parent must kill this process. No return, response, or SDK shutdown.
  await new Promise(()=>{})
}
function sanitize(s) {
  const {name,trace_id,span_id,parent_span_id,start_timestamp,end_timestamp,status}=s
  const keep = ['sentry.op','encore.attempt','encore.policy','encore.target','encore.prior',
    'encore.rows','encore.action','encore.intent','encore.survivor']
  const attributes = {}
  for(const key of keep) if(s.attributes[key]) attributes[key]=s.attributes[key].value
  return {name,trace_id,span_id,parent_span_id,start_timestamp,end_timestamp,status,attributes}
}
Sentry.init({
  // A dummy DSN enables SDK sampling. This transport only sends redacted spans
  // to the parent over IPC. It has no HTTP implementation.
  dsn:'https://public@localhost/1',tracesSampleRate:1,defaultIntegrations:false,
  transport:()=>({
    async send([,items]) {
      for(const [header,payload] of items) {
        if(header.type==='span') await notify({spans:payload.items.map(sanitize)})
      }
      return {statusCode:200}
    },
    flush:async()=>true
  })
})
const current = () => db.prepare('SELECT generation FROM seat').get()?.generation??'none'
async function mutation(sql) {
  trace = sql.spanContext().traceId
  span = sql.spanContext().spanId
  db.exec('BEGIN IMMEDIATE')
  const prior = current()
  const rows = (policy==='generation'
    ? db.prepare('DELETE FROM seat WHERE receipt=? AND generation=?').run('R1',target)
    : db.prepare('DELETE FROM seat WHERE receipt=?').run('R1')).changes
  const survivor = current()
  sql.setAttributes({'encore.target':target,'encore.prior':prior,'encore.rows':rows,'encore.survivor':survivor})
  await barrier('beforeCommit')
  db.exec('COMMIT')
  await barrier('afterCommit')
  return {rows,prior,survivor}
}
async function handle(req,res) {
  if(req.method!=='DELETE'||req.headers.authorization!=='Bearer '+token||req.headers.origin)
    return res.writeHead(403).end()
  const path = /^\/(first|retry|fresh)\/(P1|P2|P3)$/.exec(req.url)
  if(!path) return res.writeHead(400).end()
  ;[,attempt,target] = path
  const result = await Sentry.startSpan({name:'Recover R1',op:'gen_ai.invoke_agent',
    attributes:{'encore.attempt':attempt,'encore.policy':policy}},async () => {
      const choice = Sentry.startSpan({name:'Local intent and permission',op:'encore.policy'},s=>{
        const prediction = infer('Cancel my booking')
        s.setAttributes({'encore.action':prediction.action,'encore.intent':prediction.intent})
        return authorize(prediction,'C')
      })
      if(!choice) throw Error('Unexpected rejection')
      return Sentry.startSpan({name:'Cancel purchase',op:'gen_ai.execute_tool'},()=>
        Sentry.startSpan({name:'DELETE seat',op:'db.sql.query'},mutation))
    })
  if(!await Sentry.flush(4000)) throw Error('SDK flush timed out')
  await barrier('afterExport')
  res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(result))
}
// One caller at a time keeps the trigger context bound to one SQL statement.
let busy = false
const server = http.createServer((req,res)=>{
  if(busy) return res.writeHead(409).end()
  busy = true
  Sentry.startNewTrace(()=>handle(req,res)).catch(error=>{console.error(error);process.exit(2)}).finally(()=>{busy=false})
})
process.on('disconnect',()=>process.exit(3))
process.on('message',async msg=>{
  if(msg==='stop') {
    server.close()
    db.close()
    await Sentry.close(1000)
    process.exit(0)
  }
})
server.listen(0,'127.0.0.1',()=>process.send({port:server.address().port,version:Sentry.SDK_VERSION}))
