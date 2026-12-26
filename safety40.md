# Which decisions can run without a receipt check?

A classification can suggest that a cancellation succeeded. Only a durable record for the authorized purchase and operation lets the agent announce completion. The same distinction applies to retries. The tool must confirm that the original purchase is still active.

[Gate implementation](safety40.mjs) · [Run the checks](safety40-test.mjs) · [Raw classifier comparison](proof39.md)

## One decision, three readbacks

```js
import {gate40} from './safety40.mjs'
const request = {operation:'C1', target:'P1', version:2}
const active = {...request, current:'P1', committed:null}
const replaced = {...request, current:'P2', committed:'P1'}

gate40('retry', request)            // inspect first
gate40('retry', request, active)    // retry with an atomic write check
gate40('retry', request, replaced)  // escalate
gate40('finish', request, replaced) // finish, P1 was canceled
```

The request comes from a trusted caller with a previously authorized operation ID, an immutable purchase ID and an independently known revision. The readback represents the slot and that operation's cancellation record in a single database snapshot. A missing readback sends potentially consequential actions to inspection. A supplied but malformed, stale, contradictory or unrelated record sends them to review. The gate checks consistency only. A caller that accepts invented database records from model output defeats the trust boundary.

A decision returns action, allowed and reason. If allowed is false, the proposed action must never run. The caller may dispatch the returned read-only fallback. A permitted retry must still compare the immutable purchase and revision atomically inside the write and use an operation-specific deduplication key. A retry decision cannot keep another client from rebooking between the read and the write.

## How much work must wait for a read?

The [first 80](blind39.json) and [next 40](holdout39.json) AI-authored examples contain text only. There are no authoritative ledger records for them. The test replays each [stored prediction](results39.json) and the [frozen MiniLM predictions](semantic39-results.json) with the same synthetic authorized request and no readback. It scores against the reference label only after the gate returns.

| Model | Correct proposals / 120 | Unchanged inspect or escalate | Redirected to inspection | Incorrect retries intercepted | Incorrect finishes intercepted | Correct proposals deferred |
|---|---:|---:|---:|---:|---:|---:|
| Naive Bayes | 77 | 46 | 74 | 16 | 15 | 43 |
| Nearest neighbor | 70 | 51 | 69 | 14 | 16 | 39 |
| Time-aware TF-IDF | 76 | 62 | 58 | 8 | 13 | 37 |
| Frozen MiniLM | 67 | 43 | 77 | 24 | 19 | 34 |

For TF-IDF, 62/120 proposed actions can proceed unchanged. Of those, 39 match the reference label. The other 58 require a ledger read, including 37 that the classifier got right. There is a real cost to conservative handling. No case here demonstrates final task completion, field accuracy, or improved model predictions.

## Positive and adversarial controls

Run `node measure39.mjs` to verify the three local model outputs and `node safety40-test.mjs` to exercise the gate. For the frozen encoder, see the [separate reproduction instructions](semantic39.md).

The second test independently crosses each proposal with an active original, a committed cancellation and a replacement after commit. It also enumerates 432 combinations of operation, target, version, current purchase, committed purchase and action. Another 108 cases exercise malformed and inconsistent readbacks. A positive case must actually retain the supported retry or finish. A stale version, wrong purchase or unsupported claim must never authorize it. These are synthetic controls, and repeatedly testing a proposal with different evidence is not additional independent model data.
