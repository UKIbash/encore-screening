import assert from 'node:assert/strict'
import {reconcile38} from './ledger38.mjs'
const c={generation:'G1',attempt:1}
const s={...c,claim:true,rows:1}
const check=(commits,spans)=>reconcile38({authorized:'G1',commits,spans})
assert.deepEqual(check([c],[s]),{verdict:'protected',findings:[]})
assert.deepEqual(check([c],[]),{verdict:'gap',findings:['missing_span']})
assert.deepEqual(check([],[{...s,rows:0}]),{verdict:'harm',findings:['false_success']})
assert.equal(check([],[]).verdict,'incomplete')
assert.equal(check([c],[s,s]).verdict,'incomplete')
assert.equal(check([c,c],[s]).verdict,'incomplete')
assert.equal(check([c],[{...s,rows:0}]).verdict,'incomplete')
assert.equal(check([c],[{...s,generation:'G2'}]).verdict,'incomplete')
assert.equal(check([c],[{...s,rows:2}]).verdict,'incomplete')
assert.equal(check([c],[{...s,claim:'false'}]).verdict,'incomplete')
assert.deepEqual(check([{...c,generation:'G2'}],[]).findings,['wrong_generation','missing_span'])
assert.deepEqual(check([c,{...c,attempt:2}],[{...s,attempt:2},s]).findings,['duplicate'])
assert.deepEqual(check([{...c,attempt:2}],[{...s,attempt:2},{...s,rows:0}]).findings,['false_success'])
console.log('Ledger reconciliation, reordered spans, false claims, omitted commits and malformed records passed.')
