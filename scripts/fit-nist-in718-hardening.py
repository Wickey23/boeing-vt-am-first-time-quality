"""Exploratory small-strain hardening diagnostic from pinned NIST tensile bytes.
Never a qualified J2 material card. Fit within predeclared pre-necking windows.
"""
import csv
import hashlib
import io
import json
import math
import pathlib
import re
import statistics as st
import zipfile

ROOT = pathlib.Path("research-audit/nist-in718-tensile")
HASHES = {
    "raw data.zip": "4463520633b4051993aa32f77adda79e6b53d1c721b064c8854e0c21486da979",
    "modulus.txt": "eba4382d7778d982588e147685981b8f76eda2778928d924f7bc3c1bf640db9e",
    "tensile.txt": "daafc273d52883831d6700187a24b6ef3997ba7b8ab30d4cccc1d76c4d269379",
    "ultimate.txt": "88d0a9d6e32d5c40dbf557e2fd3b5411a9055c63050c12885845612c16896ede",
    "strainultimate.txt": "227b1cfb13fb44be9f1e724341a4766a1c6b8df3dc57e907a281edd8b0c06fe9",
    "paper2_readme.txt": "fe6bd85fa12e51f8bb194e86b17351981eb1a8f9de304346fbb9791ca5a23677",
    "specimen list for mini tensile testing of LM IN718.xlsx": "08e13213107f232dbbe508293535d40931e5fe4904423cd5d73b72ae57497c2a",
}
GRID = [i / 1000 for i in range(5, 31)]
ID = re.compile(r"(P[124]_[A-Z]_(?:top|bot))_MT\d+")

def checked_sources(root):
    for name, expected in HASHES.items():
        if hashlib.sha256((root / name).read_bytes()).hexdigest() != expected:
            raise ValueError("Previously acquired source fingerprint changed: " + name)

def summary(path, header):
    with path.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.reader(f, delimiter="\t"))
    if rows[0][:2] != ["Specimen name", header]:
        raise ValueError("Unexpected summary header: " + path.name)
    out = {}
    for row in rows[1:]:
        if not row or not any(x.strip() for x in row):
            continue
        name = row[0].strip()
        if name in out or not ID.fullmatch(name):
            raise ValueError("Duplicate or unexpected specimen ID: " + name)
        val = float(row[1])
        if not math.isfinite(val) or val <= 0:
            raise ValueError("Invalid summary value: " + name)
        out[name] = val
    return out

def linear_fit(xs, ys):
    xbar, ybar = st.mean(xs), st.mean(ys)
    den = sum((x-xbar)**2 for x in xs)
    if den <= 0:
        raise ValueError("Degenerate fit")
    h = sum((x-xbar)*(y-ybar) for x,y in zip(xs,ys))/den
    y0 = ybar-h*xbar
    return y0,h

def rmse(observed, predicted):
    return math.sqrt(st.mean((a-b)**2 for a,b in zip(observed,predicted)))

def fit_curve(raw, modulus, proof, ultimate, elongation):
    rows = list(csv.reader(io.StringIO(raw.decode("utf-8-sig"))))
    if rows[0] != ["strain","stress","0.2_line","fittedline"]:
        raise ValueError("Unexpected processed curve header")
    data = []
    for row in rows[1:]:
        if not row or not any(x.strip() for x in row):
            continue
        if len(row) not in (2,3,4):
            raise ValueError("Unexpected stress-strain row width")
        e,s = map(float,row[:2])
        offset = float(row[2]) if len(row)>=3 else None
        if not all(math.isfinite(v) for v in (e,s)) or e<=-1 or (offset is not None and not math.isfinite(offset)):
            raise ValueError("Invalid curve value")
        if len(row)==4 and not math.isfinite(float(row[3])):
            raise ValueError("Invalid optional fit overlay")
        data.append((e,s,offset))
    if len(data)<100 or not 10000 <= modulus <= 500000:
        raise ValueError("Insufficient curve or modulus")
    # Cross-check source strain axis and stress units against published summaries.
    # Use the processed offset line, not the instrument displacement.
    peak_index=max(range(len(data)),key=lambda i:data[i][1])
    peak_e,peak_s,_=data[peak_index]
    if abs(peak_s-ultimate)>5 or abs(peak_e-elongation)>.005:
        raise ValueError("Peak stress/strain does not match published summary")
    prefix=data[:peak_index+1]
    offset_errors=[abs(o-modulus*(e-.002)) for e,s,o in prefix if o is not None and 0<=e<=.04]
    if not offset_errors or max(offset_errors)>2:
        raise ValueError("Offset line inconsistent with reported modulus/strain")
    # The original optional overlay terminates near proof stress. After
    # checking its published formula, reconstruct only the comparison line,
    # never measured stress or strain, to find the crossing.
    crossings=[]
    for a,b in zip(prefix,prefix[1:]):
        da,db=a[1]-modulus*(a[0]-.002),b[1]-modulus*(b[0]-.002)
        if a[0]>=.002 and a[1]>100 and da>=0 and db<0:
            f=da/(da-db)
            crossings.append(a[1]+f*(b[1]-a[1]))
    if not crossings or abs(crossings[0]-proof)>10:
        raise ValueError("0.2 percent proof stress mismatch")
    # Conventional uniform deformation transform (not valid after necking).
    # First upward crossings of a fixed plastic-strain grid give equal weights
    # per specimen, rather than weighting by instrument sample count.
    pts=[]
    for e,s,_ in prefix:
        if e<0 or s<0:
            continue
        true_s=s*(1+e)
        plastic=math.log1p(e)-true_s/modulus
        pts.append((plastic,true_s,e))
    sampled=[]
    j=0
    for target in GRID:
        while j+1<len(pts) and not (pts[j][0]<=target<=pts[j+1][0] and pts[j+1][0]>pts[j][0]):
            j+=1
        if j+1==len(pts):
            raise ValueError("Incomplete predeclared plastic strain window")
        a,b=pts[j],pts[j+1]
        if b[0]-a[0]>.002 or max(a[2],b[2])>.05:
            raise ValueError("Unsupported interpolation gap or strain bound")
        f=(target-a[0])/(b[0]-a[0])
        sampled.append(a[1]+f*(b[1]-a[1]))
    y,h=linear_fit(GRID,sampled)
    if not 0<y<.05*modulus or not 100<=h<=1e6:
        raise ValueError("Fit outside research constitutive bounds")
    return {"modulusMPa":modulus,"publishedProofStressMPa":proof,"reconstructedProofStressMPa":crossings[0],
            "publishedUltimateMPa":ultimate,"publishedUniformEngineeringStrain":elongation,
            "observedPeakEngineeringStressMPa":peak_s,"observedPeakEngineeringStrain":peak_e,
            "extrapolatedInterceptMPa":y,"hardeningSlopeMPa":h,"fitRmseMPa":rmse(sampled,[y+h*x for x in GRID]),
            "sampledTrueStressMPa":sampled,"curveRows":len(data),"sourceOffsetRows":len(offset_errors),"maxOffsetLineDifferenceMPa":max(offset_errors)}

def run(root):
    checked_sources(root)
    e=summary(root/"modulus.txt","Modulus (MPa)")
    y=summary(root/"tensile.txt","0.2% offset yield strength")
    u=summary(root/"ultimate.txt","Ultimate tensile strength (engineering stress in MPa)")
    el=summary(root/"strainultimate.txt","Uniform elongation (engineering strain)")
    if not set(e)==set(y)==set(u)==set(el):
        raise ValueError("Summary specimen sets differ")
    accepted,excluded={},{}
    structure={}
    with zipfile.ZipFile(root/"raw data.zip") as z:
        paths={}
        for p in z.namelist():
            if p.endswith("/StressStrain.txt"):
                name=p.split("/")[-2]
                if name in paths:
                    raise ValueError("Duplicate processed curve: "+name)
                paths[name]=p
        for name in sorted(set(e)|set(paths)):
            if name not in e or name not in paths:
                excluded[name]="Missing matched summary or curve"
                continue
            try:
                raw=z.read(paths[name])
                parsed=list(csv.reader(io.StringIO(raw.decode("utf-8-sig"))))
                widths={}
                for line,row in enumerate(parsed[1:],2):
                    if not row or not any(x.strip() for x in row):
                        continue
                    entry=widths.setdefault(str(len(row)),{"count":0,"firstLine":line,"first":row,"lastLine":line,"last":row})
                    entry["count"]+=1
                    entry["lastLine"]=line
                    entry["last"]=row
                structure[name]={"header":parsed[0],"widths":widths,"lastRows":parsed[-4:]}
                fit=fit_curve(raw,e[name],y[name],u[name],el[name])
                accepted[name]={"group":ID.fullmatch(name).group(1),"sourceMember":paths[name],**fit}
            except (ValueError,UnicodeError,IndexError) as exc:
                excluded[name]=str(exc)
    groups={}
    for name,fit in accepted.items():
        groups.setdefault(fit["group"],[]).append(name)
    holdouts=[]
    for group,names in sorted(groups.items()):
        if len(names)<3:
            continue
        for name in names:
            train=[accepted[k] for k in names if k!=name]
            yi=st.mean(t["extrapolatedInterceptMPa"] for t in train)
            hi=st.mean(t["hardeningSlopeMPa"] for t in train)
            constant=st.mean(st.mean(t["sampledTrueStressMPa"]) for t in train)
            obs=accepted[name]["sampledTrueStressMPa"]
            holdouts.append({"group":group,"heldOut":name,"training":[k for k in names if k!=name],
                             "linearRmseMPa":rmse(obs,[yi+hi*x for x in GRID]),
                             "constantRmseMPa":rmse(obs,[constant]*len(GRID))})
    return {"scope":"EXPLORATORY_PRENECK_TENSILE_FIT_ONLY","productionActivationAuthorized":False,
            "sourceFingerprints":HASHES,"plasticStrainGrid":GRID,"summarySpecimenCount":len(e),
            "curveCount":len(paths),"curveStructure":structure,"accepted":accepted,"excluded":excluded,"holdouts":holdouts,
            "limitations":["Observed fingerprints, not publisher-verified checksums.",
                "Processed engineering stress-strain assumption checked against summaries; specimen metadata workbook requires reconciliation.",
                "Two measured columns are mandatory; source offset and fitted overlays are optional. Reconstruct only the verified 0.2% offset comparison line, never measurements.",
                "Linear fit intercept extrapolates to zero plastic strain; not a measured initial yield or the 0.2% proof stress.",
                "Within-location held-out specimens from one build, not independent builds; no high-temperature data, cyclic calibration or complete material card."]}

if __name__=="__main__":
    report=run(ROOT)
    (ROOT/"hardening-diagnostic.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps({**report,"accepted":{k:{a:b for a,b in v.items() if a!="sampledTrueStressMPa"} for k,v in report["accepted"].items()}},indent=2))
