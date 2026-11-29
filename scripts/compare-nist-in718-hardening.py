"""Compare hardening curve families using the same locked strain grid and folds.
No constitutive deployment: diagnostic curves only, no extrapolation.
"""
import json
import math
import pathlib
import statistics as st

ROOT=pathlib.Path("research-audit/nist-in718-tensile")
KNOT=.015
def fit_linear(xs,ys):
    x,y=st.mean(xs),st.mean(ys)
    h=sum((a-x)*(b-y) for a,b in zip(xs,ys))/sum((a-x)**2 for a in xs)
    return y-h*x,h

def piecewise_fit(xs,ys):
    # Continuous hinge regression with fixed, predeclared knot.
    # Solve normal equations by pivoted elimination (3 unknowns).
    a=[[1,x,max(0,x-KNOT)] for x in xs]
    m=[[sum(r[i]*r[j] for r in a) for j in range(3)]+[sum(r[i]*y for r,y in zip(a,ys))] for i in range(3)]
    for i in range(3):
        p=max(range(i,3),key=lambda j:abs(m[j][i]))
        m[i],m[p]=m[p],m[i]
        if abs(m[i][i])<1e-14: raise ValueError("Singular hinge regression")
        d=m[i][i]
        m[i]=[v/d for v in m[i]]
        for j in range(3):
            if j!=i:
                d=m[j][i]
                m[j]=[v-d*w for v,w in zip(m[j],m[i])]
    y,h,k=[r[-1] for r in m]
    # Shape guard: positive slopes, no artificial softening.
    if h<0 or h+k<0: return None
    return y,h,k

def rmse(y,p): return math.sqrt(st.mean((a-b)**2 for a,b in zip(y,p)))

def compare(report):
    xs=report["plasticStrainGrid"]
    if xs!=[i/1000 for i in range(5,31)]: raise ValueError("Unexpected strain grid")
    accepted=report["accepted"]
    folds=[]
    for fold in report["holdouts"]:
        name=fold["heldOut"]
        training=fold["training"]
        if name in training or len(set(training))!=len(training) or any(accepted[n]["group"]!=fold["group"] for n in [name,*training]):
            raise ValueError("Invalid held-out partition")
        y=accepted[name]["sampledTrueStressMPa"]
        train=[st.mean(accepted[n]["sampledTrueStressMPa"][i] for n in training) for i in range(len(xs))]
        a,b=fit_linear(xs,train)
        linear=[a+b*x for x in xs]
        hinge=piecewise_fit(xs,train)
        prediction=[hinge[0]+hinge[1]*x+hinge[2]*max(0,x-KNOT) for x in xs] if hinge else linear
        linear_error=rmse(y,linear)
        if abs(linear_error-fold["linearRmseMPa"])>1e-7: raise ValueError("Baseline fold mismatch")
        folds.append({"group":fold["group"],"heldOut":name,"training":training,
                      "constantRmseMPa":fold["constantRmseMPa"],"linearRmseMPa":linear_error,
                      "hingePolicyRmseMPa":rmse(y,prediction),"usedHinge":hinge is not None,
                      "hingeSlopesMPa":[hinge[1],hinge[1]+hinge[2]] if hinge else None})
    if not folds: raise ValueError("No matched specimen folds")
    def summarize(rows):
        return {"folds":len(rows),"hingeUsed":sum(r["usedHinge"] for r in rows),
                **{k:st.mean(r[k] for r in rows) for k in ["constantRmseMPa","linearRmseMPa","hingePolicyRmseMPa"]},
                "hingeImprovedFolds":sum(r["hingePolicyRmseMPa"]<r["linearRmseMPa"] for r in rows)}
    return {"scope":"WITHIN_BUILD_HARDENING_MODEL_COMPARISON","productionActivationAuthorized":False,
            "sourceFingerprints":report["sourceFingerprints"],"fixedKnotPlasticStrain":KNOT,
            "excluded":report["excluded"],"overall":summarize(folds),
            "groups":{g:summarize([r for r in folds if r["group"]==g]) for g in sorted(set(r["group"] for r in folds))},
            "folds":folds,"limitations":["Fixed 0.015 hinge knot; positive slopes required, otherwise linear fallback. No tuning on held-out curves.",
            "Same 0.005–0.030 plastic strain grid and same-build specimen folds; no extrapolation or independent-build claim.",
            "Exploratory model comparison only; does not authorize a piecewise J2 model or alloy card."]}
if __name__=="__main__":
    result=compare(json.loads((ROOT/"hardening-diagnostic.json").read_text(encoding="utf-8")))
    (ROOT/"hardening-model-comparison.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
    print(json.dumps(result,indent=2))
