"""Cross-runtime STEP import checks. Native OCCT is a separate build, not a different CAD kernel."""
import hashlib
import json
import math
from pathlib import Path
from importlib.metadata import version
from OCP.STEPControl import STEPControl_Reader
from OCP.IFSelect import IFSelect_RetDone
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.BRepBndLib import BRepBndLib
from OCP.Bnd import Bnd_Box
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_SOLID

root = Path("precision-qualification")
report = json.loads((root / "report.json").read_text())
expected = {
    "clipped-half-intersection": (8/3, [0,-1,-1,1,1,1]),
    "clipped-quarter-intersection": (4/3, [0,-1,0,1,1,1]),
    "clipped-half-union": (9*math.pi-8/3, [-1,-1,-3,3,1,3]),
    "unequal-crossing-intersection": (12.160319905383187, [-2,-1,-1,2,1,1]),
    "unequal-crossing-hole": (32*math.pi-12.160319905383187, [-2,-2,-4,2,2,4]),
    "crossing-cylinder-intersection": (16/3, [-1,-1,-1,1,1,1]),
    "crossing-cylinder-union": (12*math.pi-16/3, [-3,-1,-3,3,1,3]),
    "parallel-cylinder-lens": (4*(8*math.pi/3-2*math.sqrt(3)), [0,-math.sqrt(3),0,2,math.sqrt(3),4]),
    "parallel-cylinder-union": (32*math.pi-4*(8*math.pi/3-2*math.sqrt(3)), [-2,-2,0,4,2,4]),
    "oblique-coaxial-cut": (12*math.pi, [-1.6,-2,-1.2,4,2,4.4]),
    "oblique-coaxial-union": (14*math.pi, [-1.6,-2,-1.2,3.8,2,4.6]),
    "oriented-x-intersection": (16*(math.sqrt(2)-1), [-1,-1,-1,1,1,1]),
    "oriented-xyz-union": (1000, [-5,-5,-5,5,5,5]),
    "rotated-box-intersection": (16*(math.sqrt(2)-1), [-1,-1,0,1,1,2]),
    "mixed-through-hole": (400-16*math.pi, [-5,-5,0,5,5,4]),
    "mixed-boss": (400+8*math.pi, [-5,-5,0,5,5,6]),
    "mixed-intersection": (8*math.pi, [2,-1,-2,4,3,2]),
    "mixed-two-holes": (400-8*math.pi, [-5,-5,0,5,5,4]),
    "coaxial-subtract": (12*math.pi, [-2,-2,0,2,2,4]),
    "coaxial-x-union": (14*math.pi, [0,-2,-2,5,2,2]),
    "coaxial-y-intersect": (3*math.pi, [-1,1,-1,1,4,1]),
    "boolean-chain": (7, [1,0,0,2,3,3]),
    "boolean-union": (15, [0,0,0,3,3,3]),
    "boolean-subtract": (7, [0,0,0,2,2,2]),
    "boolean-intersect": (1, [1,1,1,2,2,2]),
    "box": (9600, [-20,-15,0,20,15,8]),
    "cylinder": (math.pi*15**2*8, [-15,-15,0,15,15,8]),
    "through-hole": (9600-math.pi*4**2*8, [-20,-15,0,20,15,8]),
    "blind-pocket": (9600-math.pi*4**2*3, [-20,-15,0,20,15,8]),
    "boss": (9600+math.pi*4**2*3, [-20,-15,0,20,15,11]),
    "mirror": (9600-2*math.pi*2**2*8, [-20,-15,0,20,15,8]),
    "combined": (9600-2*math.pi*2**2*8+math.pi*3**2*3, [-20,-15,0,20,15,11]),
}
assert len(report["fixtures"]) == len(expected)
assert {f["name"] for f in report["fixtures"]} == set(expected)
results = []
for fixture in report["fixtures"]:
    name = fixture["name"]
    path = root / (name + ".step")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    assert digest == fixture["stepSha256"], name + ": file hash mismatch"
    reader = STEPControl_Reader()
    assert reader.ReadFile(str(path)) == IFSelect_RetDone, name + ": STEP read failed"
    assert reader.TransferRoots() > 0, name + ": no transferable roots"
    shape = reader.OneShape()
    assert not shape.IsNull() and BRepCheck_Analyzer(shape).IsValid(), name + ": invalid B-rep"
    solids = TopExp_Explorer(shape, TopAbs_SOLID)
    count = 0
    while solids.More():
        count += 1
        solids.Next()
    assert count == 1, name + ": solid count mismatch"
    props = GProp_GProps()
    BRepGProp.VolumeProperties_s(shape, props)
    volume = props.Mass()
    nominal, bounds_expected = expected[name]
    relative = abs(volume-nominal)/nominal
    assert math.isfinite(volume) and volume > 0 and relative <= 1e-5, name + ": volume mismatch"
    box = Bnd_Box()
    BRepBndLib.AddOptimal_s(shape, box, False, False)
    bounds = list(box.Get())
    assert all(math.isfinite(x) and abs(x-y)<=1e-4 for x,y in zip(bounds,bounds_expected)), name + ": bounds mismatch"
    results.append({"name":name,"stepSha256":digest,"validBrep":True,"solidCount":count,"volumeMm3":volume,"relativeVolumeError":relative,"boundsMm":bounds})
    print(name, "native OCCT import passed", flush=True)
(root / "native-import-report.json").write_text(json.dumps({"runtime":"cadquery-ocp "+version("cadquery-ocp"),"sameKernelFamily":True,"fixtures":results},indent=2))
