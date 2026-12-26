# A committed deletion without a completed span

A client loses its connection at three different points. In all three it gets a connection reset. Only one leaves a committed cancellation missing from the exported trace.

[Inspect the redacted run](sandbox38.json) · [Parent and assertions](sandbox38.mjs) · [HTTP worker](sandbox38-worker.mjs)

## Repeat on a disposable local database

Use Node 26, tested with 26.13.1. Install the SDK in a disposable checkout.

~~~sh
npm install --no-save --ignore-scripts --no-audit --no-fund @sentry/node@11.29.0
node sandbox38.mjs
~~~

Add `--save` to overwrite `sandbox38.json` with fresh IDs and timestamps. The test needs no Sentry credentials. A dummy DSN activates SDK sampling and a custom local transport forwards only allowed fields over process IPC. No envelope goes to a hosted Sentry project. The redacted file contains timing, hierarchy, span IDs, selected synthetic attributes, HTTP outcomes, process exit evidence and a separate SQLite deletion ledger. There are no real purchases.

## What actually runs

1. The parent creates a new SQLite database with one purchase P1 under display receipt R1. An AFTER DELETE trigger records the requested purchase, the generation actually removed, and the SQL trace and span IDs. A rollback undoes both deletion and ledger insert.
2. The parent starts a separate HTTP worker on a random loopback port. A local intent classifier with a command guard checks a fixed synthetic cancellation. The Sentry Node SDK traces the agent, policy, tool and SQL. Each request starts a fresh trace. There are no LLM tokens in this experiment.
3. The worker pauses at a precise barrier and waits indefinitely. The parent sends SIGKILL, checks the exit and verifies the client saw a broken connection. The no-kill control receives a successful HTTP response and shuts down normally.
4. A separate database connection reads the durable outcome. A newly started worker serves the retry. When P1 was deleted, an independent checkout first buys P2 using the same R1 display receipt. The parent always sends the old P1 cancellation again, even after a successful response in the no-kill control. This deliberate duplicate is a harness action. The [model-driven recovery experiment](recovery38.md) is separate.
5. A fresh, authorized cancellation tests the surviving P2 or a newly issued P3 if the seat is vacant. The parent joins trigger records to received SQL spans by both IDs. It checks SQL row counts, parentage, survivors and every fresh cancellation.

## What survived restart?

Each row ran once with receipt matching and once with receipt plus generation matching. These are controlled schedules, not a measured crash rate.

| Barrier | Initial deletion durable | Initial SQL span exported | Retry by receipt | Retry by generation |
|---|---|---|---|---|
| Before COMMIT | No | No | Valid P1 removed | Valid P1 removed |
| After COMMIT, before span closes | Yes | No | Wrong P2 removed | P2 survived |
| After export, before HTTP reply | Yes | Yes | Wrong P2 removed | P2 survived |
| No kill, acknowledged duplicate | Yes | Yes | Wrong P2 removed | P2 survived |

Eight trials, six process kills, twenty complete agent traces and eighty SDK spans. All eight fresh cancellations succeeded. Two durable writes lacked exported SQL spans, both in the after-COMMIT schedule. Missing spans alone cannot distinguish rollback from a committed deletion. A process crash after export also shows why successful spans do not prove that the caller received the reply.

The deletion and its ledger record share a database transaction. The ledger is independent of telemetry, but shares SQLite failure modes. This tests process death on one machine, without power loss, remote replication or production users. A missing local export here is not evidence of an ingestion failure at Sentry.
