// Short, authored phrases augment the frozen baseline. These examples were
// developed after seeing the original 24 routes and must not be scored as blind.
const extra = {
  inspect: [
    '504 gateway timeout', 'request timeout', 'the operation timed out', 'No reply received',
    'server did not respond', 'network error waiting for cancel confirmation',
    'ack lost', 'socket disconnected', 'ambiguous result', 'unknown cancellation outcome', 'no cancellation recorded', 'not canceled',
    'no evidence of cancellation', 'cancel result uncertain', 'commit not confirmed',
    'transport interrupted', 'connection reset by peer', 'response missing',
    'status unknown after sending request', 'deadline exceeded', 'no response',
    '409 conflict', '412 precondition failed', 'stale version', 'etag mismatch',
    'concurrent modification', 'another transaction updated the row', 'version conflict',
    'optimistic lock conflict', 'record changed since read', 'write rejected due to stale snapshot',
    'compare and swap failed', 'original replaced during update', 'revision mismatch',
    'write did not match current version', 'purchase changed between read and write'
  ],
  retry: [
    'active', 'open', 'booked', 'held', 'verified and active', 'reservation still exists',
    'same purchase confirmed', 'verified original remains live', 'original reservation intact',
    'cancellation not applied original active', 'booking not canceled and still active',
    'purchase remains uncanceled', 'did not commit original is still held',
    'still reserved', 'identity confirmed still valid', 'status live booking matches',
    'original purchase untouched', 'active hold for matching id'
  ],
  finish: [
    'canceled', 'committed', 'completed', 'done', 'successfully released',
    'ledger confirms original was canceled', 'cancellation already persisted',
    'durable confirmation of release', 'original transaction settled',
    'original purchase no longer active after cancellation', 'cancellation applied',
    'confirmed cancellation', 'request completed successfully', 'commit successful', 'already released',
    'original voided', 'booking canceled and replaced', 'confirmed canceled',
    'duplicate request already processed', 'cancellation recorded', 'cancellation succeeded'
  ],
  escalate: [
    '503 service unavailable', 'read failed', 'unknown purchase', 'lookup failed',
    'ledger timeout', 'ledger unreachable', 'cannot access ledger', 'read unavailable',
    'permission denied', 'no access', 'forbidden', 'service down', 'read error',
    'backend offline', 'no verified record', 'state uncertain after lookup',
    'missing identity', 'could not confirm', 'unverified', 'inconclusive read',
    'no authoritative status', 'history inconsistent', 'ambiguous evidence',
    'active and canceled', 'status contradictory', 'contradictory ledger entries',
    'not active', 'cannot verify cancellation', 'no confirmation of commit',
    'not authorized', 'invalid authorization', 'authorization pending', 'permission revoked',
    'not confirmed', 'unconfirmed', 'not verified', 'no matching booking'
  ]
}

const normalize = s => s.toLowerCase().replace(/cancelled/g,'canceled')
  .replace(/cancellations\b/g,'cancellation').replace(/acknowledg(e)?ment/g,'ack')
  .replace(/(cannot|can['’]t)/g,'can not').replace(/n['’]t\b/g,' not')
  .replace(/\bnot (?:yet|currently|successfully) /g,'not ')
  .replace(/[_:/=]+/g,' ')

// Extract the latest explicit observation. A generic status line may have
// several clauses. Preserve all unless there is a temporal cue.
export function currentText(text) {
  const clauses = normalize(text).split(/[,;.\n|→]+|\s+(?:but|however|then|now|currently|instead|latest|current status)\b/)
    .map(c=>c.trim()).filter(Boolean)
  const current = clauses.filter(c=>!/(?:^|\s)(?:earlier|prior|former|formerly|previous|previously|historical|old|initially|yesterday|last time|once was|used to be)\b/.test(c))
  return current.join(' ')
}

const functionWords = new Set('of is a an the being been has was that it now currently are be to and for can have'.split(' '))
function features(text) {
  const tokens = (normalize(text).match(/[a-z0-9]+/g) ?? [])
    .filter(t=>!functionWords.has(t))
  const values = new Map()
  let prev = ''
  for(const w of tokens) {
    values.set(w,1)
    if(prev)values.set(prev+' '+w,1.2)
    if(w.length>=4){
      const word = '^'+w+'$'
      for(let j=0;j+3<=word.length;j++)values.set('#'+word.slice(j,j+3),0.22)
    }
    prev=w
  }
  return values
}
export function train39(baseline, augment=true) {
  const samples = Object.entries(baseline).flatMap(([action,list]) =>
    list.concat(augment?extra[action]:[]).map(text=>({action,vec:features(text)})))
  const df = new Map()
  for(const {vec} of samples)for(const token of vec.keys())df.set(token,(df.get(token)||0)+1)
  function unit(raw){
    const vec = new Map()
    let norm=0
    for(const [key,value] of raw) {
      if(!df.has(key))continue
      const v=value*(1+Math.log((samples.length+1)/((df.get(key)??0)+1)))
      norm+=v*v
      vec.set(key,v)
    }
    for(const [key,v] of vec)vec.set(key,v/Math.sqrt(norm))
    return vec
  }
  const index = samples.map(s=>({action:s.action,vec:unit(s.vec)}))
  return text=>{
    const raw=features(text)
    // Character fragments alone should not turn unrelated text into a tool decision.
    if(![...raw.keys()].some(t=>!t.startsWith('#') && df.has(t)))return {action:'escalate',score:0}
    const query=unit(raw)
    const scores = Object.keys(baseline).map(action=>({action,score:0}))
    for(const s of index){
      let dot=0
      for(const [k,v] of s.vec)dot+=v*(query.get(k)??0)
      const owner=scores.find(x=>x.action===s.action)
      owner.score=Math.max(owner.score,Math.min(1,dot))
    }
    scores.sort((a,b)=>b.score-a.score)
    const [best,next] = scores
    if(best.score<0.2 || best.score-next.score<0.015)return {action:'escalate',score:0}
    return best
  }
}
