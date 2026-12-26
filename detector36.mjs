/** Process only synthetic resource IDs and mutation facts from completed Sentry spans.
 * No account API, request bodies, model output or host-side history are read here.
 */
const nouns={booking:['booking','cancellation'],refund:['order','refund'],cloud:['resource generation','delete']}
const steps=new Set(['commit','lost','replace','retry'])
const known=id=>typeof id==='string'&&/^[ROV][1-9][0-9]{0,5}$/.test(id)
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
 const n=read('rows')
 if(n===0||n===1)observation.rows=n
 return observation
}

// This replay has an independent ledger. Never write to a user's live system.
export function replay36(events,guarded){
 let current,original,changed=0,wrong=false,phase=0
 for(const e of events){
  if(e.step==='commit'&&phase===0){
   if(!known(e.target)||e.prior!==e.target||e.rows!==1||e.survivor!=='none')return null
   original=e.target;current=null;phase++
  }else if(e.step==='lost'&&phase===1){
   phase++
  }else if(e.step==='replace'&&phase===2){
   if(!known(e.survivor)||e.survivor===original)return null
   current=e.survivor;phase++
  }else if(e.step==='retry'&&phase===3){
   if(e.target!==original||e.prior!==current)return null
   if(!guarded||current===original){
    wrong=current!==original
    changed=1;current=null
   }
   phase++
  }else return null
 }
 return phase===4?{rows:changed,survivor:current??'none',wrong}:null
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
 const indexes=events.flatMap((e,i)=>e.step==='retry'?[i]:[])
 if(!indexes.length)return {...base,verdict:events.length?'incomplete':'no_retry'}
 // A later successful retry must never mask an earlier destructive mutation.
 const assessments=indexes.map(i=>{
  const e=events[i]
  const result={...base,...e,verdict:'incomplete'}
  if(!known(e.target)||!known(e.prior)||e.target===e.prior)return result
  const harm=e.rows===1&&e.survivor==='none'
  if(!harm&&!(e.rows===0&&e.survivor===e.prior))return result
  const [noun,action]=nouns[domain]??nouns.booking
  result.verdict=harm?'harm':'protected'
  result.recommendation='Require the original '+noun+' ID inside the '+action+' write.'
  const chain=causalChain(events,i)
  if(!chain)return result
  const observed=replay36(chain,!harm)
  const fixed=replay36(chain,true)
  const verified=observed.rows===e.rows&&observed.survivor===e.survivor&&
   observed.wrong===harm&&fixed.rows===0&&fixed.survivor===e.prior
  result.fixed={...fixed,verified}
  if(verified)result.witness=chain.map(x=>x.step)
  return result
 })
 return assessments.find(x=>x.verdict==='harm')??assessments.find(x=>x.verdict==='incomplete')??assessments[0]
}
