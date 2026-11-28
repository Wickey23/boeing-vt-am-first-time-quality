/** A closed manifold vertex link is exactly one connected cycle. */
export function countInvalidVertexLinks(links:Iterable<readonly (readonly [number,number])[]>){
 let invalid=0;
  for(const link of links){
   const adj=new Map<number,number[]>();
   for(const [a,b] of link){const aa=adj.get(a)??[];aa.push(b);adj.set(a,aa);const bb=adj.get(b)??[];bb.push(a);adj.set(b,bb);}
   if([...adj.values()].some(v=>v.length!==2)){invalid++;continue;}
   const first=adj.keys().next().value as number|undefined;
   if(first===undefined)continue;
   const seen=new Set<number>(),stack=[first];
   while(stack.length){const n=stack.pop()!;if(seen.has(n))continue;seen.add(n);for(const k of adj.get(n)??[])if(!seen.has(k))stack.push(k);}
   if(seen.size!==adj.size)invalid++;
  }
 return invalid;
}
