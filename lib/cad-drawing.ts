import {validateCadPart,type CadPart} from "./native-cad-part";
import {activeCadDefinition} from "./cad-feature-state";
import {expandCadPatterns} from "./cad-patterns";
import {verifiedCadExport} from "./cad-mesh-verification";
export type DrawingSource={schema:1;part:CadPart;revision:number};
export const DRAWING_HANDOFF="orientai-drawing-handoff-v1";
export function readDrawingSource(value:unknown):DrawingSource{
 const d=value as DrawingSource;
 if(!d||d.schema!==1||!Number.isSafeInteger(d.revision)||d.revision<1)throw Error("Invalid drawing source revision.");
 const part=validateCadPart(d.part);
 return {schema:1,part,revision:d.revision};
}
export function drawingGeometry(source:DrawingSource){
 const d=readDrawingSource(source),active=activeCadDefinition(d.part),p={...active,...expandCadPatterns(active)};
 if(!["rectangle","circle"].includes(p.profile)||p.corner&&p.corner.kind!=="none"||(p.surfaceFeatures??[]).length)throw Error("Drawing generation currently supports straight rectangular or circular extrusions with through-holes only.");
 verifiedCadExport(d.part);
 const holes=[...(p.holeDiameterMm>0?[{id:"center",xMm:0,yMm:0,diameterMm:p.holeDiameterMm}]:[]),...(p.holes??[])];
 return {name:p.name,revision:d.revision,profile:p.profile as "rectangle"|"circle",widthMm:p.profile==="circle"?p.diameterMm:p.widthMm,lengthMm:p.profile==="circle"?p.diameterMm:p.lengthMm,depthMm:p.depthMm,holes};
}
const esc=(v:unknown)=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]!));
const n=(v:number)=>Number(v.toFixed(5)).toString();
export function drawingSheet(source:DrawingSource,author="",notes=""){
 if(typeof author!=="string"||author.length>60||typeof notes!=="string"||notes.length>100)throw Error("Drawing text exceeds its limit.");
 const g=drawingGeometry(source),{widthMm:w,lengthMm:l,depthMm:h}=g;
 const scale=[1,2,5,10,20,50,100].find(x=>w/x<=100&&l/x<=44&&h/x<=35)!;
 const a=w/scale,b=l/scale,c=h/scale;
 const text=(x:number,y:number,t:string,size=3,anchor="start")=>'<text x="'+n(x)+'" y="'+n(y)+'" font-size="'+size+'" text-anchor="'+anchor+'" fill="#1b2935" stroke="none">'+esc(t)+'</text>';
 const line=(x1:number,y1:number,x2:number,y2:number,attrs="")=>'<line x1="'+n(x1)+'" y1="'+n(y1)+'" x2="'+n(x2)+'" y2="'+n(y2)+'" '+attrs+'/>';
 const rect=(x:number,y:number,w:number,h:number)=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'"/>';
 const circle=(x:number,y:number,r:number)=>'<circle cx="'+n(x)+'" cy="'+n(y)+'" r="'+n(r)+'"/>';
 const topX=76,topY=53,frontY=124,rightX=215;
 const shape=g.profile==="circle"?circle(topX,topY,a/2):rect(topX-a/2,topY-b/2,a,b);
 const topHoles=g.holes.map(q=>circle(topX+q.xMm/scale,topY-q.yMm/scale,q.diameterMm/(2*scale))).join("");
 const center=(x:number,y:number)=>line(x-1.5,y,x+1.5,y,'stroke-width=".16"')+line(x,y-1.5,x,y+1.5,'stroke-width=".16"');
 const dimH=(x1:number,x2:number,y:number,label:string)=>line(x1,y,x2,y,'stroke-width=".2" marker-start="url(#arrow)" marker-end="url(#arrow)"')+text((x1+x2)/2,y-1.5,label,3,"middle");
 const dimV=(x:number,y1:number,y2:number,label:string)=>line(x,y1,x,y2,'stroke-width=".2" marker-start="url(#arrow)" marker-end="url(#arrow)"')+text(x+2,(y1+y2)/2,label,3);
 let views=text(topX,23,"TOP (XY)",3.5,"middle")+shape+topHoles+g.holes.map(q=>center(topX+q.xMm/scale,topY-q.yMm/scale)).join("");
 const topDim=topY-b/2-5;
 views+=line(topX-a/2,topY-b/2,topX-a/2,topDim-1,'stroke-width=".15"')+line(topX+a/2,topY-b/2,topX+a/2,topDim-1,'stroke-width=".15"')+dimH(topX-a/2,topX+a/2,topDim,(g.profile==="circle"?"Ø ":"")+n(w));
 if(g.profile==="rectangle")views+=dimV(topX+a/2+6,topY-b/2,topY+b/2,n(l));
 views+=text(topX,100,"FRONT (XZ)",3.5,"middle")+rect(topX-a/2,frontY-c/2,a,c)+dimV(topX+a/2+6,frontY-c/2,frontY+c/2,n(h));
 views+=text(rightX,100,"RIGHT (YZ)",3.5,"middle")+rect(rightX-b/2,frontY-c/2,b,c);
 // Hidden lines from through-holes; projected along each view direction.
 for(const q of g.holes){
  for(const sign of [-1,1]){
   const fx=topX+(q.xMm+sign*q.diameterMm/2)/scale,rx=rightX+(q.yMm+sign*q.diameterMm/2)/scale;
   views+=line(fx,frontY-c/2,fx,frontY+c/2,'stroke-dasharray="1 .8" stroke-width=".15"')+line(rx,frontY-c/2,rx,frontY+c/2,'stroke-dasharray="1 .8" stroke-width=".15"');
  }
 }
 // Full hole schedule in metadata; show a compact table on sheet when it fits.
 const holeRows=g.holes.slice(0,8).map((q,i)=>text(162,38+i*5,(i+1)+". Ø "+n(q.diameterMm)+" | X "+n(q.xMm)+" | Y "+n(q.yMm),2.8)).join("");
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 297 210" role="img" aria-label="Preliminary engineering drawing"><title>'+esc(g.name)+' — revision '+g.revision+'</title><metadata>'+esc(JSON.stringify({source,scale,units:"mm",holes:g.holes,author,notes,status:"PRELIMINARY_NOT_FOR_MANUFACTURE"}))+'</metadata><rect width="297" height="210" fill="white"/><defs><marker id="arrow" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L6 3L0 6Z" fill="#1b2935"/></marker></defs><g font-family="Arial, sans-serif" stroke="#1b2935" stroke-width=".3" fill="none">'+rect(5,5,287,200)+text(9,12,"ORIENTAI  |  PRELIMINARY DRAWING — NOT FOR MANUFACTURE",3.4)+views+text(162,29,"THROUGH-HOLE SCHEDULE (mm)",3.2)+holeRows+(!g.holes.length?text(162,38,"None",3):g.holes.length>8?text(162,82,"Additional holes: see exported metadata.",2.8):"")+text(9,153,"Third-angle arrangement · nominal dimensions in mm · origin at profile center",2.8)+text(9,160,"Dashed lines show through-hole projections. No tolerances or GD&T assigned.",2.8)+text(9,167,notes.slice(0,100),2.8)+rect(5,173,287,32)+line(5,187,292,187)+line(178,173,178,205)+line(232,187,232,205)+text(9,178,"PART / DRAWING TITLE",2.5)+text(9,184,g.name.slice(0,65),4)+text(182,178,"SOURCE REVISION",2.5)+text(182,184,String(g.revision),4)+text(9,193,"PREPARED BY",2.5)+text(9,199,author||"Not specified",3.4)+text(182,193,"SCALE 1:"+scale,3.1)+text(182,199,"A4 · mm",3)+text(236,193,"SHEET 1 OF 1",3)+text(236,199,"UNRELEASED",3)+'</g></svg>';
 return {svg,geometry:g,scale};
}
