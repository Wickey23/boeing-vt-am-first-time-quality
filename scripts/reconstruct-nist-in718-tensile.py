"""Reconstruct NIST processed engineering curves from original instrument channels.
Use the source-declared elastic fit window, no fitted alignment to the processed curve.
"""
import csv
import hashlib
import io
import json
import math
import pathlib
import statistics as st
import zipfile

ROOT=pathlib.Path("research-audit/nist-in718-tensile")
ARCHIVE_SHA="4463520633b4051993aa32f77adda79e6b53d1c721b064c8854e0c21486da979"

def regression(x,y):
    xm,ym=st.mean(x),st.mean(y)
    den=sum((a-xm)**2 for a in x)
    if den<=0: raise ValueError("Degenerate elastic fit")
    slope=sum((a-xm)*(b-ym) for a,b in zip(x,y))/den
    return slope,ym-slope*xm

def reconstruct(raw,processed,prop,name,d):
    lines=raw.decode("utf-8-sig").splitlines()
    if lines[13].split("\t")!=["Time","Axial Displacement","Axial Extensometer","Axial Force"] or lines[14].split("\t")!=["Sec","mm","mm","N"]:
        raise ValueError("Unrecognized raw channel schema")
    if lines[5].split("\t")!=["Specimen ID",name]:
        raise ValueError("Instrument specimen identity mismatch")
    for idx,label,value in [(7,"Specimen Width",d["processingWidthMm"]),(8,"Specimen Thickness",d["processingThicknessMm"])]:
        row=lines[idx].split("\t")
        if len(row)!=3 or row[0]!=label or row[2]!="mm" or abs(float(row[1])-value)>1e-9:
            raise ValueError("Instrument dimension mismatch")
    area=d["processingAreaMm2"]
    gauge=d["gaugeLengthMm"]
    if not math.isfinite(area) or area<=0 or gauge!=3: raise ValueError("Invalid verified geometry")
    rawrows=[]
    for line in lines[15:]:
        if not line.strip(): continue
        vals=list(map(float,line.split()))
        if len(vals)!=4 or not all(math.isfinite(v) for v in vals): raise ValueError("Invalid raw numeric record")
        if rawrows and vals[0]<=rawrows[-1][0]: raise ValueError("Nonincreasing instrument time")
        rawrows.append(vals)
    p=prop.decode("utf-8-sig").splitlines()
    def field(prefix,cast=float):
        matches=[r[len(prefix):].strip() for r in p if r.startswith(prefix)]
        if len(matches)!=1: raise ValueError("Missing or ambiguous processing field: "+prefix)
        v=cast(matches[0])
        if not math.isfinite(v): raise ValueError("Invalid processing field")
        return v
    start,end=field("Start Point ",int),field("End Point ",int)
    modulus=field("Fitting Line Slope (dimensional) ")
    intercept=field("Fitting Line Intercept (dimensional) ")
    if not 0<=start<end<=len(rawrows) or end-start<10 or modulus<=0: raise ValueError("Invalid source elastic fit")
    # Engineering stress uses the original reported rounded area.
    # Extensometer, not crosshead displacement, supplies strain.
    stress=[v[3]/area for v in rawrows]
    uncorrected=[v[2]/gauge for v in rawrows]
    ref_slope,ref_intercept=regression(uncorrected[start:end],stress[start:end])
    if ref_slope<=0: raise ValueError("Nonpositive independent elastic slope")
    published_shift=intercept/modulus
    independent_shift=ref_intercept/ref_slope
    observed=list(csv.reader(io.StringIO(processed.decode("utf-8-sig"))))
    if observed[0]!=["strain","stress","0.2_line","fittedline"]: raise ValueError("Unexpected processed header")
    obs=[r for r in observed[1:] if r and any(v.strip() for v in r)]
    # The published processed curves may omit a terminal instrument row.
    # Only allow exact-length or one-row-short *prefix* comparisons; never
    # search offsets, resample, or align by optimizing error.
    if len(rawrows)-len(obs) not in (0,1):
        raise ValueError(f"Instrument/processed row counts disagree: {len(rawrows)} vs {len(obs)}")
    if end>len(obs): raise ValueError("Elastic fit window extends beyond compared prefix")
    se,ee,ie=[],[],[]
    for i,r in enumerate(obs):
        if len(r) not in (2,3,4): raise ValueError("Invalid processed row")
        e,s=map(float,r[:2])
        if not all(math.isfinite(v) for v in (e,s)): raise ValueError("Invalid processed measurement")
        se.append(abs(stress[i]-s))
        ee.append(abs(uncorrected[i]+published_shift-e))
        ie.append(abs(uncorrected[i]+independent_shift-e))
    # Explicit tolerances for decimal export and source-fit comparison.
    # The processed values have six decimals; raw force has finite precision.
    stress_ok=max(se)<=.001
    strain_ok=max(ee)<=.000001
    fit_ok=abs(ref_slope-modulus)<=max(1,modulus*.00001) and abs(ref_intercept-intercept)<=.005
    independent_ok=max(ie)<=.000001
    return {"rows":len(obs),"instrumentRows":len(rawrows),"processedRows":len(obs),
            "uncomparedTerminalRows":len(rawrows)-len(obs),
            "terminalRawRecord":rawrows[-1] if len(rawrows)>len(obs) else None,
            "alignment":"fixed chronological prefix; no fitted index shift",
            "rawSha256":hashlib.sha256(raw).hexdigest(),
            "processedSha256":hashlib.sha256(processed).hexdigest(),
            "elasticWindow":{"startZeroBased":start,"endExclusive":end},
            "sourceModulusMPa":modulus,"independentModulusMPa":ref_slope,
            "sourceInterceptMPa":intercept,"independentInterceptMPa":ref_intercept,
            "sourceStrainCorrection":published_shift,"independentStrainCorrection":independent_shift,
            "maxStressDifferenceMPa":max(se),"stressRmseMPa":math.sqrt(st.mean(v*v for v in se)),
            "maxSourceCorrectedStrainDifference":max(ee),"maxIndependentStrainDifference":max(ie),
            "stressMatches":stress_ok,"sourceCorrectedStrainMatches":strain_ok,
            "independentElasticFitMatches":fit_ok,"independentStrainMatches":independent_ok,
            "status":"RECONSTRUCTED_WITHIN_TOLERANCE" if stress_ok and strain_ok and fit_ok and independent_ok else "RECONCILIATION_REQUIRED"}

def main():
    path=ROOT/"raw data.zip"
    if hashlib.sha256(path.read_bytes()).hexdigest()!=ARCHIVE_SHA: raise ValueError("Pinned raw archive changed")
    dims=json.loads((ROOT/"specimen-workbook-audit.json").read_text(encoding="utf-8"))["dimensionReconciliation"]
    results,blocked={},dict(dims["blockedDimensions"])
    with zipfile.ZipFile(path) as z:
        for name,d in dims["specimens"].items():
            base="raw data/"+name+"/"
            try:
                results[name]=reconstruct(z.read(base+"specimen.dat"),z.read(base+"StressStrain.txt"),z.read(base+"Prop.txt"),name,d)
            except (KeyError,ValueError,IndexError,UnicodeError) as exc:
                blocked[name]=str(exc)
    report={"scope":"RAW_TENSILE_RECONSTRUCTION_DIAGNOSTIC","productionActivationAuthorized":False,
            "archiveSha256":ARCHIVE_SHA,"matched":sum(v["status"]=="RECONSTRUCTED_WITHIN_TOLERANCE" for v in results.values()),
            "results":results,"blocked":blocked,
            "limitations":["Independent ordinary least squares on source-declared elastic window; no independent selection of that window.",
                           "Uses rounded source processing dimensions, not a silent correction to the measured areas.",
                           "At most one terminal raw row may be outside the processed prefix; its omission is reported, not treated as a measurement error or verified processing intent.",
                           "Reproduction of processed curves does not establish instrument calibration or independent-build validation."]}
    (ROOT/"raw-tensile-reconstruction.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report,indent=2))
if __name__=="__main__": main()
