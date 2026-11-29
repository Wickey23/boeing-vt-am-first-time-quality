"""Discover and acquire AM Bench bridge CAD and RS submission-template files.
Use authoritative NERDm component metadata rather than guessed filenames.
No geometry registration or exclusion interpretation until source review.
"""
import hashlib
import json
import pathlib
import re
import urllib.request
import urllib.parse

ROOT=pathlib.Path("research-audit/amb2022-01-geometry-template")
DOI="10.18434/mds2-2607"
def fetch(url,limit):
    p=urllib.parse.urlsplit(url)
    if p.scheme!="https" or p.hostname!="data.nist.gov":
        raise ValueError("Unapproved source host")
    req=urllib.request.Request(url,headers={"User-Agent":"ORIENTAI-research-source-audit/1.0"})
    with urllib.request.urlopen(req,timeout=90) as response:
        if urllib.parse.urlsplit(response.geturl()).hostname!="data.nist.gov":
            raise ValueError("Unexpected source redirect")
        data=response.read(limit+1)
    if not data or len(data)>limit: raise ValueError("Empty or oversized response")
    return data
def main():
    ROOT.mkdir(parents=True,exist_ok=True)
    report={"scope":"BRIDGE_CAD_AND_RS_TEMPLATE_SOURCE_AUDIT","productionActivationAuthorized":False,
            "doi":DOI,"status":"INCOMPLETE","candidates":[],"files":{},"blockers":[]}
    try:
        urls=["https://data.nist.gov/rmm/records/mds2-2607",
              "https://data.nist.gov/rmm/records/"+urllib.parse.quote("ark:/88434/mds2-2607",safe=""),
              "https://data.nist.gov/rmm/records?"+urllib.parse.urlencode({"@id":"ark:/88434/mds2-2607"})]
        record=None
        for url in urls:
            try:
                raw=fetch(url,20_000_000)
                doc=json.loads(raw)
                candidates=doc if isinstance(doc,list) else [doc]
                if isinstance(doc,dict) and isinstance(doc.get("ResultData"),list): candidates=doc["ResultData"]
                matches=[d for d in candidates if isinstance(d,dict) and "mds2-2607" in str(d.get("@id","")) and isinstance(d.get("components"),list)]
                if len(matches)!=1: raise ValueError("Expected one matching record with components")
                record=matches[0]
                (ROOT/"metadata.json").write_bytes(raw)
                report["metadataUrl"]=url
                report["metadataSha256"]=hashlib.sha256(raw).hexdigest()
                break
            except (ValueError,OSError) as exc:
                report["blockers"].append(url+": "+str(exc))
        if record is None: raise ValueError("No authoritative component metadata acquired")
        for c in record["components"]:
            path=c.get("filepath","")
            if not isinstance(path,str): continue
            low=path.lower()
            if "cad_geometry/" not in low and "challengesubmissiontemplates/" not in low: continue
            report["candidates"].append({"path":path,"downloadURL":c.get("downloadURL"),"checksum":c.get("checksum"),"size":c.get("size")})
        if not report["candidates"]: raise ValueError("No CAD or template components")
        for c in report["candidates"]:
            path=c["path"]; low=path.lower()
            is_cad="cad_geometry/" in low and low.endswith((".stl",".step",".stp"))
            is_rs="challengesubmissiontemplates/" in low and bool(re.search(r"(^|[-_ /])rs([._ /-]|$)|residual",low))
            if not(is_cad or is_rs): continue
            url=c["downloadURL"]; checksum=c["checksum"]
            expected=checksum.get("hash") if isinstance(checksum,dict) else None
            if not isinstance(url,str) or not isinstance(expected,str) or not re.fullmatch(r"[a-fA-F0-9]{64}",expected):
                report["blockers"].append("Missing published SHA-256 or download URL: "+path);continue
            if len(report["files"])>=20: raise ValueError("Selected file count exceeds bound")
            name=pathlib.PurePosixPath(path).name
            if name in report["files"]: raise ValueError("Duplicate selected basename")
            data=fetch(url,30_000_000)
            digest=hashlib.sha256(data).hexdigest()
            if digest!=expected.lower(): raise ValueError("Publisher checksum mismatch: "+path)
            (ROOT/name).write_bytes(data)
            report["files"][name]={"path":path,"sha256":digest,"bytes":len(data),"publisherChecksumMatched":True}
        report["status"]="SOURCE_INVENTORY_REVIEW_REQUIRED"
        report["blockers"].append("Confirm individual bridge CAD and exact RS template selection, geometry coordinates and mask semantics before comparison.")
    finally:
        (ROOT/"audit.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
        print(json.dumps(report,indent=2))
if __name__=="__main__":main()
