import csv
import json
from pathlib import Path

JSON_PATH = Path("photos.json")
CSV_PATH = Path("drive_files.csv")

drive_map = {}
with CSV_PATH.open("r", encoding="utf-8-sig", newline="") as f:
    for row in csv.DictReader(f):
        name = (row.get("filename") or "").strip()
        file_id = (row.get("file_id") or "").strip()
        if name and file_id:
            drive_map.setdefault(name, file_id)

photos = json.loads(JSON_PATH.read_text(encoding="utf-8"))
matched = 0
missing = []

for item in photos:
    fname = (item.get("filename") or "").strip()
    fid = drive_map.get(fname)
    if fid:
        item["drive_id"] = fid
        item["full"] = f"https://drive.google.com/drive/folders/1mBCH8s33pAdQIUsyOFelwMUv0ETFos3H?usp=sharing"
        item["view"] = f"https://drive.google.com/drive/folders/1mBCH8s33pAdQIUsyOFelwMUv0ETFos3H"
        matched += 1
    else:
        missing.append(fname)

JSON_PATH.write_text(json.dumps(photos, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Matched: {matched} / {len(photos)}, Missing: {len(missing)}")
if missing[:10]:
    print("Sample missing:", missing[:10])