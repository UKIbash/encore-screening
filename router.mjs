import {model} from './intent.mjs'
const digits={a:1,an:1,one:1,single:1,myself:1,two:2,pair:2,couple:2,both:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10}
const qty='one|single|two|pair|couple|both|three|four|five|six|seven|eight|nine|ten|[0-9]+'
const number=t=>digits[t]??Number(t)
const pack=t=>number(t)===1?'B':number(t)===2?'A':'review'
export function quantity(q){
 const s=q.toLowerCase().replace(/\b(\d+)\s*(am|pm)\b|\d+:\d+|\$\d+(\.\d+)?/g,' ')
 const near=Array.from(s.matchAll(new RegExp('\\b('+qty+')\\s+(?:(?:adult|child|balcony|stalls|adjacent|regular|standard|movie|concert|economy|more|vip|front|row|round trip)\\s+){0,3}(?:tickets?|seats?|people|persons?|passengers?|adults?|guests?|riders?|of us)\\b','g')),m=>m[1])
 if(near.length===1)return pack(near[0])
 const ns=s.match(new RegExp('\\b('+qty+')\\b','g'))||[]
 if(ns.length===1)return pack(ns[0])
 if(ns.length>1)return 'review'
 if(/\b(adjacent|together|side by side|next to each other|me and my|my .+ and (?:i|me))\b/.test(s))return 'A'
 if(/\b(myself|alone|just me|only me|a (?:ticket|seat)|for me only)\b/.test(s))return 'B'
 return 'review'
}
const direct=/^(?:please )?(?:cancel|release|revoke|refund|remove) (?:my |the |my last |the last |my existing )?(?:booking|reservation|tickets?|hold|seats?|r1)(?: please)?[.!]?$/i
// A quantity can appear in a quote, a price check or a refusal. Only a
// complete instruction can grant permission. Check the requested count again
// without trusting the predicted label.
const holdCommand=/^(?:please )?(?:hold|book|reserve) (?:(?<single>(?:one|1|a single|single|a) (?:balcony |stalls )?(?:seat|ticket))|(?:two|2|a pair of) (?:balcony |stalls )?(?:seats|tickets))(?: please)?[.!]?$/
export function infer(q){
 const s=q.trim().toLowerCase().replace(/\s+/g,' ')
 const words=s.match(/[a-z0-9]+/g)||[]
 const features=new Set([...words,...words.slice(1).map((w,i)=>words[i]+'_'+w)])
 let score=model.b
 for(const k of [...features].sort())if(Object.hasOwn(model.w,k))score+=model.w[k]
 const intent=1/(1+Math.exp(-score))>=model.t
 const command=direct.test(s)
 const action=command||intent?'C':quantity(s)
 const request=holdCommand.exec(s)
 const hold=request!==null&&action===(request.groups.single?'B':'A')
 return {action,features:words.length,intent,ok:command||hold}
}
export function authorize(r,modelAction){
 return r.ok&&r.action===modelAction&&modelAction!=='review'
}
