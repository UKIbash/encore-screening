import pg from 'pg'
import {randomBytes} from 'node:crypto'
import {execFileSync as exec} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'
const bin=path.resolve('node_modules/@embedded-postgres/windows-x64/native/bin')
const dir=fs.mkdtempSync(path.resolve('scratch-'))
const pass=randomBytes(22).toString('hex')
const opts={host:'127.0.0.1',port:56339,user:'encore',database:'postgres',password:pass,connectionTimeoutMillis:6000}
const run=(tool,args)=>exec(path.join(bin,tool+'.exe'),args,{windowsHide:true,timeout:120000,stdio:'ignore'})
const hosted=process.env.GITHUB_ACTIONS==='true' && process.env.ENCORE_DATABASE==='disposable'
if(hosted)Object.assign(opts,{port:5432,database:'encore_ci',password:'isolated-ci-only'})
const a=new pg.Client(opts),b=new pg.Client(opts)
let started=false
try{
if(!hosted){
fs.writeFileSync(dir+'/pw',pass)
run('initdb',['-D',dir+'/db','-U','encore','--encoding=UTF8','--locale=C','--pwfile='+dir+'/pw','-A','scram-sha-256'])
fs.unlinkSync(dir+'/pw')
run('pg_ctl',['-D',dir+'/db','-l',dir+'/server.log','-o','-h 127.0.0.1 -p 56339','-w','start'])
started=true
}
await Promise.all([a.connect(),b.connect()])
await a.query('create table booking (seat text primary key, owner_name text, receipt text unique)')
await a.query("set statement_timeout='12s'")
const version=(await a.query('show server_version')).rows[0].server_version
const records=[]
for(let i=0;i<10;i++)for(const mode of ['committed','locked','control'])for(const owner of (mode==='control'?['Ada']:['Ada','Ben']))for(const rule of ['seat','customer','receipt']){
 await a.query("truncate booking;insert into booking values('B1','Ada','R1')")
 const sql="delete from booking where seat='B1'"+(rule==='seat'?'':" and owner_name='Ada'")+(rule==='receipt'?" and receipt='R1'":'')+' returning receipt'
 if(mode==='committed'){
  assert.equal((await a.query(sql)).rows[0].receipt,'R1')
  await b.query("insert into booking values('B1',$1,'R2')",[owner])
 }
 if(mode==='locked'){
  await b.query('begin')
  await b.query("update booking set owner_name=$1,receipt='R2' where seat='B1'",[owner])
 }
 const deletion=a.query(sql)
 let blocked=false
 if(mode==='locked'){
  for(let t=0;t<100;t++){
   if((await b.query("select pg_backend_pid()=any(pg_blocking_pids($1)) as waiting",[a.processID])).rows[0].waiting){blocked=true;break}
  }
  await b.query('commit')
  assert(blocked)
 }
 const removed=(await deletion).rows[0]?.receipt||'none'
 const remaining=(await b.query("select receipt from booking")).rows[0]?.receipt||'none'
 const harmful=removed==='R2'
 assert.equal(harmful,mode!=='control'&&(rule==='seat'||(rule==='customer'&&owner==='Ada')))
 assert.equal(remaining,mode==='control'||harmful?'none':'R2')
 if(mode==='control')assert.equal(removed,'R1')
 records.push({i,mode,owner,rule,blocked,removed,remaining})
}
console.log('Postgres, trials, verified waits, unauthorized deletions across all policies:',version,records.length,records.filter(r=>r.blocked).length,records.filter(r=>r.removed==='R2').length)
fs.writeFileSync('postgres-results.json',JSON.stringify({version,records},null,2))
}finally{
 await Promise.allSettled([a.end(),b.end()])
 if(started)run('pg_ctl',['-D',dir+'/db','-m','fast','-w','stop'])
 if(fs.existsSync(dir+'/pw'))fs.unlinkSync(dir+'/pw')
}

