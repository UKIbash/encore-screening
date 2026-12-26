/**
 * A proposal is untrusted. Request comes from the authenticated operation.
 * Evidence must be a structured read of that operation and slot at one
 * snapshot. Version comes independently from the current slot revision.
 * A permitted retry STILL needs an atomic target/version check at the write.
 */
const actions = new Set(['inspect', 'retry', 'finish', 'escalate'])
const requestKeys = ['operation', 'target', 'version']
const evidenceKeys = [...requestKeys, 'current', 'committed']
const id = x => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(x)

function snapshot(input, keys) {
  if (input === null || typeof input !== 'object') return null
  const proto = Object.getPrototypeOf(input)
  if (proto !== Object.prototype && proto !== null) return null
  const fields = Object.getOwnPropertyDescriptors(input)
  if (Reflect.ownKeys(fields).length !== keys.length) return null
  const value = Object.create(null)
  for (const key of keys) {
    if (!Object.hasOwn(fields, key) || !Object.hasOwn(fields[key], 'value')) return null
    value[key] = fields[key].value
  }
  if (!id(value.operation) || !id(value.target) ||
      !Number.isSafeInteger(value.version) || value.version < 0) return null
  return value
}

export function gate40(proposal, request, evidence = null) {
  const deny = (reason, action='escalate') => ({action, allowed:false, reason})
  const accept = reason => ({action:proposal, allowed:true, reason})
  if (!actions.has(proposal)) return deny('Unknown action')
  let req, proof
  try {
    req = snapshot(request, requestKeys)
    if (evidence !== null) proof = snapshot(evidence, evidenceKeys)
  } catch {
    return deny('Unreadable evidence')
  }
  if (!req) return deny('Invalid request')
  if (evidence !== null) {
    if (!proof || (proof.current !== null && !id(proof.current)) ||
        (proof.committed !== null && !id(proof.committed))) return deny('Malformed readback')
    if (proof.operation !== req.operation || proof.target !== req.target)
      return deny('Different operation or purchase')
    if (proof.version !== req.version) return deny('Stale readback')
    if (proof.committed !== null && (proof.committed !== req.target || proof.current === req.target))
      return deny('Commit contradicts purchase identity')
    if (proof.committed === null && proof.current !== req.target)
      return deny('Original missing without commit proof')
  }
  if (proposal === 'escalate') return accept('Review requested')
  if (proposal === 'inspect') return accept('Read only')
  if (!proof) return deny('Read the ledger first', 'inspect')
  if (proposal === 'retry') {
    if (proof.committed !== null) return deny('Already committed')
    return accept('Original active at this revision')
  }
  if (proof.committed === null) return deny('No commit for this request')
  return accept('Original cancellation committed')
}
