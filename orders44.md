# Can identical baskets identify a purchase?

[Interactive comparison](https://ukibash.github.io/encore-screening/case44.html#orders) · [Clean runner reproduction](https://github.com/UKIbash/encore-screening/actions/runs/52141953410) · [Counts](olist44.json)

Olist's [Brazilian E-Commerce Public Dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) contains real anonymized commercial orders. Credit to Olist and the dataset contributors. Source data remains with its publisher under the terms on the dataset card. No customer identifiers, individual orders, or archive are redistributed here.

## Observed history

- Read the customers, orders and order items tables. Join the order's customer_id to customer_unique_id, which links purchases by the same buyer.
- Of 99,441 orders, 625 were marked canceled and 96,478 delivered. Require item lines on both sides. This retains 461 canceled orders and all 96,478 delivered orders.
- Pair a canceled order with **every** later purchase by the same buyer marked delivered. Require different order IDs and strictly increasing purchase timestamps. This yields 18 pairs involving 15 earlier and 18 later orders. Pairs are not independent samples. The timestamps do not establish cancellation time or intent.
- Compare complete baskets as multisets, ignoring line order and preserving quantities. Start with product IDs, then add seller, price and freight per line. Prices and freight are compared as recorded strings. Two pairs still match through price and one through freight. Python sorts line tuples while SQLite groups lines and compares multiplicities. Both methods must agree on each pair and field combination.

## Hypothetical action

Replay each pair alone in an in-memory SQLite table. Put only the later order in the table. Try a stale delete using the earlier order as the target, then separately test a valid delete targeting the later order. Add one key at each stage. An AFTER DELETE trigger journals removed identities. Check affected rows, the journal and the surviving order after each operation. Roll back before the next operation. All tests are local.

| Cumulative key | Wrong deletes out of 18 | Authorized deletes out of 18 |
| --- | ---: | ---: |
| Buyer | 18 | 18 |
| + Products and quantities | 2 | 18 |
| + Sellers | 2 | 18 |
| + Item prices | 2 | 18 |
| + Freight | 1 | 18 |
| + Order ID | 0 | 18 |

This is evidence of an identity collision in real data. It is not evidence that Olist used this code, suffered an incident, received a retry or authorized an agent. The valid deletes are positive controls on local copies. The audit tests the database predicate, not the language model. There is no inference or Sentry upload on this dataset.

## Reproduce

Use Python 3.12 and the public archive from Olist. The script checks the archive hash before reading. A different upstream revision must be reviewed first. The [workflow](.github/workflows/order-audit.yml) compares every output byte with the published counts. From a checkout, run the following with the archive outside the repository.

```sh
python -m unittest olist44_test
python olist44.py ../brazilian-ecommerce.zip
```

The test exercises changed quantities, reversed item order, missing lines, different customers, equal timestamps and each additional field. The clean runner checks reproducibility of our own analysis. It is not an external audit of Encore.
