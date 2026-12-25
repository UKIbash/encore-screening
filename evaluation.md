# What Encore actually gets right

[Try the browser demo](https://ukibash.github.io/encore-screening/?v=33#live) · [Inspect 6,500 predictions](predictions.csv) · [Read the investigation](https://dev.to/pulkit_19/my-ai-agent-canceled-a-booking-that-did-not-exist-when-i-said-cancel-40cl)

This is a self-run evaluation on external labels. The authors of the datasets did not evaluate Encore. These are language components, not thousands of bookings or Qwen calls. The model and label mapping were committed locally in [7192324](https://github.com/UKIbash/encore-screening/commit/7192324) before the first full scoring run. The overlap audit followed that run.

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
