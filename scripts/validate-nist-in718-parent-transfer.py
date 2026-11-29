"""Stricter same-build transfer: hold out both grips of a fatigue parent.
No confidence intervals from treating correlated mini specimens as independent.
"""
import hashlib
import json
import pathlib
import statistics as st
import math
ROOT=pathlib.Path("research-audit/nist-in718-tensile")
def run(root):
    evidence=json.loads((root/"reproduced-tensile-evidence.json").read_text(encoding="utf-8"))
    if evidence["scope"]!="REPRODUCED_TENSILE_EVIDENCE_AND_GROUP_TRANSFER" or evidence["productionActivationAuthorized"] is not False:
        raise ValueError("Unexpected evidence scope")
    for name,digest in evidence["sourceFingerprints"].items():
        if hashlib.sha256((root/name).read_bytes()).hexdigest()!=digest: raise ValueError("Source changed: "+name)
    fits={name:r["hardeningFit"] for name,r in evidence["specimens"].items() if r["hardeningFit"] is not None}
    grid=[i/1000 for i in range(5,31)]
    def parent(name): return "_".join(name.split("_")[:2])
    def condition(name): return name.split("_")[0]
    def params(names):
        # Equal parent weight regardless of the count of available mini specimens.
        parents=sorted(set(parent(n) for n in names))
        p=[]
        for g in parents:
            v=[fits[n] for n in names if parent(n)==g]
            p.append((st.mean(x["extrapolatedInterceptMPa"] for x in v),st.mean(x["hardeningSlopeMPa"] for x in v)))
        return st.mean(v[0] for v in p),st.mean(v[1] for v in p)
    def rmse(name,model):
        y,h=model
        obs=fits[name]["sampledTrueStressMPa"]
        if len(obs)!=len(grid): raise ValueError("Unexpected strain grid")
        return math.sqrt(st.mean((s-y-h*x)**2 for x,s in zip(grid,obs)))
    folds=[]
    blocked=[]
    for p in sorted(set(parent(n) for n in fits)):
        test=sorted(n for n in fits if parent(n)==p)
        same=sorted(n for n in fits if parent(n)!=p and condition(n)==condition(p))
        pooled=sorted(n for n in fits if parent(n)!=p)
        if not same:
            blocked.append({"heldOutParent":p,"specimens":test,"reason":"No other fatigue parent in this manufacturing condition."})
            continue
        a,b=params(same),params(pooled)
        folds.append({"heldOutParent":p,"test":test,"sameConditionTrainingParents":sorted(set(parent(n) for n in same)),
                      "pooledTrainingParents":sorted(set(parent(n) for n in pooled)),
                      "sameConditionRmseMPa":st.mean(rmse(n,a) for n in test),"pooledRmseMPa":st.mean(rmse(n,b) for n in test)})
    return {"scope":"SAME_BUILD_FATIGUE_PARENT_HOLDOUT","productionActivationAuthorized":False,
            "sourceFingerprints":evidence["sourceFingerprints"],"folds":folds,"blocked":blocked,
            "evaluatedSpecimens":sum(len(f["test"]) for f in folds),
            "parentMeanRmseMPa":{k:st.mean(f[k] for f in folds) for k in ["sameConditionRmseMPa","pooledRmseMPa"]} if folds else None,
            "limitations":["Parent identity inferred from documented specimen naming convention; both grip sections held out together.",
                           "Parent-balanced averages, not independent-build validation or uncertainty coverage.",
                           "Conditions lacking a second parent have no same-condition transfer evidence; no generic alloy card."]}
if __name__=="__main__":
    report=run(ROOT)
    (ROOT/"fatigue-parent-holdout.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report,indent=2))
