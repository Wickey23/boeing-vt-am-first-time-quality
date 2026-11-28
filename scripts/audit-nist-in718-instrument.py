"""Inspect raw MTS instrument records for a defensible reconstruction schema."""
import hashlib
import json
import pathlib
import math
import zipfile
import collections

ROOT=pathlib.Path("research-audit/nist-in718-tensile")
ARCHIVE_SHA="4463520633b4051993aa32f77adda79e6b53d1c721b064c8854e0c21486da979"

def numeric_row(line):
    parts=line.strip().split()
    if len(parts)<2:
        return None
    try:
        v=[float(x) for x in parts]
        return v if all(math.isfinite(x) for x in v) else None
    except ValueError:
        return None

def inspect(raw):
    # MTS exports include instrument headers, repeated sections and units.
    # Do not infer which columns are force or displacement.
    lines=raw.decode("utf-8-sig",errors="strict").splitlines()
    groups=[]
    current=None
    for i,line in enumerate(lines,1):
        values=numeric_row(line)
        if values is None:
            current=None
            continue
        if current is None or current["columns"]!=len(values):
            current={"firstLine":i,"lastLine":i,"columns":len(values),"rows":0,
                     "precedingLines":[{"line":j+1,"text":lines[j]} for j in range(max(0,i-9),i-1)],
                     "firstValues":values,"lastValues":values,"min":values[:],"max":values[:]}
            groups.append(current)
        current["rows"]+=1
        current["lastLine"]=i
        current["lastValues"]=values
        current["min"]=[min(a,b) for a,b in zip(current["min"],values)]
        current["max"]=[max(a,b) for a,b in zip(current["max"],values)]
    return {"lines":len(lines),"header":[{"line":i+1,"text":v} for i,v in enumerate(lines[:70])],
            "numericBlocks":groups}

def main():
    archive=ROOT/"raw data.zip"
    if hashlib.sha256(archive.read_bytes()).hexdigest()!=ARCHIVE_SHA:
        raise ValueError("Pinned archive changed")
    metadata=json.loads((ROOT/"specimen-workbook-audit.json").read_text(encoding="utf-8"))["dimensionReconciliation"]
    results,blocked={},{}
    with zipfile.ZipFile(archive) as z:
        for name,dimensions in metadata["specimens"].items():
            base="raw data/"+name+"/"
            try:
                raw=z.read(base+"specimen.dat")
                if len(raw)>5_000_000: raise ValueError("Raw file exceeds bound")
                info=inspect(raw)
                prop=z.read(base+"Prop.txt").decode("utf-8-sig").splitlines()
                info.update({"rawSha256":hashlib.sha256(raw).hexdigest(),"sourceMember":base+"specimen.dat",
                             "processingParameters":prop,"dimensions":dimensions})
                results[name]=info
            except (KeyError,ValueError,UnicodeError) as exc:
                blocked[name]=str(exc)
    report={"scope":"RAW_INSTRUMENT_SCHEMA_AUDIT_ONLY","productionActivationAuthorized":False,
            "archiveSha256":ARCHIVE_SHA,"specimens":results,"blocked":blocked,
            "limitations":["Numeric blocks and literal headers only; no assumed column mapping or zero correction.",
                           "No stress-strain reconstruction or constitutive authorization."]}
    (ROOT/"raw-instrument-schema.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    # Compact CI evidence, retain all records in artifact.
    print(json.dumps({**report,"specimens":{k:{"rawSha256":v["rawSha256"],"lines":v["lines"],
           "numericBlocks":[{a:b for a,b in g.items() if a!="precedingLines"} for g in v["numericBlocks"]]}
           for k,v in results.items()},"examples":{k:results[k] for k in list(results)[:2]}},indent=2))
if __name__=="__main__": main()
