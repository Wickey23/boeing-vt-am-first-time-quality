"""Tolerance sensitivity audit of original benchmark STL topology.
Diagnostic welding only: original source is never modified.
"""
import collections
import hashlib
import itertools
import json
import math
import pathlib
import struct

ROOT=pathlib.Path("research-audit/amb2022-01-geometry-template")
NAME="AMB2022-01-AMMT-PartCAD.STL"
SHA="d92f368a35952ff877624f3d15fb0e38c099e2528cfd96bf1d76a868a088e1f4"
TOLS=(1e-8,1e-7,1e-6,1e-5,1e-4)
def parse(raw):
    if len(raw)<84: raise ValueError("Short STL")
    n=struct.unpack_from("<I",raw,80)[0]
    if not 0<n<=40000 or len(raw)!=84+50*n: raise ValueError("Invalid STL layout")
    faces=[]
    for i in range(n):
        f=struct.unpack_from("<12fH",raw,84+i*50)
        face=tuple(tuple(f[j:j+3]) for j in (3,6,9))
        if not all(math.isfinite(v) for p in face for v in p): raise ValueError("Nonfinite vertex")
        faces.append(face)
    return faces
def audit(faces,tol):
    points=sorted(set(p for f in faces for p in f))
    bins=collections.defaultdict(list); reps=[]; ids={}; max_move=0; ambiguous=0
    # Deterministic nearest existing representative within Euclidean tolerance.
    # No transitive chaining or coordinate averaging.
    for p in points:
        key=tuple(math.floor(v/tol) for v in p)
        candidates=[]
        for delta in itertools.product((-1,0,1),repeat=3):
            for k in bins[tuple(a+b for a,b in zip(key,delta))]:
                d=math.dist(p,reps[k])
                if d<=tol: candidates.append((d,k))
        if candidates:
            ambiguous+=len(candidates)>1
            d,k=min(candidates);max_move=max(max_move,d)
        else:
            k=len(reps);reps.append(p);bins[key].append(k)
        ids[p]=k
    edges=collections.defaultdict(list); adjacency=collections.defaultdict(set)
    collapsed=0; zero_area=0; duplicates=0; seen=set(); volume=0
    for i,f in enumerate(faces):
        a,b,c=(ids[p] for p in f)
        if len({a,b,c})!=3:
            collapsed+=1;continue
        k=tuple(sorted((a,b,c)))
        duplicates+=k in seen;seen.add(k)
        pa,pb,pc=(reps[j] for j in (a,b,c))
        u=[pb[j]-pa[j] for j in range(3)];v=[pc[j]-pa[j] for j in range(3)]
        cross=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
        zero_area+=math.hypot(*cross)==0
        volume+=sum(pa[j]*cross[j] for j in range(3))/6
        for x,y in ((a,b),(b,c),(c,a)):
            edges[tuple(sorted((x,y)))].append((i,x<y))
    for members in edges.values():
        for (a,_),(b,_) in itertools.combinations(members,2):
            adjacency[a].add(b);adjacency[b].add(a)
    visited=set();components=[];component_details=[]
    for i in range(len(faces)):
        if i in visited: continue
        stack=[i];visited.add(i);n=0;members=[]
        while stack:
            j=stack.pop();n+=1;members.append(j)
            for k in adjacency[j]-visited:visited.add(k);stack.append(k)
        components.append(n)
        verts=[reps[ids[p]] for j in members for p in faces[j]]
        signed=0
        for j in members:
            a,b,c=(reps[ids[p]] for p in faces[j])
            signed+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6
        bounds=[[min(p[d] for p in verts),max(p[d] for p in verts)] for d in range(3)]
        component_details.append({"sourceTriangleIndices":sorted(members),"triangles":n,"boundsSourceUnits":bounds,"signedVolumeSourceUnitsCubed":signed,"orientationSign":"negative" if signed<0 else "positive" if signed>0 else "zero"})
    boundary=sum(len(m)==1 for m in edges.values())
    nonmanifold=sum(len(m)>2 for m in edges.values())
    inconsistent=sum(len(m)==2 and m[0][1]==m[1][1] for m in edges.values())
    return {"toleranceSourceUnits":tol,"originalUniqueVertices":len(points),"representativeVertices":len(reps),
            "maxVertexMovementSourceUnits":max_move,"ambiguousRepresentativeChoices":ambiguous,
            "collapsedTriangles":collapsed,"zeroAreaTriangles":zero_area,"duplicateTriangles":duplicates,
            "boundaryEdges":boundary,"nonmanifoldEdges":nonmanifold,"inconsistentOrientedEdges":inconsistent,
            "faceComponents":sorted(components,reverse=True),"componentDetails":sorted(component_details,key=lambda c:(-c["triangles"],c["sourceTriangleIndices"][0])),"signedVolumeSourceUnitsCubed":volume,
            "edgeTopologyConsistent":not any((boundary,nonmanifold,inconsistent,collapsed,duplicates,zero_area,ambiguous))}
def main():
    raw=(ROOT/NAME).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=SHA: raise ValueError("Pinned geometry changed")
    faces=parse(raw)
    results=[audit(faces,t) for t in TOLS]
    report={"scope":"DIAGNOSTIC_WELD_TOLERANCE_SENSITIVITY","sourceSha256":SHA,"productionActivationAuthorized":False,
            "results":results,"limitations":["Diagnostic vertex grouping only; no repaired STL or approved geometry emitted.",
            "Edge consistency does not prove absence of self-intersection, valid vertex links, or correct physical dimensions.",
            "Tolerance sweep does not authorize selecting a tolerance to conceal real gaps; physical registration and topology review required."]}
    (ROOT/"topology-tolerance-audit.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps({**report,"results":[{**r,"componentDetails":[{k:v for k,v in c.items() if k!="sourceTriangleIndices"} for c in r["componentDetails"]]} for r in results]},indent=2))
if __name__=="__main__":main()
