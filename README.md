# Encore | One request, two cancellations

[![Encore shows two canceled tickets for the same seats](cover.png)](https://dev.to/pulkit_19/my-ai-agent-canceled-a-booking-that-did-not-exist-when-i-said-cancel-40cl)

[Read the Sentry investigation on DEV](https://dev.to/pulkit_19/my-ai-agent-canceled-a-booking-that-did-not-exist-when-i-said-cancel-40cl) · [Try the agent](https://ukibash.github.io/encore-screening/?v=40#live) · [Watch the 21-second overview](https://ukibash.github.io/encore-screening/recap.mp4)

Ada cancels her booking. The database commits, the reply gets lost and Ada buys the same seats again. A retry matches the customer and seats perfectly. It deletes the wrong booking.

[Explore historical hotel records and shrink a simulated failure](https://ukibash.github.io/encore-screening/?v=40#lab). The same receipt number may belong to a different purchase. See how the buyer and receipt checks behave in both minimal event orders.

## Can real purchases look identical?

[Read the investigation and compare six policies](https://ukibash.github.io/encore-screening/case44.html). In 99,441 anonymized Olist orders, one canceled and one later delivered order matched through buyer, products, quantities, sellers, prices and freight. The historical orders are real. The cancellation retries are local counterfactuals. [Method, controls and limits](orders44.md).

## Did Qwen choose to retry?

[Compare three Qwen runs](https://ukibash.github.io/encore-screening/qwen43.html). In this separate two-turn experiment, Qwen chose cancel twice even after a success reply. An SQLite trigger recorded both deletions under the customer check. Adding the receipt check protected R2. Run `python verify42.py` to check the local SDK captures against fresh SQLite replays. [Method and limitations](autonomous42.md).

## Can an agent propose five retries while its trace says no retry?

Yes. The old browser detector counted recognized **mutation steps**. The recovery simulator recorded model proposals instead. In saved trace `53cd8d6b`, the root says `no_retry` while five retry actions reached a guard that refused every write. Likewise, the old refund roots could say `incomplete` while a separate journal comparison revealed harm. The original [outbound spans](evidence38.json) are unchanged.

[Compare the agents](https://ukibash.github.io/encore-screening/?v=40#ledger) using **Rebook between read and write** with **Variant 4**. Enable **Verify decisions against the ledger** and run again. A proposal to retry can now lead to inspection before dispatch. Expand the trace to compare `encore.retry_proposals` and `encore.retry_calls`. The root identifies which detector applies. Journal runs take their verdict from the durable records.

Run `node verify40.mjs` and `node verify40-test.mjs` to check all six saved outbound trees and 180 tampered copies. These checks validate internal consistency. They cannot prove retention on Sentry or authenticate an unsigned export. [Guard evidence and trade-offs](safety40.md).

## Which fields prove it?

[Try hiding a field](https://ukibash.github.io/encore-screening/?v=40#audit39). Of 19 writes recorded by a SQLite trigger, two had no exported SQL span. Among the other 17 writes, each of 14 valid writes looked just like three wrong deletions by status, row count and survivor. Try separating all 42 pairs by revealing the authorized and current purchase IDs. [How it works and what four classifiers missed on 120 unseen messages](proof39.md)

## Break the trace

[Kill a worker after commit](https://ukibash.github.io/encore-screening/?v=40#ledger). A barrier stops a worker after IndexedDB commits but before its tool span ends. Both cards show one completed credit tool span. Compare the ledger rows and expand the SDK evidence. No customer funds move.

- [Six synthetic uploads](evidence38.json) contain outbound SDK trees, parent IDs, timestamps, allowlisted fields, ledger entries and response codes. Sentry ingest returned HTTP 200 for all six. The interrupted span is intentionally absent. On December 27, 2026 we checked the six hosted waterfalls separately. All 46 IDs matched. Run `node hosted45-test.mjs` to compare the [transcribed observations](hosted45.json) with the SDK export. This is a dated check only.
- [HTTP lab](sandbox38.md) covers three kill points plus a control. A SQLite trigger independently records each mutation. [Eight local trial records](sandbox38.json).
- [Which model retries?](recovery38.md) compares two local classifiers. Toggle the commit rules to see when code takes over.
- [Hold desk](https://ukibash.github.io/encore-screening/?v=40#live). Choose the available desk, hold two, cancel, refresh, choose the available desk again, hold one and replay the old cancellation. Each purchase has a fresh UUID.

Use Node 26, Playwright, axe-core and Chrome. Run node desk38-test.mjs, node ledger38-browser-test.mjs and node identity38-browser.mjs. Set ENCORE_DEPLOYED=1 for the desk and identity tests against Pages.

## Start with the live detector

[Check exactly-once credits](https://ukibash.github.io/encore-screening/?v=40#patterns) · [Four additional Sentry summaries](evidence37.json)

[Run Failure Experiment](https://ukibash.github.io/encore-screening/?v=40#experiment) and expand **Sentry span evidence** on both cards. Compare the same request under two write checks for booking, refund or cloud. Synthetic data stays local by default. [See six trace summaries, model limitations and the database restart test](evaluation.md).

## Reproduce it in a browser

1. Leave “Cancel my booking” in the request box. Click **Run locally** with **Original receipt**. R2 survives.
2. Choose **Seats only** and run again. R2 disappears. Compare the final tool call in each run.
3. [Compare the Sentry screenshots](https://ukibash.github.io/encore-screening/?v=40#retry). The target is R1, the current receipt is R2, and the change from one row to zero tells you whether the guard worked.

The instant classifier runs locally. [Inspect 6,500 external labels, Qwen predictions and a two-client PostgreSQL test](evaluation.md). Optional Qwen2.5-0.5B downloads 513 MB on desktop. [See six earlier development tests](browser-test.md), including incorrect decisions and a false rejection. Only use synthetic requests. A test harness controls the lost reply and retry.

**Tracing is optional.** Checking “Send this run to Sentry” uploads selected span metadata for one run to the private Encore project. Request text stays in the browser. Sentry receives network metadata. The SDK reports whether the server accepted the upload. The article shows the separate Python 1.5B experiments.

## Check the evidence

[Verify seven accepted writes against GitHub](https://ukibash.github.io/encore-screening/?v=40#verify) or [diagnose a hidden policy](https://ukibash.github.io/encore-screening/?v=40#mystery). All bookings are synthetic. This repository contains the browser demo and selected evidence.

To run locally, serve this folder with `python -m http.server 8080 --bind 127.0.0.1` and open http://127.0.0.1:8080/. The model download, optional trace upload and GitHub verification need network access.

If you find a counterexample, please share the synthetic request, the tool you expected and the outcome on the DEV post. Leave out personal data.
