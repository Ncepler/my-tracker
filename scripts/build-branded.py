#!/usr/bin/env python3
"""Builds data/branded.tsv.gz from the USDA Branded Foods CSV zip (public domain, CC0).
Keeps the newest record per barcode. Usage: python3 -I scripts/build-branded.py <zip>"""
import csv, gzip, io, os, sys, zipfile

NUTRIENTS = ["1008", "1003", "1005", "2000", "1004", "1079", "1093"]  # kcal P C sugar fat fiber sodium
ALT_SUGAR = "1063"

def rows(z, name):
    path = next(n for n in z.namelist() if n.endswith("/" + name) or n == name)
    with z.open(path) as fh:
        yield from csv.DictReader(io.TextIOWrapper(fh, "utf-8", newline=""))

def clean(s, limit):
    # Latin-1 only: keeps the list at one byte per character once loaded in Node.
    s = (s or "").replace("\u2019", "'").encode("latin-1", "ignore").decode("latin-1")
    return " ".join(s.split())[:limit]

def fmt(v):
    v = round(v, 1)
    return str(int(v)) if v == int(v) else str(v)

def main(zpath):
    z = zipfile.ZipFile(zpath)
    newest = {}  # barcode -> (fdc_id, brand, serving grams, serving text)
    for r in rows(z, "branded_food.csv"):
        code = "".join(c for c in r["gtin_upc"] if c.isdigit()).lstrip("0")
        if not 6 <= len(code) <= 14:
            continue
        fdc = int(r["fdc_id"])
        if code in newest and newest[code][0] > fdc:
            continue
        grams = ""
        if (r["serving_size_unit"] or "").lower() in ("g", "ml", "grm", "mlt") and r["serving_size"]:
            grams = fmt(float(r["serving_size"]))
        newest[code] = (fdc, clean(r["brand_name"] or r["brand_owner"], 40), grams, clean(r["household_serving_fulltext"], 24))
    keep = {v[0]: code for code, v in newest.items()}
    print(len(keep), "barcodes", file=sys.stderr)

    names = {}
    for r in rows(z, "food.csv"):
        fdc = int(r["fdc_id"])
        if fdc in keep:
            names[fdc] = clean(r["description"], 80)

    values = {}
    slot = {n: i for i, n in enumerate(NUTRIENTS)}
    for r in rows(z, "food_nutrient.csv"):
        nid = r["nutrient_id"]
        i = slot.get(nid, 3 if nid == ALT_SUGAR else None)
        if i is None or not r["amount"]:
            continue
        fdc = int(r["fdc_id"])
        if fdc in keep:
            values.setdefault(fdc, [None] * len(NUTRIENTS))[i] = float(r["amount"])

    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "branded.tsv.gz")
    n = 0
    with gzip.open(out, "wt", compresslevel=9, encoding="utf-8") as fh:
        for code, (fdc, brand, grams, text) in sorted(newest.items()):
            v = values.get(fdc)
            name = names.get(fdc)
            if not v or v[0] is None or not name:
                continue
            fh.write("\t".join([code, str(fdc), name, brand, *(fmt(x or 0) for x in v), grams, text]) + "\n")
            n += 1
    print(n, "foods,", os.path.getsize(out) // 1024 // 1024, "MB")

main(sys.argv[1])
