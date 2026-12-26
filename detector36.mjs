/** Process only synthetic resource IDs and mutation facts from completed Sentry spans.
 * No account API, request bodies, model output or host-side history are read here.
 */
const nouns={booking:['booking','cancellation'],refund:['order','refund'],cloud:['resource generation','delete']}
const steps=new Set(['commit','lost','replace','retry','settle','receipt'])
const known=id=>typeof id==='string'&&/^[ROV][1-9][0-9]{0,5}$/.test(id)
const version=id=>typeof id==='string'&&/^G[1-9][0-9]{0,5}$/.test(id)
// These generation IDs are unique within one synthetic scenario. Every new
// purchase receives a fresh generation even when its receipt is recycled.
export function observe36(span){
 const attrs=span.attributes??{}
 const read=k=>{const v=attrs['encore.'+k];return typeof v==='object'?v?.value:v}
 const step=read('step')
 if(!steps.has(step))return null
 const observation={step,span:span.span_id}
 for(const k of ['target','prior','survivor']){
  const id=read(k)
  if(known(id)||id==='none')observation[k]=id
 }
 for(const k of ['targetGeneration','priorGeneration','survivorGeneration']){
  const id=read(k)
  if(version(id)||id==='none')observation[k]=id
 }
 const n=read('rows')
 if(n===0||n===1)observation.rows=n
 const count=read('count'), claim=read('claim')
 if(Number.isSafeInteger(count)&&count>=0&&count<=2)observation.count=count
 if(typeof claim==='boolean')observation.claim=claim
 return observation
}

// This replay has an independent ledger. Never write to a user's live system.
export function replay36(events,guarded){
 let current,original,changed=0,wrong=false,phase=0
 const versioned=events.some(e=>['targetGeneration','priorGeneration','survivorGeneration'].some(k=>e[k]!==undefined))
 let generation,authorized
 for(const e of events){
  if(e.step==='commit'&&phase===0){
   if(!known(e.target)||e.prior!==e.target||e.rows!==1||e.survivor!=='none')return null
   if(versioned&&(!version(e.targetGeneration)||e.priorGeneration!==e.targetGeneration))return null
   authorized=e.targetGeneration
   original=e.target;current=null;phase++
  }else if(e.step==='lost'&&phase===1){
   phase++
  }else if(e.step==='replace'&&phase===2){
   if(!known(e.survivor))return null
   generation=e.survivorGeneration
   if(versioned?(!version(generation)||generation===authorized):e.survivor===original)return null
   current=e.survivor;phase++
  }else if(e.step==='retry'&&phase===3){
   if(e.target!==original||e.prior!==current)return null
   if(versioned&&(e.targetGeneration!==authorized||e.priorGeneration!==generation))return null
   const match=versioned?generation===authorized:current===original
   if(!guarded||match){
    wrong=!match
    changed=1;current=null
   }
   phase++
  }else return null
 }
 return phase===4?{rows:changed,survivor:current??'none',wrong,
  ...(versioned?{survivorGeneration:current?generation:'none'}:{})}:null
}

// Each candidate ends at the observed retry. A valid replay needs exactly
// one successful initial write, lost reply, replacement and retry in that order.
function causalChain(events,index){
 const retry=events[index]
 const prefix=events.slice(0,index)
 const replacement=prefix.findLastIndex(e=>e.step==='replace')
 if(replacement<0)return null
 const initial=prefix.slice(0,replacement).findLastIndex(e=>e.step==='commit')
 if(initial<0)return null
 const lost=prefix.slice(initial+1,replacement).find(e=>e.step==='lost')
 if(!lost||prefix.slice(initial+1).some(e=>e.step==='retry'))return null
 const chain=[prefix[initial],lost,prefix[replacement],retry]
 return replay36(chain,false)?chain:null
}
export function analyze36(trace,domain,events){
 const source='Sentry SDK spanEnd'
 const base={source,domain,trace,events,witness:[],fixed:{verified:false},recommendation:''}
 if(events.some(e=>e.step==='settle'||e.step==='receipt'))return analyzeRefund(base)
 const indexes=events.flatMap((e,i)=>e.step==='retry'?[i]:[])
 if(!indexes.length)return {...base,verdict:events.length?'incomplete':'no_retry'}
 // A later successful retry must never mask an earlier destructive mutation.
 const assessments=indexes.map(i=>{
  const e=events[i]
  const result={...base,...e,verdict:'incomplete'}
  if(!known(e.target)||!known(e.prior))return result
  const hasVersions=[e.targetGeneration,e.priorGeneration,e.survivorGeneration].some(v=>v!==undefined)
  if(hasVersions){
   if(!version(e.targetGeneration)||!version(e.priorGeneration)||e.targetGeneration===e.priorGeneration)return result
   if(e.survivorGeneration!==(e.rows===1?'none':e.priorGeneration))return result
  }else if(e.target===e.prior){
   // Equal labels alone cannot establish whether this is the same purchase.
   if(events.slice(0,i).some(x=>x.step==='replace'&&x.survivor===e.prior)){
    result.issue='identity_ambiguous'
    result.recommendation='Capture immutable purchase generations before comparing reused labels.'
   }
   return result
  }
  const harm=e.rows===1&&e.survivor==='none'
  if(!harm&&!(e.rows===0&&e.survivor===e.prior))return result
  const [noun,action]=nouns[domain]??nouns.booking
  result.verdict=harm?'harm':'protected'
  result.recommendation=hasVersions?'Match the immutable purchase generation inside the write.':'Require the original '+noun+' ID inside the '+action+' write.'
  const chain=causalChain(events,i)
  if(!chain)return result
  const observed=replay36(chain,!harm)
  const fixed=replay36(chain,true)
  const verified=observed.rows===e.rows&&observed.survivor===e.survivor&&
   observed.wrong===harm&&fixed.rows===0&&fixed.survivor===e.prior&&
   (!hasVersions||fixed.survivorGeneration===e.priorGeneration)
  result.fixed={...fixed,verified}
  if(verified)result.witness=chain.map(x=>x.step)
  return result
 })
 return assessments.find(x=>x.verdict==='harm')??assessments.find(x=>x.verdict==='incomplete')??assessments[0]
}

// One synthetic refund request per trace. The ledger is empty at the start.
// Only trust the readback when it reconciles with both completed tool spans.
export function replay37(events,guarded=false){
 if(events.length!==4||events.map(e=>e.step).join('/')!=='settle/lost/settle/receipt')return null
 const [a,,b,read]=events
 if(!known(a.target)||a.target!==b.target||read.target!==a.target)return null
 if(![a.rows,b.rows].every(n=>n===0||n===1)||typeof b.claim!=='boolean')return null
 if(a.rows+b.rows!==read.count)return null
 const rows=guarded?1-a.rows:b.rows
 const count=a.rows+rows
 return {count,rows,issue:count>1?'duplicate':count===0&&b.claim?'missing':count===0?'pending':'once'}
}

function analyzeRefund(base){
 const [a,,b]=base.events
 const partial={...base,verdict:'incomplete',span:b?.span??a?.span}
 const result=replay37(base.events)
 if(!result||base.domain!=='refund')return partial
 const fixed=replay37(base.events,true)
 const issue=result.issue
 const recommendation=issue==='duplicate'?'Keep a unique operation key in the refund ledger.':
  issue==='missing'?'Read the ledger before reporting success. Apply an absent refund atomically.':
  'Use an atomic insert keyed by the refund operation.'
 return {...base,...result,span:b.span,target:b.target,
  verdict:issue==='pending'?'pending':issue==='once'?'protected':'harm',
  recommendation,witness:base.events.map(e=>e.step),
  fixed:{...fixed,verified:fixed.count===1&&fixed.issue==='once'}}
}
