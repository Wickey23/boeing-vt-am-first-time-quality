"use client";
import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {readCadDocument,cadPartFileName} from "@/lib/native-cad-part";
import {DRAWING_HANDOFF,readDrawingSource,drawingSheet,type DrawingSource} from "@/lib/cad-drawing";
export default function CadDrawingStudio(){
 const [source,setSource]=useState<DrawingSource|null>(null),[author,setAuthor]=useState(""),[notes,setNotes]=useState(""),[error,setError]=useState("");
 useEffect(()=>{try{const raw=sessionStorage.getItem(DRAWING_HANDOFF);if(raw)setSource(readDrawingSource(JSON.parse(raw)));}catch(e){setError(e instanceof Error?e.message:"Drawing source unavailable.");}},[]);
 const result=useMemo(()=>{if(!source)return null;try{return {sheet:drawingSheet(source,author,notes),error:""};}catch(e){return {sheet:null,error:e instanceof Error?e.message:"Drawing generation failed."};}},[source,author,notes]);
 const sheet=result?.sheet;
 function download(){if(!sheet||!source)return;const url=URL.createObjectURL(new Blob([sheet.svg],{type:"image/svg+xml"}));const a=document.createElement("a");a.href=url;a.download=cadPartFileName(source.part).replace(/\.stl$/,"-rev-"+source.revision+".svg");a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <main className="cadMultiStudio cadDrawingStudio">
  <header className="cadMultiHeader"><div><Link href="/cad">← Part Studio</Link><h1>Drawing Studio</h1><p>Revision-linked preliminary engineering sheets</p></div><div><label>Open editable CAD JSON <input type="file" accept=".json,application/json" onChange={async e=>{const f=e.target.files?.[0];e.target.value="";if(!f)return;try{if(f.size>1024*1024)throw Error("CAD document exceeds 1 MB.");const d=readCadDocument(JSON.parse(await f.text()));setSource(readDrawingSource({schema:1,part:d.history[d.index],revision:d.index+1}));setError("");}catch(e){setError(e instanceof Error?e.message:"Open failed.");}}}/></label><button type="button" disabled={!sheet} onClick={download}>Export drawing SVG</button><button type="button" disabled={!sheet} onClick={()=>window.print()}>Print drawing</button></div></header>
  <div className="cadMultiBody"><aside aria-label="Drawing properties"><h2>Sheet properties</h2><p>A4 landscape · third-angle arrangement</p><label>Prepared by<input value={author} maxLength={60} onChange={e=>setAuthor(e.target.value)}/></label><label>Drawing note<input value={notes} maxLength={100} onChange={e=>setNotes(e.target.value)}/></label>{source&&<p>Source: {source.part.name} · revision {source.revision}</p>}{sheet&&<p>Scale 1:{sheet.scale} · {sheet.geometry.holes.length} through-holes</p>}<p>Read-only source snapshot. Return to Part Studio to edit and regenerate the drawing from a new revision.</p></aside>
   <section aria-label="Engineering drawing sheet">{sheet?<img className="cadDrawingSheet" alt="Dimensioned top, front and right engineering drawing views" src={"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(sheet.svg)}/>:<p>{result?.error??"Open an editable CAD document or create a drawing from a verified committed Part Studio revision."}</p>}</section></div>
  {error&&<p role="alert">{error}</p>}
  {sheet&&<section className="cadDrawingSchedule" aria-label="Drawing hole schedule"><h2>Through-hole schedule (mm)</h2><table><thead><tr><th>ID</th><th>X</th><th>Y</th><th>Diameter</th></tr></thead><tbody>{sheet.geometry.holes.map(h=><tr key={h.id}><td>{h.id}</td><td>{h.xMm}</td><td>{h.yMm}</td><td>{h.diameterMm}</td></tr>)}</tbody></table></section>}
  <footer>Preliminary nominal drawing only. No tolerance, GD&amp;T, material specification, manufacturing approval or release certification.</footer>
 </main>;
}
