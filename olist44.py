"""Aggregate only. Read three CSVs inside the unmodified Olist public archive.
Python 3.12+, no packages. Never persist individual orders or buyer keys.
"""
from collections import Counter, defaultdict
from contextlib import closing
import csv
import hashlib
import io
import json
from pathlib import Path
import sqlite3
import sys
from zipfile import ZipFile

FILES = {
    "customers": ("customer_id", "customer_unique_id"),
    "orders": ("order_id", "customer_id", "order_status", "order_purchase_timestamp"),
    "order_items": ("order_id", "product_id", "seller_id", "price", "freight_value"),
}


def read(archive, name):
    with archive.open("olist_" + name + "_dataset.csv") as stream:
        for row in csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig")):
            values = tuple(row[f] for f in FILES[name])
            if not all(values):
                raise ValueError(f"Missing {name} key")
            yield values


def python_pairs(archive):
    buyers = dict(read(archive, "customers"))
    items = defaultdict(list)
    for oid, *item in read(archive, "order_items"):
        items[oid].append(tuple(item))
    groups = defaultdict(list)
    totals = Counter()
    for oid, cid, status, opened in read(archive, "orders"):
        totals["orders"] += 1
        if status not in ("canceled", "delivered"):
            continue
        totals[status] += 1
        if not items[oid]:
            continue
        totals[status + "_with_items"] += 1
        groups[buyers[cid]].append((opened, oid, status, sorted(items[oid])))
    result = {}
    for group in groups.values():
        for t, aid, status, a in group:
            if status != "canceled":
                continue
            for u, bid, end, b in group:
                if end == "delivered" and t < u and aid != bid:
                    # Sorted multisets, retaining duplicates and disregarding line order.
                    result[aid, bid] = tuple(
                        [v[:k] for v in a] == [v[:k] for v in b] for k in (1, 2, 3, 4))
    return totals, result


def sql_pairs(archive, db):
    db.executescript("""
      CREATE TABLE buyers(cid TEXT PRIMARY KEY, buyer TEXT NOT NULL);
      CREATE TABLE orders(oid TEXT PRIMARY KEY, cid TEXT, status TEXT, opened TEXT);
      CREATE TABLE lines(oid TEXT, sku TEXT, seller TEXT, price TEXT, freight TEXT);
      CREATE INDEX byorder ON lines(oid);
      CREATE INDEX bybuyer ON buyers(buyer);
      CREATE INDEX bycustomer ON orders(cid);
    """)
    for table, name in zip(("buyers","orders","lines"), FILES):
        db.executemany(f"INSERT INTO {table} VALUES ({','.join('?'*len(FILES[name]))})",
                       read(archive, name))
    db.executescript("""
      CREATE TEMP TABLE pairs AS
      SELECT a.oid first, b.oid second
      FROM orders a JOIN buyers x ON x.cid=a.cid
      JOIN buyers y ON x.buyer=y.buyer JOIN orders b ON y.cid=b.cid
      WHERE a.status='canceled' AND b.status='delivered' AND a.opened<b.opened
        AND a.oid!=b.oid
        AND EXISTS (SELECT 1 FROM lines WHERE oid=a.oid)
        AND EXISTS (SELECT 1 FROM lines WHERE oid=b.oid);
    """)
    checks = []
    for keys in ["sku", "sku,seller", "sku,seller,price", "sku,seller,price,freight"]:
        checks.append(f"""NOT EXISTS (
          SELECT 1 FROM lines WHERE oid IN (p.first,p.second) GROUP BY {keys}
          HAVING SUM(CASE WHEN oid=p.first THEN 1 ELSE -1 END) != 0)""")
    return {(a,b): tuple(map(bool, flags)) for a,b,*flags in db.execute(
        "SELECT first,second," + ",".join(checks) + " FROM pairs p")}


KEYS = ["buyer", "products", "sellers", "prices", "freight", "receipt"]
DIGEST = "967e41e04fc306fe604e2a693f488995a8b41e5047418f8a5c8e4abd6deca784"


def shadow(archive, pairs):
    """One later order at a time. The retry is hypothetical, never sent."""
    wanted = {oid for pair in pairs for oid in pair}
    lines = defaultdict(list)
    for oid, *item in read(archive, "order_items"):
        if oid in wanted:
            lines[oid].append(tuple(item))
    customers = dict(read(archive, "customers"))
    keys = {}
    for oid, cid, _, _ in read(archive, "orders"):
        if oid in wanted:
            basket = sorted(lines[oid])
            keys[oid] = [customers[cid], *(json.dumps([v[:k] for v in basket])
                                         for k in range(1, 5)), oid]
    out = []
    with closing(sqlite3.connect(":memory:")) as db:
        db.executescript("""
          CREATE TABLE active(buyer,products,sellers,prices,freight,receipt PRIMARY KEY);
          CREATE TABLE journal(removed);
          CREATE TRIGGER record AFTER DELETE ON active BEGIN
            INSERT INTO journal VALUES(old.receipt);
          END;
        """)
        for i, key in enumerate(KEYS):
            where = " AND ".join(k + "=?" for k in KEYS[:i+1])
            deleted = valid = 0
            for (a,b), flags in pairs.items():
                for target in (a,b):
                    db.execute("SAVEPOINT scenario")
                    db.execute("INSERT INTO active VALUES (?,?,?,?,?,?)", keys[b])
                    rows = db.execute("DELETE FROM active WHERE " + where, keys[target][:i+1]).rowcount
                    assert rows == int(target == b or (True, *flags, False)[i])
                    assert db.execute("SELECT * FROM journal").fetchall() == [(b,)] * rows
                    assert db.execute("SELECT receipt FROM active").fetchall() == [(b,)] * (1-rows)
                    if target == a:
                        deleted += rows
                    else:
                        valid += rows
                    db.execute("ROLLBACK TO scenario")
                    db.execute("RELEASE scenario")
            out.append(dict(through=key, stale_deletes=deleted, authorized_deletes=valid))
    return out


def audit(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Expected the pinned Olist ZIP. Verify upstream version before changing the pin.")
    with ZipFile(path) as archive, closing(sqlite3.connect(":memory:")) as db:
        totals, pairs = python_pairs(archive)
        if sql_pairs(archive, db) != pairs:
            raise ValueError("Python and SQL disagree on purchase identities")
        return dict(source="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce",
                    sha256=DIGEST, counts=dict(totals), pairs=len(pairs),
                    earlier_orders=len({a for a,b in pairs}), later_orders=len({b for a,b in pairs}),
                    shadow=shadow(archive,pairs))


if __name__ == "__main__":
    print(json.dumps(audit(Path(sys.argv[1])), indent=2))
