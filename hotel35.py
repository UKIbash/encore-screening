"""Reproduce: python hotel35.py /path/to/hotels.csv > reproduced.json

Antonio, de Almeida & Nunes (2019), Hotel booking demand datasets, CC BY 4.0.
https://doi.org/10.1016/j.dib.2018.11.126
CSV mirror below. No network access. This derived analysis measures ambiguity
in historical records. Guest, physical room and retry identities are unknown.
"""
from collections import defaultdict
from contextlib import closing
import csv
from datetime import date, timedelta
import hashlib
import json
from pathlib import Path
import sqlite3
import sys

SOURCE = "https://raw.githubusercontent.com/rfordatascience/tidytuesday/master/data/2020/2020-02-11/hotels.csv"
SHA = "7c2ae42a7353905ea136e5c2287f17c92c5435826598bfbb8491c6f0c7b1fc06"
MONTHS = "January February March April May June July August September October November December".split()
BASE = ["hotel", "arrival", "nights", "reserved_room_type", "adults", "children", "babies"]
EXTRA = ["meal", "customer_type", "market_segment", "distribution_channel", "country", "adr"]


def python_pairs(path):
    stays = defaultdict(list)
    cancellations = []
    with path.open(encoding="utf8", newline="") as stream:
        for i, r in enumerate(csv.DictReader(stream), 1):
            arrival = date(int(r["arrival_date_year"]), MONTHS.index(r["arrival_date_month"]) + 1,
                           int(r["arrival_date_day_of_month"]))
            nights = int(r["stays_in_week_nights"]) + int(r["stays_in_weekend_nights"])
            if nights <= 0 or int(r["adults"]) <= 0 or r["children"] == "NA" or r["babies"] == "NA":
                continue
            key = (r["hotel"], arrival, nights, r["reserved_room_type"], r["adults"], r["children"], r["babies"])
            more = tuple(r[name] for name in EXTRA)
            booked = arrival - timedelta(days=int(r["lead_time"]))
            ended = date.fromisoformat(r["reservation_status_date"])
            if r["reservation_status"] == "Canceled" and booked <= ended < arrival:
                cancellations.append((i, key, more, ended))
            if r["reservation_status"] == "Check-Out" and booked < arrival:
                stays[key].append((i, more, booked))
    return i, cancellations, stays


def sql_prepare(db, path):
    # Re-read raw CSV independently. Derive dates, eligibility and join keys in SQL.
    with path.open(encoding="utf8", newline="") as stream:
        reader = csv.reader(stream)
        columns = next(reader)
        db.execute("CREATE TABLE raw (" + ",".join(name + " TEXT" for name in columns) + ")")
        db.executemany("INSERT INTO raw VALUES (" + ",".join("?" for _ in columns) + ")", reader)
    db.executescript("""
        CREATE TABLE bookings AS
        WITH source AS (
            SELECT rowid AS id, *,
                date(printf('%04d-%02d-%02d',arrival_date_year,
                    1+(instr('JanFebMarAprMayJunJulAugSepOctNovDec',substr(arrival_date_month,1,3))-1)/3,
                    arrival_date_day_of_month)) AS arrival,
                stays_in_weekend_nights + stays_in_week_nights AS nights
            FROM raw WHERE CAST(adults AS INTEGER)>0 AND children!='NA' AND babies!='NA'
        )
        SELECT *, date(arrival, '-' || lead_time || ' days') AS booked
        FROM source WHERE nights>0;
        CREATE TABLE canceled AS SELECT * FROM bookings
            WHERE reservation_status='Canceled' AND booked<=reservation_status_date
            AND reservation_status_date<arrival;
        CREATE TABLE stays AS SELECT * FROM bookings
            WHERE reservation_status='Check-Out' AND booked<arrival;
        CREATE INDEX lookup ON stays(hotel,arrival,nights,reserved_room_type,adults,children,babies,booked);
    """)


def run(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA:
        raise ValueError("Expected the exact TidyTuesday CSV from " + SOURCE)
    records, canceled, stays = python_pairs(path)
    results = []
    with closing(sqlite3.connect(":memory:")) as db:
        sql_prepare(db, path)
        if {r[0] for r in db.execute("SELECT id FROM canceled")} != {c[0] for c in canceled}:
            raise ValueError("Cancellation populations differ")
        for n in range(len(EXTRA) + 1):
            fields = BASE + EXTRA[:n]
            profiles, pairs = set(), set()
            for i, key, more, ended in canceled:
                if "NULL" in more[:n]:
                    continue
                for j, other, booked in stays[key]:
                    if booked > ended and more[:n] == other[:n]:
                        pairs.add((i, j, (booked - ended).days))
                        profiles.add(key + more[:n])
            where = " AND ".join(f"c.{f}=s.{f} AND c.{f}!='NULL'" for f in fields)
            query = """SELECT c.id,s.id,CAST(julianday(s.booked)-julianday(c.reservation_status_date) AS INTEGER)
                       FROM canceled c JOIN stays s ON s.booked>c.reservation_status_date AND """
            if pairs != set(db.execute(query + where)):
                raise ValueError(f"Python and SQL disagree for {fields}")
            results.append(dict(fields=len(fields), added=EXTRA[n-1] if n else None,
                                matched_cancellations=len({i for i, _, _ in pairs}),
                                within_1_day=len({i for i, _, gap in pairs if gap == 1}),
                                within_7_days=len({i for i, _, gap in pairs if gap <= 7}),
                                distinct_stays=len({j for _, j, _ in pairs}),
                                distinct_profiles=len(profiles), pairs=len(pairs)))
    return dict(source=SOURCE, sha256=SHA, records=records, eligible_cancellations=len(canceled),
                base_fields=BASE, results=results, sqlite_pair_and_gap_check=True,
                method="Date booked = arrival minus lead time. Require a later booking ending in Check-Out, "
                       "created strictly after the cancellation day and before arrival. Require positive nights "
                       "and adults and known child and baby counts. Ignore NULL matches. Compare adr as CSV text. "
                       "Day windows count distinct cancellations and overlap. Matching records cannot establish "
                       "guest identity, rebooking, a delayed retry or actual customer harm.")


if __name__ == "__main__":
    print(json.dumps(run(Path(sys.argv[1])), indent=2))
