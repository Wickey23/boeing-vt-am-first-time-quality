"""Pinned benchmark CAD and challenge template inspection; no fitted transforms."""
import pathlib, hashlib, json, csv, struct, math, collections
ROOT=pathlib.Path("research-audit/amb2022-01-geometry-template")
MEASURE=pathlib.Path("research-audit/amb2022-01-residual-strain")
STL="AMB2022-01-AMMT-PartCAD.STL"
TEMPLATE="CHAL-AMB2022-01-RS submission template.csv"
HASHES={STL:"d92f368a35952ff877624f3d15fb0e38c099e2528cfd96bf1d76a868a088e1f4",
        TEMPLATE:"32fd9dff8cb3646cd1c9eb32e90df46984593ff6a654b8bc8ade0ce3e412faee"}
def pinned(root,name):
    raw=(root/name).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=HASHES[name]: raise ValueError("Pinned source changed: "+name)
    return raw
def geometry(raw):
    if len(raw)<84: raise ValueError("Short binary STL")
    count=struct.unpack_from("<I",raw,80)[0]
    if not 0<count<=40000 or len(raw)!=84+50*count: raise ValueError("Unexpected binary STL layout")
    points=[]; volume=0; edges=collections.Counter(); degenerate=0
    for i in range(count):
        values=struct.unpack_from("<12fH",raw,84+50*i)
        a,b,c=(tuple(values[j:j+3]) for j in (3,6,9))
        if not all(math.isfinite(v) for p in (a,b,c) for v in p): raise ValueError("Nonfinite vertex")
        points.extend((a,b,c))
        u=[b[j]-a[j] for j in range(3)];v=[c[j]-a[j] for j in range(3)]
        cross=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
        if math.hypot(*cross)==0: degenerate+=1
        volume+=sum(a[j]*cross[j] for j in range(3))/6
        for p,q in ((a,b),(b,c),(c,a)): edges[tuple(sorted((p,q)))]+=1
    bounds=[[min(p[j] for p in points),max(p[j] for p in points)] for j in range(3)]
    return {"triangles":count,"boundsInSourceUnits":bounds,"extentInSourceUnits":[b-a for a,b in bounds],
            "signedVolumeInSourceUnitsCubed":volume,"degenerateTriangles":degenerate,
            "exactCoordinateBoundaryEdges":sum(n==1 for n in edges.values()),
            "exactCoordinateNonmanifoldEdges":sum(n>2 for n in edges.values()),
            "limitations":["Exact vertex equality only, no topology welding or orientation repair.","No coordinate transform or CAD unit inferred from bounding box."]}
def template(raw,measure):
    rows=list(csv.reader(raw.decode("utf-8-sig").splitlines()))
    if not rows: raise ValueError("Empty template")
    counts=collections.Counter(); keyed={}; examples={}; skipped=[]
    for i,row in enumerate(rows,1):
        try:
            if len(row)<3: raise ValueError()
            xyz=tuple(map(float,row[:3]))
            if not all(math.isfinite(v) for v in xyz): raise ValueError()
        except ValueError:
            skipped.append({"line":i,"cells":row});continue
        if xyz in keyed: raise ValueError("Duplicate template coordinates")
        marker=tuple(row[3:])
        counts[marker]+=1
        keyed[xyz]={"line":i,"markers":marker}
        examples.setdefault(marker,{"line":i,"cells":row})
    measured={(r["xMm"],r["yMm"],r["zMm"]) for r in measure["records"]}
    if not keyed: raise ValueError("No numeric template coordinates")
    return {"totalRows":len(rows),"nonnumericRows":skipped,"numericCoordinateRows":len(keyed),
            "uniqueCoordinateMatches":len(measured&set(keyed)),"measurementOnly":[list(p) for p in sorted(measured-set(keyed))],
            "templateOnly":[list(p) for p in sorted(set(keyed)-measured)],
            "markerPatterns":[{"literalCells":list(k),"count":v,"example":examples[k]} for k,v in counts.items()],
            "coordinateBoundsMm":[[min(p[j] for p in keyed),max(p[j] for p in keyed)] for j in range(3)],
            "rows":[{"xyzMm":p,**v} for p,v in keyed.items()],
            "limitations":["Exact coordinate identity only. Marker strings preserved without interpreting inclusion/exclusion; no coordinate interpolation."]}
def main():
    m=json.loads((MEASURE/"verified-measurements.json").read_text(encoding="utf-8"))
    if m["scope"]!="VERIFIED_RESIDUAL_ELASTIC_STRAIN_MEASUREMENTS_ONLY" or m["count"]!=2248 or m["sourceSha256"]["xlsx"]!="d4620d156cc3c3cc89aa82928d6e10cb58892650ca4b0026e44e5e41fd7a63da": raise ValueError("Unexpected measurement evidence")
    g=geometry(pinned(ROOT,STL));t=template(pinned(ROOT,TEMPLATE),m)
    report={"scope":"PINNED_CAD_TEMPLATE_COORDINATE_INVENTORY","productionActivationAuthorized":False,
            "sourceHashes":HASHES,"geometry":g,"template":t,
            "comparisonBlocked":True,"blockers":["Explicit template marker semantics and coordinate frame must be reviewed against NIST Section 4.2.1 and Figure 25.",
            "Volume-average diffraction operator and compatible full-part thermal mechanical history absent."]}
    (ROOT/"coordinate-inventory.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps({**report,"template":{k:v for k,v in t.items() if k!="rows"}},indent=2))
if __name__=="__main__": main()
