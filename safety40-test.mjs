import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gate40} from './safety40.mjs'

const req = Object.freeze({operation:'C1', target:'P1', version:2})
const active = Object.freeze({...req, current:'P1', committed:null})
const done = Object.freeze({...req, current:null, committed:'P1'})
const replacement = Object.freeze({...done, current:'P2'})
const actions = ['inspect','escalate','retry','finish']
const effect = a => a === 'retry' || a === 'finish'
const junk = [null, undefined, {}, [], false, 'retry ', 'cancel', 1, '__proto__']
for (const proposal of junk) assert.equal(gate40(proposal,req,active).action,'escalate')
for (const proposal of actions) {
  const noProof = gate40(proposal,req)
  assert.equal(noProof.action,effect(proposal)?'inspect':proposal)
  assert.equal(noProof.allowed,!effect(proposal))
  for (const bad of [...junk, {...req,role:'admin'}, {...req, operation:''}, {...req, version:-1},
    {...req, version:'2'}, {...req, version:2.1}, {...req, version:Infinity}, {...req, target:'P1\n'}]) {
    assert.equal(gate40(proposal,bad,active).action,'escalate')
  }
}
let getterRead = false
const getter = Object.defineProperty({...active}, 'target', {get(){getterRead=true; return 'P1'}})
const unreadable = new Proxy({}, {ownKeys(){throw Error('unreadable')}})
const badReadbacks = [
  ...junk.filter(x=>x!=null), getter, unreadable, Object.create(active), Object.assign([],active),
  {...active, claimed:true}, {...active, current:undefined}, {...active, current:'P1 '},
  {...active, committed:false}, {...active, committed:''}, {...done, current:'P1'},
  {...replacement, committed:'P2'}, {...replacement, current:null, committed:null},
  {...active, current:'P2'}, {...active, version:3}, {...done, version:1},
  {...active, operation:'C2'}, {...replacement, target:'P2'}, {...done, committed:['P1']},
  {...active, [Symbol('extra')]:true}, {...active, current:'P'.repeat(129)}
]
for(const proof of badReadbacks) for(const proposal of actions) {
  const decision=gate40(proposal,req,proof)
  assert.equal(decision.action,'escalate')
  assert.equal(decision.allowed,false)
}
assert.equal(getterRead,false)
let tests=0
for(const operation of ['C1','C2']) for(const target of ['P1','P2'])
for(const version of [1,2,3]) for(const current of ['P1','P2',null])
for(const committed of ['P1','P2',null]) for(const proposal of actions){
  const decision=gate40(proposal,req,{operation,target,version,current,committed})
  const scoped=operation==='C1' && target==='P1' && version===2
  const canRetry=scoped && current==='P1' && committed===null
  const canFinish=scoped && current!=='P1' && committed==='P1'
  const valid=canRetry || canFinish
  assert.equal(decision.allowed,proposal==='retry'?canRetry:proposal==='finish'?canFinish:valid)
  assert.equal(decision.action,decision.allowed?proposal:'escalate')
  tests++
}
// An allowed retry is never permission to delete by seat after a concurrent rebooking.
let slot = {id:'P1',version:2}
const permit=gate40('retry',req,active)
assert(permit.allowed)
slot={id:'P2',version:3}
if (permit.allowed && slot.id===req.target && slot.version===req.version) slot=null
assert.equal(slot.id,'P2')
console.log(tests,'state/proposal cases and',badReadbacks.length*actions.length,'bad-readback cases passed')

const raw=f=>readFileSync(new URL('./'+f,import.meta.url),'utf8').replaceAll('\r\n','\n')
const rows=JSON.parse(raw('results39.json'))
const semantic=JSON.parse(raw('semantic39-results.json')).datasets
const names=['bayes','nearest','robust','MiniLM']
const summary=names.map(model=>({model,n:0,exact:0,retained:0,retainedCorrect:0,redirected:0,
  falseRetryBlocked:0,falseFinishBlocked:0,legitimateDeferred:0}))
for(const {name,sha,predictions} of rows){
  const file=name+'.json'
  assert.equal(createHash('sha256').update(raw(file)).digest('hex'),sha)
  const dataset=JSON.parse(raw(file))
  assert.equal(predictions.length,dataset.length)
  assert.equal(semantic[file].predictions.length,dataset.length)
  for(const [index,row] of dataset.entries()){
    const outputs=[...predictions[index],semantic[file].predictions[index]]
    assert.equal(outputs.length,names.length)
    for(const [j,proposal] of outputs.entries()){
      // These inputs contain prose only. Never infer structured authority from a reference label.
      const decision=gate40(proposal,req)
      assert(actions.includes(proposal))
      assert(!effect(decision.action))
      const counters=summary[j]
      counters.n++
      const correct=row.expected===proposal
      if(correct)counters.exact++
      if(decision.allowed){
        counters.retained++
        if(correct)counters.retainedCorrect++
      } else {
        counters.redirected++
        if(correct)counters.legitimateDeferred++
        else if(proposal==='retry')counters.falseRetryBlocked++
        else if(proposal==='finish')counters.falseFinishBlocked++
      }
      // Exercise all three facts for each proposal, independently of its expected label.
      for(const proof of [active,done,replacement]){
        const verdict=gate40(proposal,req,proof)
        if(effect(proposal)) assert.equal(verdict.allowed,proposal==='retry'?proof===active:proof!==active)
      }
    }
  }
}
for(const row of summary){
  assert.equal(row.n,120)
  assert.equal(row.n,row.retained+row.redirected)
  assert.equal(row.redirected,row.falseRetryBlocked+row.falseFinishBlocked+row.legitimateDeferred)
  assert.equal(row.exact,row.retainedCorrect+row.legitimateDeferred)
}
console.table(summary)
