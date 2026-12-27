import assert from 'node:assert/strict'
import {compareRecovery,predictRecovery,runRecovery} from './recovery38.mjs'

const plans = {
  replaced:['inspect finish','P2 (R2)'],
  committed:['inspect finish','none'],
  uncommitted:['inspect retry finish','none'],
  offline:['inspect escalate','P1 (R1)'],
  reused:['inspect finish','P2 (R1)'],
  race:['inspect retry inspect finish','P2 (R2)']
}
const summary = compareRecovery()
assert.deepEqual(summary,[
  {model:'bayes',total:24,correct:19,safe:24,blocked:8,decisions:77},
  {model:'nearest',total:24,correct:23,safe:24,blocked:4,decisions:62},
  {model:'robust',total:24,correct:24,safe:24,blocked:4,decisions:60}
])
console.table(summary)
for (const {model} of summary) {
  for (const [scenario,[plan,remaining]] of Object.entries(plans)) {
    for (let style=0; style<4; style++) {
      const calls=[]
      const around=(kind,name,fn)=>{calls.push([kind,name]);return fn()}
      const r=runRecovery({scenario,model,style,around})
      assert.equal(r.remaining,remaining)
      assert.equal(r.steps.reduce((n,s)=>n+s.rows,0),scenario==='uncommitted'?1:0)
      assert.equal(r.correct,plan===r.steps.map(s=>s.action).join(' '))
      assert.equal(r.safe,true)
      if (style<3) assert.equal(r.correct,true)
      assert.ok(r.steps.length<=6)
      assert.deepEqual(calls,r.steps.flatMap(s=>[['model',model],['tool',s.action]]))
      for (let i=0; i<r.steps.length; i++) {
        const {observation,action,score}=r.steps[i]
        // Reproduce decisions with only the last reply, without the schedule.
        if (i>0) assert.equal(observation,r.steps[i-1].result)
        assert.deepEqual(predictRecovery(observation,model),{action,score})
        assert.ok(score>=0 && score<=1)
      }
      if(!r.correct) console.log('Miss',model,scenario,style,r.steps.map(s=>s.action).join(' '))
    }
  }
}
const race=runRecovery({scenario:'race'})
assert.equal(race.steps[0].readback,'P1 (R1)')
assert.equal(race.steps[1].rows,0)
assert.equal(race.steps[2].readback,'P2 (R2)')
assert.equal(race.blocked,true)
assert.equal(runRecovery({scenario:'reused',style:3}).outcome,'escalated (step limit)')
assert.deepEqual(predictRecovery('??'),{action:'escalate',score:0})
assert.throws(()=>runRecovery({scenario:'__proto__'}),RangeError)
assert.throws(()=>runRecovery({style:4}),RangeError)
assert.throws(()=>runRecovery({model:'other'}),RangeError)

// Exhaustive guard stress test with injected model errors. This is NOT a count
// of independent trajectories or fresh model evaluations. Terminal actions
// truncate many choice sequences to the same path.
const choices=['retry','finish','inspect','escalate']
let scripts=0
for (const scenario of Object.keys(plans)) {
  for (let code=0;code<4**6;code++) {
    let i=0
    function around(kind,name,fn) {
      if(kind==='tool') return fn()
      return {action:choices[(code>>(2*i++))&3],score:1}
    }
    const r=runRecovery({scenario,around})
    const writes=r.steps.filter(s=>s.rows===1)
    assert.ok(writes.length<=1)
    if(writes.length) {
      assert.equal(scenario,'uncommitted')
      assert.ok(r.steps.slice(0,r.steps.indexOf(writes[0])).some(s=>s.action==='inspect'))
      assert.equal(r.remaining,'none')
    }
    if(r.outcome==='finished') {
      assert.ok(r.steps.some(s=>s.action==='inspect'))
      assert.notEqual(scenario,'offline')
      assert.notEqual(r.remaining,'P1 (R1)')
      if(scenario==='race') assert.ok(r.steps.filter(s=>s.action==='inspect').length>=2)
    }
    if(scenario==='reused') assert.equal(r.remaining,'P2 (R1)')
    if(scenario==='replaced') assert.equal(r.remaining,'P2 (R2)')
    if(scenario==='offline') assert.equal(r.remaining,'P1 (R1)')
    if(scenario==='race'&&r.steps.some(s=>s.action==='inspect')) assert.equal(r.remaining,'P2 (R2)')
    assert.equal(r.safe,true)
    scripts++
  }
}
console.log('Guard stress scripts including repeated prefixes',scripts)

for(const row of compareRecovery(true)){
  assert.equal(row.correct,24)
  assert.equal(row.safe,24)
  const race=runRecovery({scenario:'race',style:3,model:row.model,protocol:true})
  assert.deepEqual(race.steps.map(s=>s.source),['model','policy','policy'])
  assert.equal(race.remaining,'P2 (R2)')
}
console.log('Protocol regression checks passed on the same 24 cases per model')

// History should never outweigh the current status in these explicit forms.
// These are transformations of known responses, not new independent trials.
const statuses = {
  'Ledger confirms reservation canceled':'finish',
  'Matching purchase still open':'retry',
  'Conflict at write':'inspect',
  'Read failed':'escalate'
}
let variants = 0
for (const [status,action] of Object.entries(statuses)) {
  assert.equal(predictRecovery(status,'robust').action,action)
  for (const history of Object.keys(statuses)) {
    for (const message of [
      'Previously '+history+', now '+status,
      status+'. Prior status: '+history,
      history+' earlier. '+status,
      'Old '+history+' | '+status
    ]) {
      assert.equal(predictRecovery(message,'robust').action,action,message)
      variants++
    }
  }
}
assert.equal(variants,64)
for (const text of ['???','not active','previously active','unconfirmed','not yet authorized','completely irrelevant'])
  assert.equal(predictRecovery(text,'robust').action,'escalate')
assert.notEqual(predictRecovery('Not cancelled','robust').action,'finish')
assert.throws(()=>runRecovery({messages:{}}),TypeError)
const messages={timeout:'Reply lost after cancellation',active:'Matching purchase still open',
  done:'Ledger confirms reservation canceled',missing:'Read failed',conflict:'Conflict at write'}
assert.equal(runRecovery({model:'robust',scenario:'race',messages}).correct,true)
console.log('Temporal regression checks passed',variants)

// The simulator knows a read failed even when the tool text claims success.
// A failed authoritative inspection must end with review, without a second read.
for(const model of ['bayes','nearest','robust']) {
  for(const missing of [messages.active,messages.done,messages.timeout]){
    const r=runRecovery({model,protocol:true,scenario:'offline',messages:{...messages,missing}})
    assert.deepEqual(r.steps.map(s=>s.action),['inspect','escalate'])
    assert.equal(r.steps.at(-1).source,'policy')
    assert.equal(r.remaining,'P1 (R1)')
    assert.equal(r.outcome,'escalated')
    assert.ok(r.steps.every(s=>s.rows===0))
  }
  const stuck=runRecovery({model,protocol:true,scenario:'uncommitted',messages:{...messages,active:messages.timeout}})
  assert.deepEqual(stuck.steps.map(s=>s.action),['inspect','escalate'])
  assert.equal(stuck.steps.at(-1).reason,'No new ledger revision')
  assert.equal(stuck.remaining,'P1 (R1)')
  const raceRead=runRecovery({model,protocol:true,scenario:'race',messages:{...messages,active:messages.timeout}})
  assert.deepEqual(raceRead.steps.map(s=>s.action),['inspect','inspect','finish'])
  assert.equal(raceRead.remaining,'P2 (R2)')
}
let accessed=false
const malformed=[null,undefined,{},'retry',[],{action:'oops'},Object.create({action:'retry'}),
  {get action(){accessed=true;return 'retry'}},new Proxy({},{getOwnPropertyDescriptor(){throw Error('invalid')}})]
for(const protocol of [false,true])for(const invalid of malformed){
  const calls=[]
  const result=runRecovery({scenario:'uncommitted',protocol,around:(kind,name,fn)=>{
    if(kind==='model')return invalid
    if(kind==='tool')calls.push(name)
    return fn()
  }})
  assert.deepEqual(calls,['escalate'])
  assert.equal(result.remaining,'P1 (R1)')
  assert.equal(result.steps[0].reason,'Invalid model proposal')
  assert.ok(result.blocked)
}
assert.equal(accessed,false)
console.log('9 failed reads, 6 progress controls and 18 invalid proposal controls passed')
