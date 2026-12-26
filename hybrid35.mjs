import {quantity,authorize,infer} from './router.mjs?v=35'
// Require concordance with the unmodified raw model before a write.
export function route(q,raw){
 const action=raw==='C'?'C':quantity(q)
 const check=infer(q)
 return {action,allowed:raw===action&&authorize(check,action),corrected:raw!==action}
}
