import io
import sqlite3
import unittest
from zipfile import ZipFile

from olist44 import FILES, python_pairs, sql_pairs, shadow


class OrderAudit(unittest.TestCase):
    def test_multisets_and_controls(self):
        # A second customer with the same product, equal times and missing lines
        # must not create additional matches. Different order of items is fine.
        customers = "a,u\nb,u\nc,v\n"
        orders = "1,a,canceled,01\n2,b,delivered,02\n3,c,delivered,03\n4,b,delivered,01\n5,b,delivered,04\n6,b,delivered,05\n7,b,delivered,06\n8,b,delivered,07\n9,b,delivered,08\n"
        items = ("1,X,S,10,2\n1,Y,S,20,2\n2,Y,S,20,2\n2,X,S,10,2\n"
                 "3,X,S,10,2\n4,X,S,10,2\n6,X,S,10,2\n6,X,S,10,2\n6,Y,S,20,2\n"
                 "7,X,S,10,2\n7,Y,S,20,3\n8,X,S,10,2\n8,Y,Z,20,2\n"
                 "9,X,S,11,2\n9,Y,S,20,2\n")
        with ZipFile(io.BytesIO(),"w") as z, sqlite3.connect(":memory:") as db:
            for (k, fields), body in zip(FILES.items(), (customers,orders,items)):
                z.writestr("olist_"+k+"_dataset.csv", ",".join(fields)+"\n"+body)
            counts, pairs = python_pairs(z)
            self.assertEqual(counts["delivered_with_items"],7)
            self.assertEqual(pairs,sql_pairs(z,db))
            self.assertEqual(set(pairs), {("1",v) for v in "26789"})
            results = shadow(z,pairs)
            self.assertEqual([v["stale_deletes"] for v in results],[5,4,3,2,1,0])
            self.assertEqual([v["authorized_deletes"] for v in results],[5]*6)
