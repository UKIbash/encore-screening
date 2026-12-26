/** One local, reversible hold per tab. No charge, third-party request or permanent booking. */
import {infer,authorize} from './router.mjs?v=37'

const normalize=q=>q.trim().toLowerCase().replace(/[ \t]+/g,' ')
// No free-form suffixes, intent scores, quoted text or conditional permissions.
const hold=/^(?:please,? |kindly )?(?:temporarily )?(?:hold|reserve|book|save|set aside|put on hold) (?:me )?(?:just |exactly )?(?<item>(?:(?<single>one|1|a single|single|a) (?:balcony |stalls )?(?:seat|ticket)|(?:two|2|a pair of|a couple of) (?:balcony |stalls )?(?:seats|tickets)))(?: temporarily)?(?: for me)?(?:,? please)?[.!]?$/
const release=/^(?:please )?(?:cancel|release) (?:hold )?(h-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?: please)?[.!]?$/
export function permission(q){
 if(typeof q!=='string'||q.length>120||/[\r\n]/.test(q))return null
 const text=normalize(q),cancel=release.exec(text)
 if(cancel)return {action:'C',id:cancel[1].toUpperCase()}
 // Explicit second-person requests can authorize only this reversible local action.
 // No cancellation passes through these transformations.
 const polite=/^(?:can|could|would|will) you /
 const cleaned=(polite.test(text)?text.replace(polite,'').replace(/\?$/,''):text)
  .replace(/^i(?: would like| want| need|['’]d like) you to /,'')
  .replace(/^(please,? |kindly )?put (.+) on hold(?=[ .!,]|$)/,'$1hold $2')
 const req=hold.exec(cleaned)
 if(!req)return null
 return {action:req.groups.single?'B':'A',count:req.groups.single?1:2,item:req.groups.item.replace(/^a couple of /,"two ")}
}

export function openSession(){
 // A snapshot belongs to one desk, even before the first hold. The receipt
 // belongs to one purchase, even if another tab or a reload resets version.
 const deskId=crypto.randomUUID()
 let version=0,current=null
 const read=()=>({deskId,version,hold:current?{...current}:null})
 function apply(snapshot,q,action,raw=action){
  const consent=permission(q)
  const outcome=(reason,rows=0)=>({reason,rows,...read()})
  // Never resolve a stale instruction against a new purchase, even after ABA.
  if(snapshot?.deskId!==deskId||snapshot.version!==version||snapshot.hold?.id!==current?.id)return outcome('stale')
  if(!consent)return outcome('review')
  if(action!==consent.action||raw!==action)return outcome('disagreement')
  if(action==='C'){
   if(!current||current.id!==consent.id)return outcome('wrong_receipt')
   current=null
  }else{
   // Independent quantity check. Only forward the verified noun phrase.
   if(!authorize(infer('hold '+consent.item),action))return outcome('disagreement')
   if(current)return outcome('occupied')
   current=Object.freeze({id:'H-'+crypto.randomUUID().toUpperCase(),count:consent.count,item:consent.item})
  }
  version++
  return outcome(current?'held':'released',1)
 }
 return {read,apply}
}
