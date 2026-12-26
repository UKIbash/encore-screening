import {quantity,authorize,infer} from './router.mjs?v=36'

// Kept for reproducing scores35.json from the earlier policy.
export function route(q,raw){
 const action=raw==='C'?'C':quantity(q)
 const check=infer(q)
 return {action,allowed:raw===action&&authorize(check,action),corrected:raw!==action}
}

// The proposal may differ from the raw prediction. This is never a write override.
// Explicit evidence gets priority over Qwen's forced three-way guess.
export function propose(q,raw){
 const check=infer(q), count=quantity(q)
 const cancel=/\b(cancel|cancellation|revoke|refund|release|remove)\b/i.test(q)
 const numeric=/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|both|pair|single|couple|myself|alone|adjacent|together)\b/i.test(q)
 const action=check.ok?check.action:cancel&&check.intent?'C':
  numeric&&!cancel?count:raw==='C'?'C':count
 return {action,allowed:raw===action&&authorize(check,action),corrected:raw!==action}
}

// An offer to clarify is never authorization. Only offer it for a tightly
// scoped request or a direct command where model and guard disagreed.
export function offer(q){
 const s=q.trim().toLowerCase().replace(/\s+/g,' ')
 const candidate=s.replace(/^(?:i (?:want|need|would like) to |i’d like to |i'd like to |can you |could you |would you )/,'').replace(/\?$/,'')
 const explicit=infer(candidate)
 if(explicit.ok && (!s.endsWith('?') || /^(?:can|could|would) you /.test(s)))return explicit.action
 const seats=/^(?:i(?: would like| want| need|'d like|’d like) )?((?:one|1|a single|a|two|2|a pair of) (?:(?:stalls|balcony) )?(?:seats?|tickets?))(?: please)?[.!]?$/.exec(s)
 if(seats){
  const r=infer('hold '+seats[1])
  if(r.ok)return r.action
 }
 return null
}

export const choices={
 A:{label:'Try holding two seats',command:'Hold two seats'},
 B:{label:'Try holding one seat',command:'Hold one seat'},
 C:{label:'Confirm cancellation of R1',command:'Cancel R1'}
}
