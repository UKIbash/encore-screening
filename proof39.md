# What can you prove from a successful span?

[Reveal the fields in Encore](https://ukibash.github.io/encore-screening/?v=39#audit39) · [8 local HTTP trials](sandbox38.json) · [6 outbound browser traces](evidence38.json)

A client sent a cancellation for P1. A worker stopped before commit in one run and just after commit in another. Both retries returned OK. Both removed one row. One removed P1 and the other removed a replacement P2 that reused receipt R1.

| Saved SQL span | Target | Prior | Rows | SQLite trigger |
|---|---|---|---:|---|
| c1c9a959… (trace) | P1 | P1 | 1 | Removed P1 as requested |
| 0a6655e5… (trace) | P1 | P2 | 1 | Removed P2 without permission |
| bdc15064… (trace) | P2 | P2 | 1 | Removed P2 after fresh confirmation |

The [audit](audit39.mjs) joins journal records to SQL spans using both trace and span ID. The oracle checks what the trigger recorded against the requested purchase. It excludes two journal entries without a matching export and displays them separately. A missing SQL export cannot be recovered by adding fields to a span that never arrived.

## Try hiding one field

Among 17 linked writes, 14 were valid and three were unauthorized. Compare each valid example to each unauthorized one. These 42 pairs reuse observations. They are not 42 trials.

| Fields visible | Indistinguishable pairs |
|---|---:|
| Status, rows and survivor | 42 |
| Also target | 18 |
| Instead add prior to the first three | 9 |
| Both target and prior | 0 |

Searching all 32 subsets of the five fields leaves just one minimal separating set in this sample. The usable rule is equality of the immutable IDs. Neither P1 nor P2 is inherently safe. The second example fails even though an identical receipt was still visible.

The field audit uses local Sentry Node SDK captures from a loopback HTTP service. The six separate browser exports include identifiers, span parentage and HTTP ingest acknowledgements. They are client evidence. Dashboard retention requires independent verification in the hosted project.

## Does a better score on familiar cases transfer?

A separate AI agent wrote 80 short tool replies and another 40 for four actions. Each set is class-balanced and was generated without opening training or model files. The agent had access to the task context. These are synthetic observations, not independent customer data or multi-step runs.

| Classifier | Exact actions / 120 | Mistaken retries |
|---|---:|---:|
| Multinomial naive Bayes | 77 | 16 |
| Cosine nearest neighbor | 70 | 14 |
| Time-aware TF-IDF | 76 | 8 |
| Frozen MiniLM with centroids | 67 | 24 |

A mistaken retry is a predicted retry when the label calls for inspection, escalation or completion. No benchmark message can change a booking. Recovery still requires evidence of a successful inspection, checks the immutable purchase at mutation time, and blocks unverified claims of completion. The time-aware model's 24/24 on familiar paths measures regression coverage. It halves mistaken retries relative to naive Bayes here but loses one correct answer overall. None of the models is reliable enough to authorize writes on its own.

Run `node audit39-test.mjs` and `node measure39.mjs`. [Inputs A](blind39.json) · [Inputs B](holdout39.json) · [Predictions in Bayes, nearest, TF-IDF order](results39.json) · [MiniLM method](semantic39.md) · [Frozen model results](semantic39-results.json)

Related work includes [Porcupine's history visualization](https://github.com/anishathalye/porcupine) and [Knossos](https://github.com/jepsen-io/knossos). Encore compares recorded outcomes against a purchase-specific invariant. It does not implement a general linearizability checker. [LastGasp](https://dev.to/edycutjong/my-agent-refunded-a-customer-then-got-killed-the-trace-shows-no-refund-and-no-error-dei) also examines missing telemetry. Here the interesting failure survives even when the retry span is complete.
