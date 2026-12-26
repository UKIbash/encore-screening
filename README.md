# Encore | One request, two cancellations

[![Encore shows two canceled tickets for the same seats](cover.png)](https://dev.to/pulkit_19/my-ai-agent-canceled-a-booking-that-did-not-exist-when-i-said-cancel-40cl)

[Read the Sentry investigation on DEV](https://dev.to/pulkit_19/my-ai-agent-canceled-a-booking-that-did-not-exist-when-i-said-cancel-40cl) · [Try the agent](https://ukibash.github.io/encore-screening/?v=37#live) · [Watch the 21-second overview](https://ukibash.github.io/encore-screening/recap.mp4)

Ada cancels her booking. The database commits, the reply gets lost and Ada buys the same seats again. A retry matches the customer and seats perfectly. It deletes the wrong booking.

[Explore historical hotel records and shrink a simulated failure](https://ukibash.github.io/encore-screening/?v=37#lab). The same receipt number may belong to a different purchase. See how the buyer and receipt checks behave in both minimal event orders.

## Start with the live detector

[Check exactly-once credits](https://ukibash.github.io/encore-screening/?v=37#patterns) · [Four additional Sentry summaries](evidence37.json)

[Run Failure Experiment](https://ukibash.github.io/encore-screening/?v=37#experiment) and expand **Sentry span evidence** on both cards. Compare the same request under two write checks for booking, refund or cloud. Synthetic data stays local by default. [See six trace summaries, model limitations and the database restart test](evaluation.md).

## Reproduce it in a browser

1. Leave “Cancel my booking” in the request box. Click **Run locally** with **Original receipt**. R2 survives.
2. Choose **Seats only** and run again. R2 disappears. Compare the final tool call in each run.
3. [Compare the Sentry screenshots](https://ukibash.github.io/encore-screening/?v=37#retry). The target is R1, the current receipt is R2, and the change from one row to zero tells you whether the guard worked.

The instant classifier runs locally. [Inspect 6,500 external labels, Qwen predictions and a two-client PostgreSQL test](evaluation.md). Optional Qwen2.5-0.5B downloads 513 MB on desktop. [See six earlier development tests](browser-test.md), including incorrect decisions and a false rejection. Only use synthetic requests. A test harness controls the lost reply and retry.

**Tracing is optional.** Checking “Send this run to Sentry” uploads selected span metadata for one run to the private Encore project. Request text stays in the browser. Sentry receives network metadata. The SDK reports whether the server accepted the upload. The article shows the separate Python 1.5B experiments.

## Check the evidence

[Verify seven accepted writes against GitHub](https://ukibash.github.io/encore-screening/?v=37#verify) or [diagnose a hidden policy](https://ukibash.github.io/encore-screening/?v=37#mystery). All bookings are synthetic. This repository contains the browser demo and selected evidence.

To run locally, serve this folder with `python -m http.server 8080 --bind 127.0.0.1` and open http://127.0.0.1:8080/. The model download, optional trace upload and GitHub verification need network access.

If you find a counterexample, please share the synthetic request, the tool you expected and the outcome on the DEV post. Leave out personal data.
