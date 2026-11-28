"""Inventory pinned NIST tensile specimen workbook, without guessing joins."""
import hashlib
import importlib.util
import json
import pathlib
import re

ROOT=pathlib.Path("research-audit/nist-in718-tensile")
FILENAME="specimen list for mini tensile testing of LM IN718.xlsx"
EXPECTED="08e13213107f232dbbe508293535d40931e5fe4904423cd5d73b72ae57497c2a"
# Reuse the bounded standard-library workbook reader; no formula evaluation.
spec=importlib.util.spec_from_file_location("workbook_reader",pathlib.Path(__file__).with_name("audit-bam-in718.py"))
reader=importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)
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
    return {"scope":"PINNED_SPECIMEN_WORKBOOK_LITERAL_ID_AUDIT","productionActivationAuthorized":False,
            "sourceSha256":observed,"expectedSpecimens":len(expected),
            "literalIdMatches":sum(bool(v) for v in occurrences.values()),
            "uniqueLiteralIdMatches":sum(len(v)==1 for v in occurrences.values()),
            "missingIds":[k for k,v in occurrences.items() if not v],
            "ambiguousIds":[k for k,v in occurrences.items() if len(v)>1],
            "occurrences":occurrences,"sheets":sheets,
            "limitations":["Only exact literal specimen IDs are matched; no positional join, normalization or inferred sample identities.",
                           "Workbook row and column semantics and any alternative naming scheme require separate review.",
                           "No constitutive parameters approved."]}
if __name__=="__main__":
    result=run(ROOT)
    (ROOT/"specimen-workbook-audit.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
    print(json.dumps({**result,"sheets":[{k:v for k,v in s.items() if k!="allRows"} for s in result["sheets"]]},indent=2))
