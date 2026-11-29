"""Retrieve and inventory the immutable BAM IN718 v1.1 dataset.

Standard library only. Raw sources are preserved in the audit artifact;
publisher MD5 must match before any workbook parsing. No material card output.
"""
import hashlib
import json
import pathlib
import urllib.request
import zipfile
import xml.etree.ElementTree as ET
import posixpath

ROOT = pathlib.Path("research-audit/bam-in718-v1.1")
RECORD = "https://zenodo.org/records/14617176"
FILES = {
    "IN718_final.xlsx": "413bc87cb7eba605bdff446f2f55670b",
    "2025-01-08_Coversheet_IN718.pdf": "906add6d87d4151b5857c48f49305d53",
}
NS = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"

def inventory(path):
    with zipfile.ZipFile(path) as z:
        if sum(i.file_size for i in z.infolist()) > 20_000_000:
            raise ValueError("Workbook expanded size exceeds audit bound")
        def read(name):
            return ET.fromstring(z.read(name))
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            shared = ["".join(e.text or "" for e in si.findall(".//s:t", NS))
                      for si in read("xl/sharedStrings.xml").findall("s:si", NS)]
        rels = {r.attrib["Id"]: r.attrib["Target"] for r in read("xl/_rels/workbook.xml.rels")}
        sheets = []
        for sheet in read("xl/workbook.xml").findall("s:sheets/s:sheet", NS):
            target = rels[sheet.attrib[REL]]
            name = target.lstrip("/") if target.startswith("/") else posixpath.normpath("xl/" + target)
            if not name.startswith("xl/worksheets/"):
                raise ValueError("Unexpected worksheet relationship")
            xml = read(name)
            rows = []
            numeric = formula = 0
            for row in xml.findall("s:sheetData/s:row", NS):
                values = []
                for c in row.findall("s:c", NS):
                    v = c.find("s:v", NS)
                    typ = c.attrib.get("t", "n")
                    if c.find("s:f", NS) is not None:
                        formula += 1
                    if typ == "inlineStr":
                        value = "".join(e.text or "" for e in c.findall(".//s:t", NS))
                    elif v is None or v.text is None:
                        continue
                    elif typ == "s":
                        value = shared[int(v.text)]
                    else:
                        value = v.text
                        if typ == "n":
                            numeric += 1
                    values.append({"address": c.attrib.get("r"), "type": typ, "value": value})
                if values:
                    rows.append({"row": row.attrib.get("r"), "cells": values})
            sheets.append({"name": sheet.attrib["name"], "nonemptyRows": len(rows),
                           "numericCells": numeric, "formulaCells": formula,
                           "preview": rows[:12], "allRows": rows})
        return sheets


def extract_specimens(sheets):
    """Preserve per-specimen raw E/G and CTE input without constitutive conversion."""
    import math
    import re
    overview = next(s for s in sheets if s["name"] == "specimen overview")
    metadata = {}
    for row in overview["allRows"]:
        if int(row["row"]) < 3:
            continue
        c = {re.sub(r"[0-9]+$", "", v["address"]): v["value"] for v in row["cells"]}
        if not all(k in c for k in "ABCDEFG"):
            raise ValueError("Incomplete specimen metadata")
        if c["A"] in metadata:
            raise ValueError("Duplicate specimen identity")
        metadata[c["A"]] = {"alloy": c["B"], "manufacturingProcess": c["C"],
                           "blankType": c["D"], "layerThicknessRaw": c["E"],
                           "orientationDeg": float(c["F"]), "heatTreatment": c["G"],
                           "sourceRow": row["row"]}
    if len(metadata) != 10:
        raise ValueError("Unexpected specimen count")
    specimens = []
    for name, meta in metadata.items():
        sheet = next(s for s in sheets if s["name"] == name)
        rows = sheet["allRows"]
        h = {re.sub(r"[0-9]+$", "", c["address"]): c["value"] for c in rows[0]["cells"]}
        u = {re.sub(r"[0-9]+$", "", c["address"]): c["value"] for c in rows[1]["cells"]}
        if any(h.get(k) != v for k, v in {"A":"T","G":"α","J":"E (f)","K":"E (e)","L":"E (mean)","N":"G"}.items()) or any(u.get(k) != v for k,v in {"A":"°C","G":"1/K","J":"GPa","K":"GPa","L":"GPa","N":"GPa"}.items()):
            raise ValueError("Unexpected specimen column names or units: " + name)
        values = []
        for row in rows[2:]:
            c = {re.sub(r"[0-9]+$", "", v["address"]): v["value"] for v in row["cells"]}
            if not all(k in c for k in "AJKLN"):
                raise ValueError("Missing measured modulus: " + name)
            t, ef, ee, e, g = (float(c[k]) for k in "AJKLN")
            if not all(math.isfinite(v) for v in (t, ef, ee, e, g)) or min(ef, ee, e, g) <= 0 or (values and t <= values[-1]["temperatureC"]):
                raise ValueError("Invalid or unordered specimen measurement: " + name)
            values.append({"sourceRow": row["row"], "temperatureC": t,
                           "dynamicYoungsFlexuralGPa": ef, "dynamicYoungsEdgewiseGPa": ee,
                           "dynamicYoungsMeanGPa": e, "dynamicShearGPa": g,
                           "cteInputRawPerK": float(c["G"]) if "G" in c else None})
        if len(values) != 11:
            raise ValueError("Unexpected specimen temperature count: " + name)
        specimens.append({"id": name, **meta, "measurements": values})
    return specimens

def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    report = {"doi": "10.5281/zenodo.14617176", "version": "1.1",
              "license": "CC BY 4.0", "source": RECORD,
              "status": "SOURCE_AUDIT_INCOMPLETE", "productionActivationAuthorized": False,
              "files": {}, "sheets": [], "blockers": []}
    try:
        for filename, expected in FILES.items():
            url = f"{RECORD}/files/{filename}?download=1"
            req = urllib.request.Request(url, headers={"User-Agent": "ORIENTAI-research-source-audit/1.0"})
            with urllib.request.urlopen(req, timeout=60) as response:
                raw = response.read(2_000_001)
            if len(raw) > 2_000_000:
                raise ValueError("Source file exceeds audit size bound")
            md5 = hashlib.md5(raw).hexdigest()
            sha = hashlib.sha256(raw).hexdigest()
            report["files"][filename] = {"bytes": len(raw), "publisherMd5": expected,
                                         "observedMd5": md5, "sha256": sha, "matched": md5 == expected}
            if md5 != expected:
                raise ValueError("Publisher checksum mismatch: " + filename)
            (ROOT / filename).write_bytes(raw)
        sheets = inventory(ROOT / "IN718_final.xlsx")
        specimens = extract_specimens(sheets)
        (ROOT / "specimens.json").write_text(json.dumps({"sourceSha256": report["files"]["IN718_final.xlsx"]["sha256"], "productionActivationAuthorized": False, "scope": "DYNAMIC_MODULUS_EVIDENCE_ONLY", "specimens": specimens}, indent=2), encoding="utf-8")
        report["specimenSummary"] = [{"id": s["id"], "manufacturingProcess": s["manufacturingProcess"], "orientationDeg": s["orientationDeg"], "rows": len(s["measurements"]), "first": s["measurements"][0], "last": s["measurements"][-1]} for s in specimens]
        report["sheets"] = [{k:v for k,v in s.items() if k != "allRows"} for s in sheets]
        report["status"] = "SOURCE_BYTES_VERIFIED_SPECIMEN_EXTRACTION_ONLY"
        report["blockers"] = ["Per-specimen dynamic moduli only; no constitutive calibration or isotropic reduction performed.",
                              "No material card or production activation authorized."]
    except Exception as exc:
        report["blockers"].append(str(exc))
        raise
    finally:
        (ROOT / "audit.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(json.dumps(report, indent=2))

if __name__ == "__main__":
    main()
