"""Inventory pinned NIST tensile specimen workbook, without guessing joins."""
import hashlib
import importlib.util
import json
import pathlib
import re
import math
import statistics
import zipfile

ROOT=pathlib.Path("research-audit/nist-in718-tensile")
FILENAME="specimen list for mini tensile testing of LM IN718.xlsx"
EXPECTED="08e13213107f232dbbe508293535d40931e5fe4904423cd5d73b72ae57497c2a"
# Reuse the bounded standard-library workbook reader; no formula evaluation.
spec=importlib.util.spec_from_file_location("workbook_reader",pathlib.Path(__file__).with_name("audit-bam-in718.py"))
reader=importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)

def reconcile_dimensions(root, sheets, occurrences):
    by_name={s["name"]:s for s in sheets}
    def cols(row):
        return {re.sub(r"[0-9]+$","",c["address"]):c["value"] for c in row}
    minis=by_name["minis"]
    detailed=by_name["Sheet1"]
    h=cols(next(r["cells"] for r in minis["allRows"] if r["row"]=="2"))
    d=cols(next(r["cells"] for r in detailed["allRows"] if r["row"]=="1"))
    if any(h.get(k)!=v for k,v in {"A":"folder name with tensile data","F":"gauge width (mm)","G":"gauge thickness (mm)"}.items()):
        raise ValueError("Unexpected minis header")
    if any(d.get(k)!=v for k,v in {"F":"gauge width 1 (mm)","G":"gauge width 2 (mm)","H":"gauge width 3 (mm)","I":"gauge thickness 1 (mm)","J":"gauge thickness 2 (mm)","K":"gauge thickness 3 (mm)","M":"gauge width avg (mm)","N":"gauge thickness avg (mm)","P":"Area (mm2)"}.items()):
        raise ValueError("Unexpected dimensional measurement header")
    if not any("extensometer pins (3 mm)" in c["value"] for r in minis["allRows"] if r["row"]=="1" for c in r["cells"]):
        raise ValueError("Gauge length declaration missing")
    passed,blocked={},{}
    with zipfile.ZipFile(root/"raw data.zip") as z:
        for name, matches in occurrences.items():
            try:
                if len(matches)!=2 or {m["sheet"] for m in matches}!={"minis","Sheet1"} or any(not m["address"].startswith("A") for m in matches):
                    raise ValueError("Expected one ID in column A of each complementary worksheet")
                a=next(m for m in matches if m["sheet"]=="minis")
                b=next(m for m in matches if m["sheet"]=="Sheet1")
                ac,bc=cols(a["rowCells"]),cols(b["rowCells"])
                w,t=map(float,(ac["F"],ac["G"]))
                ws=[float(bc[k]) for k in "FGH"]
                ts=[float(bc[k]) for k in "IJK"]
                dw,dt,area=map(float,(bc["M"],bc["N"],bc["P"]))
                if not all(math.isfinite(v) and v>0 for v in [w,t,*ws,*ts,dw,dt,area]):
                    raise ValueError("Nonpositive or nonfinite dimension")
                if max(abs(w-dw),abs(t-dt),abs(dw-statistics.mean(ws)),abs(dt-statistics.mean(ts)),abs(area-dw*dt))>1e-8:
                    raise ValueError("Workbook repeated dimensions or area disagree")
                member="raw data/"+name+"/Prop.txt"
                p=z.read(member).decode("utf-8-sig").splitlines()[0].split()
                if len(p)!=5 or p[0]!="specimen.dat":
                    raise ValueError("Unexpected processing parameter format")
                pw,pt,pg=map(float,p[2:5])
                # Processing dimensions are printed to 0.01 mm; compare to
                # recorded averages with half-last-place tolerance.
                if not all(math.isfinite(v) and v>0 for v in (pw,pt,pg)) or abs(pg-3)>1e-8 or max(abs(pw-w),abs(pt-t))>.005000001:
                    raise ValueError("Processing dimensions or gauge length disagree")
                passed[name]={"minisRow":a["row"],"detailRow":b["row"],"widthMeasurementsMm":ws,"thicknessMeasurementsMm":ts,
                              "meanWidthMm":w,"meanThicknessMm":t,"workbookAreaMm2":area,"processingWidthMm":pw,"processingThicknessMm":pt,
                              "processingAreaMm2":pw*pt,"relativeAreaDifference":abs(pw*pt-area)/area,"gaugeLengthMm":pg,"sourceMember":member}
            except (ValueError,KeyError,IndexError,UnicodeError) as exc:
                blocked[name]=str(exc)
    return {"matchedDimensions":len(passed),"blockedDimensions":blocked,"specimens":passed,
            "limitations":["Processing file first-line dimension interpretation follows its values and workbook headers; no independent raw force/extension reconstruction.",
                           "Area difference due to recorded dimension rounding is reported, not used to silently rescale stresses."]}

def run(root):
    path=root/FILENAME
    observed=hashlib.sha256(path.read_bytes()).hexdigest()
    if observed!=EXPECTED:
        raise ValueError("Pinned specimen workbook fingerprint changed")
    sheets=reader.inventory(path)
    fit=json.loads((root/"hardening-diagnostic.json").read_text(encoding="utf-8"))
    expected=set(fit["accepted"])|set(fit["excluded"])
    occurrences={name:[] for name in sorted(expected)}
    for sheet in sheets:
        for row in sheet["allRows"]:
            for cell in row["cells"]:
                value=cell["value"].strip()
                if value in occurrences:
                    occurrences[value].append({"sheet":sheet["name"],"address":cell["address"],"row":row["row"],
                                               "rowCells":row["cells"]})
    dimensions=reconcile_dimensions(root,sheets,occurrences)
    return {"scope":"PINNED_SPECIMEN_WORKBOOK_LITERAL_ID_AUDIT","productionActivationAuthorized":False,
            "sourceSha256":observed,"expectedSpecimens":len(expected),
            "literalIdMatches":sum(bool(v) for v in occurrences.values()),
            "uniqueLiteralIdMatches":sum(len(v)==1 for v in occurrences.values()),
            "missingIds":[k for k,v in occurrences.items() if not v],
            "ambiguousIds":[k for k,v in occurrences.items() if len(v)>1],
            "occurrences":occurrences,"sheets":sheets,"dimensionReconciliation":dimensions,
            "limitations":["Only exact literal specimen IDs are matched; no positional join, normalization or inferred sample identities.",
                           "Two worksheet occurrences are reconciled by their explicit dimension headers; raw instrument reconstruction still requires review.",
                           "No constitutive parameters approved."]}
if __name__=="__main__":
    result=run(ROOT)
    (ROOT/"specimen-workbook-audit.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
    print(json.dumps({**result,"sheets":[{k:v for k,v in s.items() if k!="allRows"} for s in result["sheets"]]},indent=2))
