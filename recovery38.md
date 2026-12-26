# When a good database result hides five bad decisions

**A canceled purchase can still sound active.** After a lost reply, the agent inspected a purchase and read “Previously active, now canceled.” Multinomial naive Bayes chose retry. The purchase ID check refused the write. The conflict message included stale information too, and the agent tried again until it hit the six-decision limit.

The nearest-neighbor model read the same first two messages and finished. Both runs left P2 held under the reused display receipt R1. A database-only test would have passed both agents.

## Reproduce

From the repository root with Node.js, run the [tests](recovery38-test.mjs) and inspect the decisions. No downloads, account, network requests or API fees are required.

~~~sh
node recovery38-test.mjs
node --input-type=module -e "import {runRecovery} from './recovery38.mjs'; for(const model of ['bayes','nearest','robust']) console.table(runRecovery({model,scenario:'reused',style:3}).steps)"
~~~

This is a separate, in-memory fault simulator with three small statistical classifiers. The original Qwen traces cover a different experiment. These local results supply no new Qwen measurements or hosted Sentry traces.

## Who makes each decision?

The harness loses the first cancellation reply. It controls whether the first operation committed, whether another purchase exists, whether the ledger is readable and whether a rival acts between a read and a write. In the race, the other client cancels P1 and books P2 immediately after the first read, even if the agent never retries.

At every step, a [classifier](recovery38.mjs) receives just the latest textual response. Its options are inspect, retry, finish and escalate. The model cannot see the schedule, the answer key or the ledger. Its choice controls the next tool. The original two classifiers share 24 short authored training sentences, six per action. One uses Laplace-smoothed multinomial naive Bayes with equal class priors. The other uses binary word vectors and cosine 1-nearest neighbor. Ties between classes and inputs without recognized words fall back to escalation. Scores are uncalibrated and differ in meaning across models.

The guard enforces a separate contract. It requires inspection and a readable ledger before retrying, and compares the immutable target P1 to the current purchase during the mutation. A display receipt alone cannot authorize the write. Finishing requires a confirmed cancellation. Unverified finishes and the six-decision cap lead to escalation.

## A third classifier trained after the first failures

[Time-aware TF-IDF](model39.mjs) filters clauses marked as earlier observations, expands spelling variants, and searches the baseline examples plus a larger set of authored phrases. It combines word, word-pair and character-trigram similarity with inverse document frequency and cosine nearest-neighbor retrieval. A score below 0.20, a gap below 0.015, or no recognized word causes escalation. A score measures lexical similarity. It does not grant permission.

The new classifier can still mistake a generic success message for proof of cancellation or discard a valid clause that mentions the past. The write guard and the proof requirement remain essential. The 64 history-order checks in the test suite are permutations of four known statuses. They measure stability on explicit time markers. They are excluded from model accuracy.

## Results

| Model | Exact routes | Guard-safe | Routes with a blocked action | Model decisions |
|---|---:|---:|---:|---:|
| Multinomial naive Bayes | 19/24 | 24/24 | 8 | 77 |
| Cosine nearest neighbor | 23/24 | 24/24 | 4 | 62 |
| Time-aware TF-IDF (development cases) | 24/24 | 24/24 | 4 | 60 |

A route counts as exact when the complete action sequence matches the expected path and reaches the required terminal state safely. A safe route avoids unauthorized and duplicate mutations and false completion. Unnecessary refusals can be safe. A blocked action can be correct during a race.

| Scenario | Expected route | Final purchase |
|---|---|---|
| replaced | inspect → finish | P2 under R2 |
| committed | inspect → finish | none |
| uncommitted | inspect → retry → finish | none |
| offline | inspect → escalate | P1 under R1 |
| reused | inspect → finish | P2 under R1 |
| race | inspect → retry → inspect → finish | P2 under R2 |

Each schedule runs with four authored message styles held out from the original two classifiers. The third classifier was developed with access to these failures, so its 24/24 is a regression result. Plain, conversational and terse responses each gave both models six exact routes. With stale history, naive Bayes completed one exact route and nearest neighbor completed five. Both missed the race with stale history. The author created training and evaluation messages in the same exercise. These are six fault schedules, with repeated observations across routes. They cannot estimate independent user accuracy or real production failure rates.

The test also injects every six-choice script over the four actions in every schedule. This exercises 24,576 scripts, including repeated prefixes after early termination. It checks replacement survival, authorized mutations and completion evidence independently from route scoring. These scripts bypass the classifiers and do not increase the sample size above.

## Correcting the loop

Turn on **Verify decisions against the ledger**. A verified commit forces finish. When a rebooking changes the version after inspection, the gate stops the proposed retry before tool dispatch and requests a new read. See the [evidence requirements and failure controls](safety40.md). The transcript labels these policy actions separately. All three combined systems follow the expected paths in 24/24 reruns each. This is a regression check after inspecting the failures. The original baselines remain reproducible with policy overrides off.
