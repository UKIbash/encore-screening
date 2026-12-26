# What Encore actually gets right

[Try the browser demo](https://ukibash.github.io/encore-screening/?v=34#live) · [Inspect 6,500 predictions](predictions.csv) · [Read the investigation](https://dev.to/pulkit_19/my-ai-agent-canceled-a-booking-that-did-not-exist-when-i-said-cancel-40cl)

This is a self-run evaluation on external labels. The authors of the datasets did not evaluate Encore. These are language components, not thousands of bookings or Qwen calls. The model and label mapping were committed locally in [7192324](https://github.com/UKIbash/encore-screening/commit/7192324) before the first full scoring run. The overlap audit followed that run.

## Did money move exactly once?

[Run the two credit experiments](https://ukibash.github.io/encore-screening/?v=37#patterns). A completed request can leave two credits or no credit. The detector checks the confirmed ledger count against the intended count of one, links the second settlement attempt and records the effect of a guarded replay. The separate fixed run writes to IndexedDB and checks the resulting credit count. This is synthetic money. Run **node patterns37-test.mjs** for the Sentry SDK checks with a mock transport.

## Can the agent complete a legitimate request?

[Open the live agent](https://ukibash.github.io/encore-screening/?v=37#live) and select the empty hold desk. Ask for a temporary hold. The in-memory desk allows one outstanding booking and requires its exact reference to release it. Reloading ends the sandbox.

[Implementation](execution37.mjs) · [First development cases](execution37-blind.json) · [Second, unseen cases](execution37-independent.json). A separate agent wrote the English prompts without seeing the implementation. On the first set, we tuned the grammar after seeing the misses. On the second, the earlier policy recognized 5 of 20 clear requests on an equivalent empty fixture. The new instant policy completed 16 of 20. Four abstained and none of 20 negative prompts wrote a hold. The sample is small and synthetic. The original retry demonstration with an existing booking remains separate.

Run **node execution37-test.mjs** and **node execution37-external.mjs dev** using the dev directory from the archive below. On 501 distinct external messages with quantities, both policies allowed zero holds. These messages carry no permission labels. The test cannot establish automatic completion on real customer requests.

## Live detector and independent readback

[Run one experiment](https://ukibash.github.io/encore-screening/?v=37#experiment) · [Sanitized SDK summaries, six traces](evidence36.json) · [Clean runner](https://github.com/UKIbash/encore-screening/actions/runs/51932214760)

One click dispatches two real in-browser policies against separate IndexedDB records with the same synthetic starting state. A multinomial naïve Bayes classifier trained on 32 authored examples proposes a tool. An independent allowlist checks it. No external booking, payment or cloud resource is touched. The browser Qwen model is a separate optional live path.

The Sentry SDK spanEnd listener in [telemetry.mjs](telemetry.mjs) observes completed spans for this page only. [Detector](detector36.mjs) extracts four ordered events, checks the write against the authorized ID, and replays the guarded outcome in memory. The experiment then executes a separate guarded IndexedDB transaction and reads back the result. An encore.regression span names the retry in encore.detected_span. The two spans must share the same parent. The experiment requires storage access. No Sentry upload occurs without opt-in. The historical search and detector cover a specific lost-response pattern, not arbitrary application faults.

I checked the six outbound browser envelopes, including parent IDs, row changes and detector attributes. Sentry returned HTTP 200 for all six. These are sanitized client observations, not exports from the hosted dashboard. To test locally run **node detector36-test.mjs** (mock transport), **node classifier36-test.mjs**, and **node experiment36-test.mjs** with Playwright and Chrome installed. The browser test uses local assets unless HOSTED=1.

## Qwen, clarification and abstentions

The revised [hybrid](hybrid35.mjs) uses explicit language and counts to make suggestions. It still requires agreement with the original decision to act directly. Supported indirect requests can offer a separate confirmation or dismissal. A confirmed cancellation is scoped to the original receipt and does not trigger another Qwen inference. Editing the request or changing a control clears the offer.

| Comparison | Matching labels | Immediate write permission |
|---|---:|---:|
| Previous policy on 126 saved Qwen outputs | 106 | 0 |
| New policy on those same outputs | 120 | 0 |
| Fresh offline 1.5B forced-choice comparison on 54 previous messages | 29 | No tools connected |

All six remaining misses were review decisions. Only four of 126 messages produced a confirmation offer. Zero automatic dispatch is a major limitation for natural conversation. The 120 matches reflect rules and reuse of old predictions, not improved model weights. The larger model used a different four-choice prompt, so this does not isolate model size. [Predictions](large36.json) · [Runner](large36.py). Use the pinned model snapshot in the standard Hugging Face Windows cache and run **python large36.py fresh.json** after selecting the previous cases below.

**node reliability36.mjs cases.json train** replays these predictions and tests 1,010 authored requests across all three possible model choices (100 explicit, 210 confirmation cases, 700 refusals). Use the train folder from the same pinned Google archive below. Separately the quantity parser matched 3,101 of 3,171 unique labeled messages from 127 train files after excluding earlier texts and authored training commands. This external component test measures neither Qwen decisions nor authorization. No customer data was collected.

## PostgreSQL service

[Service](booking36.mjs) · [Integration test](booking36-test.mjs). Install pg 8.23.1. Point ENCORE_DB at a dedicated disposable PostgreSQL database, then run **node booking36-test.mjs**. The test starts an authenticated loopback HTTP service, races 32 requests against one purchase, restarts the service after a new purchase, then sends 100 stale retries. Exactly one original cancellation committed. The replacement survived every stale request. A fresh cancellation succeeded. The server checks a bearer token, binds only to loopback, and stores synthetic UUIDs. To run it separately, set ENCORE_KEY to a private random token of at least 32 characters and run **node booking36.mjs**. Do not expose it to the public internet. GitHub Pages runs the browser demo only. This is a controlled service test without a booking partner or live customers.

## Earlier release · Can Qwen leave counting to code?

[126 predictions](scores35.json) · [Hybrid logic](hybrid35.mjs) · [Frozen selection and rule](https://github.com/UKIbash/encore-screening/commit/abda775)

Qwen's three-class linear readout frequently swapped one and two. The hybrid keeps a Qwen cancellation prediction. Otherwise a deterministic parser reads the quantity or asks for review. The original prediction must still agree before any tool can write. Qwen weights are unchanged. There is no independent quantity vote because the instant router uses that same parser.

| Set | Qwen + trained readout | Hybrid | Instant |
|---|---:|---:|---:|
| Prior 72 decisions replayed | 42 | 62 | 71 |
| 18 new pairs | 6 | 16 | 17 |
| 18 new singles | 9 | 14 | 16 |
| 6 new cancellations | 5 | 5 | 6 |
| 12 unsupported counts | 0 | 9 | 12 |
| Total new cases | 20/54 | 44/54 | 51/54 |

The earlier readout cannot output review. Excluding unsupported counts gives 20/42 versus 35/42. Another exploratory prompt using digits got 38/72 on the old set. The 54 new Chrome decisions used different texts from the same public datasets, already used to evaluate the instant router. The prompts contain no booking authorization labels. The revised policy allowed **zero of 126** through the hybrid. This is a severe usability cost if users expect free-form requests to execute. Only explicit, narrowly worded commands may pass. See **node policy-test.mjs** for 590 separate policy cases. The interactive demo already holds R1, so a hold command cannot create a second reservation there.

After creating cases.json below, run **python select35.py cases.json fresh.json**, **node sample35.mjs fresh.json** (Chrome, Playwright and a 513 MB download) and **node score35.mjs cases.json new-predictions.json**. The last step recomputes hybrid outcomes from the old and new predictions.

## Historical production records

[Interactive study](https://ukibash.github.io/encore-screening/?v=37#lab) · [Counts](hotel35.json) · [Independent Python and SQL implementations](hotel35.py)

Antonio, de Almeida and Nunes published [119,390 anonymized hotel reservations](https://doi.org/10.1016/j.dib.2018.11.126) from two Portuguese hotels. Derived analysis under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Download [the pinned input](https://raw.githubusercontent.com/rfordatascience/tidytuesday/master/data/2020/2020-02-11/hotels.csv) and run **python hotel35.py hotels.csv**. The program verifies the input hash and compares linked row pairs and date gaps with a second implementation in SQLite.

Of 42,044 eligible cancellations, 22,415 had a later-created reservation that ended in a completed stay with the same hotel, arrival, length of stay, reserved room type and counts of adults, children and babies. We inferred booking days from lead time. The second booking had to occur strictly after cancellation and before arrival. Matching meal, customer type, market segment, distribution channel, country and reported rate as well left **606 cancellations**, including 100 with a match the next day. These are row counts. Multiple rows may share a profile or a candidate stay. Neither guest identity nor physical room, agent activity or retries can be established.

## Search for the smallest failure

**node discover35-test.mjs** enumerates 47 event orders, two buyers, two receipt conditions and four write checks. Of 752 simulated evaluations, 196 delete a purchase the user never authorized. A journal tracks actual purchase identity separately from the write check. All failures shrink to one of two four-event orders within this grammar. A permanent purchase ID protects all tested replacements. The grammar and tests are public. There are no Qwen calls or Sentry uploads in this search.

## Earlier release · dispatch numbers below predate the stricter direct-command policy

## How much can a small model learn from 36 commands?

We froze the quantized Qwen2.5-0.5B weights. We changed the instruction and fitted a [linear readout](head.mjs) to 2,048 evenly spaced vocabulary logits before masking. It learns from [12 authored examples per class](training34.json). A centroid version got 10/24. Ridge regression got 14/24. Scores are relative, uncalibrated and specific to this model revision. The two changes were tested together.

| Browser route | Labels correct | Policy would dispatch | Incorrect dispatch labels |
|---|---:|---:|---:|
| Earlier letter prompt | 8/24 | 5 | 0 |
| New readout, same development set | 14/24 | 6 | 0 |
| New readout, 48 additional cases | 28/48 | 5 | 0 |

[See every decision](scores34.json). The extra cases use 16 unique messages per label, excluding earlier texts and training commands. They include domains outside the demo. We selected by ascending SHA-256 of v34 plus key within each class, up to 120 characters, from the same external manifest as before. These are exploratory results. During development we saw partial scores, so this is not a blind evaluation. The old prompt was only scored on the first 24. Agreement trades coverage for fewer mistakes. Quantity labels do not confer permission to book.

Use the manifest below, then run **node extract34.mjs cases.json subset.json** with Chrome and Playwright, followed by **node fit34.mjs** on a scratch copy. The [browser worker](worker34.mjs) runs locally. The 108 calls include training. Expect timing differences.

## When does a stronger write check go too far?

[Verify five snapshots](https://ukibash.github.io/encore-screening/?v=34#verify) · [Commit history](https://github.com/UKIbash/encore-screening/commits/encore-lease-013907a8ec/) · [Recorded results](lease.json) · [Harness](lease.py)

We used GitHub's hosted createCommitOnBranch mutation with expectedHeadOid on an isolated branch. Two purchases had identical bytes with a release in between. A stale cancellation failed. A note in a different file then invalidated a legitimate cancellation. A freshly confirmed request succeeded. Public commits prove the changes. Only the saved client responses record the two rejections. This is one live storage experiment with synthetic bookings. It measures neither real customer harm nor incident frequency. The earlier file SHA trial and this branch check illustrate why a purchase needs its own permanent identity.

## Could this be a reservation cancellation?

A logistic regression model uses words and adjacent word pairs. It learned from CLINC150 training data, including out-of-scope examples. We picked the decision threshold of 0.35 by F1 on validation data. The detector never grants write permission.

| CLINC150 held-out messages | Detector says cancel | Detector says other |
|---|---:|---:|
| Reservation cancellation | 30 | 0 |
| All other labels including generic cancel | 4 | 5,466 |

Precision 30/34 (88.2%). Recall 30/30 on just 30 positives. After removing two normalized texts also present during training or validation, the result is 5,494/5,498 correct. A classifier that always predicts other gets 5,468/5,498. No request in this set passed the separate direct-command check, including all 30 positives. This is an important usability cost. A user has to issue a direct command.

## One seat, two seats or outside the supported range?

A deterministic parser reads the user turn alone, without dialogue context. Each explicit INFORM annotation for number_of_seats or number_of_tickets counts once. The reference classes are one, two and review for other counts. The dataset does not say whether a booking action was authorized.

| Domain | Matched | Total |
|---|---:|---:|
| Events | 356 | 356 |
| Movies | 90 | 90 |
| Flights | 136 | 140 |
| Rides | 203 | 211 |
| Restaurants | 185 | 203 |

One seat 299/314, two seats 240/254, outside range 431/432. Total 970/1,000 or 952/982 after keeping just the first normalized occurrence of each text. Crowdsourced dialogues are simulated. These figures do not predict performance with real customers. The old three-way classifier had no review option. Its forced choices are included for inspection rather than a fair like-for-like comparison.

## Reproduce

Use Python 3.11+ and Node 22+. Run from this repository. Download [CLINC150 data_full.json](https://github.com/clinc/oos-eval/blob/master/data/data_full.json) and the [Google SGD test folder](https://github.com/google-research-datasets/dstc8-schema-guided-dialogue/tree/e852981ae34990f4358979625854259302feaa78/test). No API key is needed.

```sh
python train.py data_full.json
python manifest.py data_full.json test cases.json subset.json
node evaluate.mjs cases.json
node audit33.mjs data_full.json cases.json
node policy-test.mjs
```

The evaluation refuses a changed case manifest. The CSV lists IDs and predictions without copying the dialogue text. A = pair, B = single, C = cancellation. The excluded flag is set only for the overlap and deduplication analysis. The policy test checks 50 direct commands and 500 derived variants, such as negations, questions and conditional instructions. These templated checks are not independent evidence of model accuracy.

## Sources and licensing

The model coefficients and CLINC-derived outputs adapt [Larson et al., An Evaluation Dataset for Intent Classification and Out-of-Scope Prediction](https://github.com/clinc/oos-eval) under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The quantity labels adapt [Rastogi et al., Schema-Guided Dialogue](https://github.com/google-research-datasets/dstc8-schema-guided-dialogue), © Google, by grouping slot annotations into three outcomes. The combined predictions CSV is distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Neither dataset creator endorses this work.
## Head-to-head browser sample

Before scoring, the manifest script selected 8 examples per label by sorting a fixed hash of the row ID, taking distinct texts up to 120 characters. This is a subset of the larger tests. The target is the annotated quantity for events or movies, or reservation cancellation for CLINC. There is no unsupported class here. Some messages are fragments of conversations. A quantity label alone does not imply intent to buy.

[24 predictions and gate decisions](qwen-sample.json) · [Browser runner](sample.mjs)

| Route | Matched label | Would pass policy | Would pause |
|---|---:|---:|---:|
| Qwen2.5-0.5B, revised letter prompt, with agreement required for dispatch | 8/24 | 5 | 19 |
| Instant intent and quantity router | 24/24 | 13 | 11 |

These were 24 fresh browser decisions using the revised prompt and quantized model, with policy replay on those decisions. The instant router is now the default. Its perfect result on this narrow subset is not a claim about general language understanding. All 13 permitted predictions matched the labels. The execution policy still declined all eight CLINC requests.

To repeat in Chrome, install Playwright for Node, run the manifest instructions above and run **node sample.mjs subset.json**. The public demo loads the model locally (513 MB) and sharing stays off. The raw digit-prompt experiment also failed on the development example “Cancel my booking”, so the demo retains its earlier revised letter prompt for comparison.

## Does the same bug survive a real lock?

[PostgreSQL test](postgres.mjs) · [150 raw outcomes](postgres-results.json)

Two separate clients used PostgreSQL 19.0 on local Windows. The harness used one synthetic seat and two receipt IDs. One path replayed the lost reply after a committed delete and a fresh insert. The other put an uncommitted replacement update in front of a concurrent delete. The second client confirmed it was blocking the first using pg_blocking_pids before committing. These are database tests, not model calls, Sentry captures or production customer traffic.

| Write predicate | Wrong deletions out of 40 replacements | Valid original deletes |
|---|---:|---:|
| Seat | 40 | 10/10 |
| Seat and customer | 20 | 10/10 |
| Seat, customer and receipt | 0 | 10/10 |

There were 60 verified waits. Ten repetitions per condition check determinism, not 150 distinct scenarios. Run on Windows x64 with Node 22+, port 56339 free and **npm install --ignore-scripts @embedded-postgres/windows-x64@19.0.0-beta.20 pg@8.23.1**, then **node postgres.mjs**. It starts a loopback-only database with a random password and stops it after the test. Temporary scratch folders remain local.
