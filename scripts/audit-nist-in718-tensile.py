"""Acquire NIST mds2-3083 Paper2 tensile sources without assuming curve semantics."""
import hashlib
import json
import pathlib
import urllib.request
import urllib.parse
import zipfile

ROOT = pathlib.Path("research-audit/nist-in718-tensile")
BASE = "https://data.nist.gov/od/ds/mds2-3083/"
FILES = [
    "Paper2/paper2_readme.txt",
    "Paper2/Tensile data/specimen list for mini tensile testing of LM IN718.xlsx",
    "Paper2/Tensile data/modulus.txt",
    "Paper2/Tensile data/tensile.txt",
    "Paper2/Tensile data/ultimate.txt",
    "Paper2/Tensile data/strainultimate.txt",
    "Paper2/Tensile data/raw data.zip",
]
def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    report = {"dataset":"mds2-3083","doi":"10.18434/mds2-3083",
              "status":"ACQUISITION_INCOMPLETE","productionActivationAuthorized":False,
              "files":{}, "archiveMembers":[], "blockers":[]}
    try:
        for path in FILES:
            url = BASE + urllib.parse.quote(path, safe="")
            req = urllib.request.Request(url, headers={"User-Agent":"ORIENTAI-source-audit/1.0"})
            with urllib.request.urlopen(req, timeout=90) as response:
                data = response.read(100_000_001)
            if len(data)>100_000_000 or not data:
                raise ValueError("Empty or oversized source: " + path)
            if data.lstrip()[:100].lower().startswith((b"<!doctype html", b"<html")):
                raise ValueError("HTML received instead of source: " + path)
            filename = pathlib.PurePosixPath(path).name
            if filename.endswith((".zip",".xlsx")) and not data.startswith(b"PK"):
                raise ValueError("Invalid ZIP signature: " + filename)
            (ROOT / filename).write_bytes(data)
            item = {"url":url,"bytes":len(data),"observedSha256":hashlib.sha256(data).hexdigest(),
                    "publisherChecksumVerified":False}
            if filename.endswith(".txt"):
                item["preview"] = data.decode("utf-8-sig", errors="replace").splitlines()[:20]
            report["files"][filename] = item
        with zipfile.ZipFile(ROOT / "raw data.zip") as z:
            entries = z.infolist()
            if len(entries)>10000 or sum(e.file_size for e in entries)>300_000_000:
                raise ValueError("Archive exceeds inspection bounds")
            for entry in entries:
                if entry.is_dir():
                    continue
                item = {"path":entry.filename,"bytes":entry.file_size,"crc32":format(entry.CRC,"08x")}
                if entry.filename.lower().endswith((".txt",".csv",".dat")):
                    with z.open(entry) as f:
                        item["preview"] = f.read(4096).decode("utf-8-sig", errors="replace").splitlines()[:8]
                report["archiveMembers"].append(item)
        report["status"] = "SOURCE_BYTES_ACQUIRED_INVENTORY_ONLY"
        report["blockers"] = ["Publisher checksums not independently established; observed hashes are fingerprints only.",
                              "Specimen identities, dimensions, strain conventions, and fit windows require review.",
                              "No constitutive calibration or production activation authorized."]
    except Exception as exc:
        report["blockers"].append(str(exc))
        raise
    finally:
        (ROOT / "audit.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(json.dumps({**report,"archiveMembers":report["archiveMembers"][:20]}, indent=2))
if __name__ == "__main__":
    main()
