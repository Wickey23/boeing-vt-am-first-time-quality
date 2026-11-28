"""Acquire NIST AMB2022-01 residual elastic strain benchmark source.
Publisher checksum sidecars must match before numeric inventory.
No predictions, no model calibration, no qualification.
"""
import hashlib
import json
import pathlib
import re
import urllib.request
import importlib.util
ROOT=pathlib.Path("research-audit/amb2022-01-residual-strain")
BASE="https://data.nist.gov/od/ds/ark:/88434/mds2-2711/Solution%20data%20for%20CHAL-AMB2022-01-RS_v1.0/"
README="https://data.nist.gov/od/ds/mds2-2711/2711_README.txt"
spec=importlib.util.spec_from_file_location("workbook_reader",pathlib.Path(__file__).with_name("audit-bam-in718.py"))
reader=importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)
def fetch(url):
    req=urllib.request.Request(url,headers={"User-Agent":"ORIENTAI-research-source-audit/1.0"})
    with urllib.request.urlopen(req,timeout=60) as response:
        raw=response.read(20_000_001)
    if not raw or len(raw)>20_000_000 or raw.lstrip()[:100].lower().startswith((b"<html",b"<!doctype html")):
        raise ValueError("Invalid or oversized source response")
    return raw

def reconcile(sheets, txt):
    import math
    import csv
    import statistics
    header=["X pos (mm)","Y pos (mm)","Z pos (mm)","XX Strain","ZZ Strain"]
    if len(sheets)!=1: raise ValueError("Unexpected workbook sheets")
    rows=sheets[0]["allRows"]
    text=list(csv.reader(txt,delimiter="\t"))
    if [c["value"] for c in rows[0]["cells"]]!=header or text[0]!=header or len(rows)!=len(text) or len(rows)!=2249:
        raise ValueError("Unexpected residual strain measurement schema")
    records=[]
    keys=set()
    max_error=0
    for row,other in zip(rows[1:],text[1:]):
        if len(row["cells"])!=5 or len(other)!=5 or any(c["type"]!="n" for c in row["cells"]):
            raise ValueError("Incomplete measurement row")
        values=[float(c["value"]) for c in row["cells"]]
        rounded=list(map(float,other))
        if not all(math.isfinite(v) for v in values+rounded): raise ValueError("Nonfinite measurement")
        x,y,z,xx,zz=values
        key=(x,y,z)
        if key in keys or y!=2.5 or values[:3]!=rounded[:3]: raise ValueError("Duplicate or mismatched measurement coordinates")
        keys.add(key)
        err=max(abs(a-b) for a,b in zip(values[3:],rounded[3:]))
        if err>0.000000500001: raise ValueError("Measurement export rounding mismatch")
        max_error=max(max_error,err)
        records.append({"sourceRow":int(row["row"]),"xMm":x,"yMm":y,"zMm":z,"xxElasticStrain":xx,"zzElasticStrain":zz})
    return {"scope":"VERIFIED_RESIDUAL_ELASTIC_STRAIN_MEASUREMENTS_ONLY","productionActivationAuthorized":False,
            "partId":"AMB2022-718-AMMT-B7-P3","condition":"as-built","sourceDoi":"10.18434/mds2-2711",
            "measurementMethod":"CHESS synchrotron energy dispersive diffraction","coordinates":"NIST Figure 25, XZ midplane at Y=2.5 mm",
            "sourceSha256":{"xlsx":"d4620d156cc3c3cc89aa82928d6e10cb58892650ca4b0026e44e5e41fd7a63da","txt":"ce098ee2303a93ca2e66b769d81d60f9e31287689164bb9d6b4bcccd18e5e855"},
            "records":records,"count":len(records),"maxExportDifference":max_error,
            "coordinateBoundsMm":{k:[min(r[k] for r in records),max(r[k] for r in records)] for k in ["xMm","yMm","zMm"]},
            "strainSummary":{k:{"min":min(r[k] for r in records),"max":max(r[k] for r in records),"mean":statistics.mean(r[k] for r in records)} for k in ["xxElasticStrain","zzElasticStrain"]},
            "comparisonBlocked":True,"blockers":["Challenge template exclusion mask not acquired; hollow leg/powder locations cannot be treated as required predictions.",
            "Diffraction gauge-volume observation operator, uncertainty and lattice reference review required.",
            "No compatible full bridge deposition, cooling and restraint model exists. No point-strain substitution."]}

def main():
    ROOT.mkdir(parents=True,exist_ok=True)
    report={"scope":"AMB2022_01_RS_SOURCE_INVENTORY_ONLY","productionActivationAuthorized":False,"doi":"10.18434/mds2-2711","status":"INCOMPLETE","files":{},"blockers":[]}
    try:
        raw=fetch(README)
        (ROOT/"2711_README.txt").write_bytes(raw)
        report["readme"]={"sha256":hashlib.sha256(raw).hexdigest(),"text":raw.decode("utf-8-sig",errors="replace")[:12000]}
        for name in ["AMB2022_EDD_results_V2.txt","AMB2022_EDD_results_V2.xlsx"]:
            side=fetch(BASE+name+".sha256")
            hashes=re.findall(r"(?i)\b[a-f0-9]{64}\b",side.decode("ascii"))
            if len(hashes)!=1: raise ValueError("Unexpected publisher checksum format")
            raw=fetch(BASE+name)
            digest=hashlib.sha256(raw).hexdigest()
            report["files"][name]={"sha256":digest,"publisherSha256":hashes[0].lower(),"matched":digest==hashes[0].lower(),"bytes":len(raw)}
            if digest!=hashes[0].lower(): raise ValueError("Publisher checksum mismatch: "+name)
            (ROOT/name).write_bytes(raw)
            (ROOT/(name+".sha256")).write_bytes(side)
        sheets=reader.inventory(ROOT/"AMB2022_EDD_results_V2.xlsx")
        report["workbook"]=[{k:v for k,v in s.items() if k!="allRows"} for s in sheets]
        txt=(ROOT/"AMB2022_EDD_results_V2.txt").read_text(encoding="utf-8-sig").splitlines()
        report["textInventory"]={"lines":len(txt),"preview":txt[:20],"tail":txt[-5:]}
        if report["files"]["AMB2022_EDD_results_V2.xlsx"]["sha256"]!="d4620d156cc3c3cc89aa82928d6e10cb58892650ca4b0026e44e5e41fd7a63da" or report["files"]["AMB2022_EDD_results_V2.txt"]["sha256"]!="ce098ee2303a93ca2e66b769d81d60f9e31287689164bb9d6b4bcccd18e5e855": raise ValueError("Pinned measurement version changed")
        verified=reconcile(sheets,txt)
        (ROOT/"verified-measurements.json").write_text(json.dumps(verified,indent=2),encoding="utf-8")
        report["reconciliation"]={k:v for k,v in verified.items() if k!="records"}
        report["status"]="SOURCE_BYTES_VERIFIED_MEASUREMENTS_RECONCILED"
        report["blockers"]=["Measurement volume, coordinate registration, strain components, missing values and uncertainty require review.",
                            "Current bounded research mesh cannot model the bridge build or the physical partial cut. No comparison or calibration authorized."]
    except Exception as exc:
        report["blockers"].append(str(exc))
        raise
    finally:
        (ROOT/"audit.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
        print(json.dumps(report,indent=2))
if __name__=="__main__":main()
