"""Consolidate traceable NIST specimen evidence and assess group transfer.
No material card: fitted coefficients are descriptive, same-build only.
"""
import hashlib
import json
import math
import pathlib
import statistics as st

ROOT=pathlib.Path("research-audit/nist-in718-tensile")
def run(root):
    f=json.loads((root/"hardening-diagnostic.json").read_text(encoding="utf-8"))
    d=json.loads((root/"specimen-workbook-audit.json").read_text(encoding="utf-8"))
    r=json.loads((root/"raw-tensile-reconstruction.json").read_text(encoding="utf-8"))
    for name,sha in f["sourceFingerprints"].items():
        if hashlib.sha256((root/name).read_bytes()).hexdigest()!=sha:
            raise ValueError("Source fingerprint mismatch: "+name)
    if r["archiveSha256"]!=f["sourceFingerprints"]["raw data.zip"] or d["sourceSha256"]!=f["sourceFingerprints"]["specimen list for mini tensile testing of LM IN718.xlsx"]:
        raise ValueError("Evidence source mismatch")
    dims=d["dimensionReconciliation"]["specimens"]
    ids=set(f["accepted"])|set(f["excluded"])
    if set(dims)!=ids or set(r["results"])!=ids or r["blocked"]:
        raise ValueError("Incomplete specimen verification coverage")
    rows={}
    for name in sorted(ids):
        a=r["results"][name]
        if a["status"]!="RECONSTRUCTED_WITHIN_TOLERANCE" or not all(a[k] for k in ["stressMatches","sourceCorrectedStrainMatches","independentElasticFitMatches","independentStrainMatches"]):
            raise ValueError("Unverified original curve: "+name)
        fit=f["accepted"].get(name)
        rows[name]={"dimensions":dims[name],"reconstruction":a,"hardeningFit":fit,"exclusion":f["excluded"].get(name)}
    xs=f["plasticStrainGrid"]
    fits=f["accepted"]
    groups=sorted(set(v["group"] for v in fits.values()))
    def error(obs,y,h):
        return math.sqrt(st.mean((s-y-h*x)**2 for x,s in zip(xs,obs)))
    def params(names):
        return st.mean(fits[n]["extrapolatedInterceptMPa"] for n in names),st.mean(fits[n]["hardeningSlopeMPa"] for n in names)
    transfers=[]
    # Hold out an entire specimen-location group. Compare transfer from other
    # locations in the same condition against pooling all other conditions.
    # These remain correlated within one build and do not establish uncertainty
    # or validate the material model.
    for g in groups:
        test=sorted(n for n in fits if fits[n]["group"]==g)
        same=sorted(n for n in fits if fits[n]["group"]!=g and fits[n]["group"].split("_")[0]==g.split("_")[0])
        pooled=sorted(n for n in fits if fits[n]["group"]!=g)
        if not same or not pooled: continue
        a,b=params(same)
        c,e=params(pooled)
        for n in test:
            obs=fits[n]["sampledTrueStressMPa"]
            transfers.append({"group":g,"heldOut":n,"sameConditionTraining":same,"pooledTraining":pooled,
                              "sameConditionRmseMPa":error(obs,a,b),"pooledRmseMPa":error(obs,c,e)})
    def summarize(v):
        return {"specimens":len(v),"sameConditionRmseMPa":st.mean(t["sameConditionRmseMPa"] for t in v),
                "pooledRmseMPa":st.mean(t["pooledRmseMPa"] for t in v)}
    return {"scope":"REPRODUCED_TENSILE_EVIDENCE_AND_GROUP_TRANSFER","productionActivationAuthorized":False,
            "sourceFingerprints":f["sourceFingerprints"],"specimens":rows,"verifiedCurves":len(rows),
            "acceptedFits":len(fits),"comparedMeasurementRows":sum(v["rows"] for v in r["results"].values()),
            "transferOverall":summarize(transfers),"transferGroups":{g:summarize([t for t in transfers if t["group"]==g]) for g in groups},
            "transferFolds":transfers,
            "limitations":["Same-build group holdout, not independent-build validation. Shared fatigue parent specimens may create correlation.",
                           "Transfer uses mean specimen fit parameters, not a statistically qualified population model.",
                           "No temperature-dependent hardening, instantaneous CTE, or qualified initial yield available; no material card."]}
if __name__=="__main__":
    result=run(ROOT)
    (ROOT/"reproduced-tensile-evidence.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
    print(json.dumps({k:v for k,v in result.items() if k not in ["specimens","transferFolds"]},indent=2))
