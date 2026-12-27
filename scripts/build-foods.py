#!/usr/bin/env python3
"""Builds data/foods.json.gz from USDA FoodData Central JSON downloads (public domain).
Usage: python3 -I scripts/build-foods.py <folder with the unzipped JSON files>"""
import gzip, json, glob, os, sys

def num(x):
    return round(float(x), 1)

def portions(food):
    out, seen = [], set()
    for p in sorted(food.get("foodPortions", []), key=lambda p: p.get("sequenceNumber", 99)):
        grams = p.get("gramWeight")
        label = p.get("portionDescription")
        if not label:
            unit = (p.get("measureUnit") or {}).get("name", "")
            if unit == "undetermined":
                unit = ""
            amount = p.get("amount", p.get("value", 1)) or 1
            label = " ".join(x for x in [f"{amount:g}", unit, p.get("modifier", "")] if x)
        if not grams or "not specified" in label.lower() or label in seen:
            continue
        seen.add(label)
        out.append([label[:40], num(grams)])
    return out[:6]

def row(food, src):
    n = {x["nutrient"]["number"]: x.get("amount") for x in food["foodNutrients"] if x.get("nutrient")}
    pick = lambda *keys: next((n[k] for k in keys if n.get(k) is not None), None)
    protein, fat, carbs = pick("203"), pick("204", "298"), pick("205", "205.2")
    kcal = pick("208", "958", "957")
    if kcal is None:
        if protein is None or fat is None or carbs is None:
            return None
        kcal = 4 * protein + 4 * carbs + 9 * fat
    return [f"u{food['fdcId']}", food["description"], num(kcal), num(protein or 0), num(carbs or 0),
            num(pick("269", "269.3") or 0), num(fat or 0), num(pick("291") or 0), round(pick("307") or 0),
            portions(food), src]

def main(folder):
    files = {"SurveyFoods": "d", "FoundationFoods": "f", "SRLegacyFoods": "s"}
    rows, names = [], set()
    data = {}
    for path in glob.glob(os.path.join(folder, "*.json")):
        with open(path) as fh:
            d = json.load(fh)
        for key in files:
            if key in d:
                data[key] = d[key]
    for key, src in files.items():
        for food in data[key]:
            r = row(food, src)
            if r and r[1].lower() not in names:
                names.add(r[1].lower())
                rows.append(r)
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "foods.json.gz")
    with gzip.open(out, "wt", compresslevel=9) as fh:
        json.dump(rows, fh, separators=(",", ":"))
    print(len(rows), "foods,", os.path.getsize(out) // 1024, "KB")

main(sys.argv[1])
