/** Intersect original oriented triangle edges with a horizontal build plane.
 * No cap triangulation: preserves real holes and disconnected outlines. */
export function horizontalSectionSegments(positions:ArrayLike<number>,heightMm:number,epsilon=1e-7):number[]{
 if(!Number.isFinite(heightMm)||positions.length%9!==0)return [];
 const out:number[]=[];
 for(let i=0;i<positions.length;i+=9){
  const pts=[[positions[i],positions[i+1],positions[i+2]],[positions[i+3],positions[i+4],positions[i+5]],[positions[i+6],positions[i+7],positions[i+8]]];
  const d=pts.map(p=>p[1]-heightMm);if(d.every(v=>Math.abs(v)<=epsilon)||d.every(v=>v>epsilon)||d.every(v=>v< -epsilon))continue;
  const hits:number[][]=[];
  function add(x:number,z:number){if(!hits.some(p=>Math.hypot(p[0]-x,p[2]-z)<=epsilon))hits.push([x,heightMm,z]);}
  for(let j=0;j<3;j++){const k=(j+1)%3,a=pts[j],b=pts[k],u=d[j],v=d[k];
   if(Math.abs(u)<=epsilon)add(a[0],a[2]);
   if(u>epsilon&&v< -epsilon||u< -epsilon&&v>epsilon){const t=u/(u-v);add(a[0]+t*(b[0]-a[0]),a[2]+t*(b[2]-a[2]));}
  }
  if(hits.length===2)out.push(...hits[0],...hits[1]);
 }
 return out;
}
