import * as THREE from 'three';

// These are disposable preview geometries. The archived and runtime GLBs stay
// untouched; changing back to the original look restores their geometry too.
export function smoothHeroNormals(source){
  const geometry=source.clone(),p=geometry.attributes.position,n=geometry.attributes.normal;
  const buckets=new Map(),keys=[];
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*100000)).join(',');
    keys.push(key);if(!buckets.has(key))buckets.set(key,[]);
    const normals=buckets.get(key),v=new THREE.Vector3().fromBufferAttribute(n,i);
    if(!normals.some(other=>other.dot(v)>.9999))normals.push(v);
  }
  const original=n.clone(),sum=new THREE.Vector3(),current=new THREE.Vector3();
  for(let i=0;i<p.count;i++){
    current.fromBufferAttribute(original,i);sum.set(0,0,0);
    for(const other of buckets.get(keys[i]))if(current.dot(other)>.2588)sum.add(other);
    sum.normalize();n.setXYZ(i,sum.x,sum.y,sum.z);
  }
  n.needsUpdate=true;return geometry;
}

// A single Loop subdivision on a few curved body parts actually rounds their
// silhouette, rather than just hiding flat lighting. No per-frame CPU work.
export function roundHeroSurface(source){
  if(source.groups.length>1)return smoothHeroNormals(source);
  const p=source.attributes.position,vertices=[],faces=[],lookup=new Map(),remap=[];
  const sourceIndex=source.index;
  for(let i=0;i<p.count;i++){
    const v=new THREE.Vector3().fromBufferAttribute(p,i),key=v.toArray().map(x=>Math.round(x*100000)).join(',');
    if(!lookup.has(key)){lookup.set(key,vertices.length);vertices.push(v);}
    remap.push(lookup.get(key));
  }
  const neighbors=vertices.map(()=>new Set()),edges=new Map();
  const keyFor=(a,b)=>a<b?a+':'+b:b+':'+a;
  const count=sourceIndex?.count||p.count;
  for(let i=0;i<count;i+=3){
    const face=[0,1,2].map(k=>remap[sourceIndex?sourceIndex.getX(i+k):i+k]);
    if(new Set(face).size<3)continue;
    faces.push(face);
    for(let j=0;j<3;j++){
      const a=face[j],b=face[(j+1)%3],opposite=face[(j+2)%3],key=keyFor(a,b);
      neighbors[a].add(b);neighbors[b].add(a);
      if(!edges.has(key))edges.set(key,{a,b,opposite:[]});edges.get(key).opposite.push(opposite);
    }
  }
  const boundary=vertices.map(()=>new Set());
  for(const edge of edges.values())if(edge.opposite.length!==2){boundary[edge.a].add(edge.b);boundary[edge.b].add(edge.a);}
  const rounded=vertices.map((v,i)=>{
    const border=[...boundary[i]],adjacent=[...neighbors[i]];
    if(border.length===2)return v.clone().multiplyScalar(.75).addScaledVector(vertices[border[0]],.125).addScaledVector(vertices[border[1]],.125);
    if(border.length||adjacent.length<3)return v.clone();
    const beta=adjacent.length===3?3/16:3/(8*adjacent.length),result=v.clone().multiplyScalar(1-adjacent.length*beta);
    for(const neighbor of adjacent)result.addScaledVector(vertices[neighbor],beta);return result;
  });
  for(const edge of edges.values()){
    const v=new THREE.Vector3();
    if(edge.opposite.length===2){v.addVectors(vertices[edge.a],vertices[edge.b]).multiplyScalar(3/8);for(const i of edge.opposite)v.addScaledVector(vertices[i],1/8);}
    else v.addVectors(vertices[edge.a],vertices[edge.b]).multiplyScalar(.5);
    edge.index=rounded.length;rounded.push(v);
  }
  const indices=[];
  for(const [a,b,c] of faces){const ab=edges.get(keyFor(a,b)).index,bc=edges.get(keyFor(b,c)).index,ca=edges.get(keyFor(c,a)).index;indices.push(a,ab,ca,b,bc,ab,c,ca,bc,ab,bc,ca);}
  // Keep extremities and weapon/grip alignments at their existing size.
  const bounds=new THREE.Box3().setFromPoints(vertices),newBounds=new THREE.Box3().setFromPoints(rounded);
  for(const v of rounded)for(const axis of ['x','y','z']){
    const extent=newBounds.max[axis]-newBounds.min[axis];
    if(extent>1e-8)v[axis]=bounds.min[axis]+(v[axis]-newBounds.min[axis])*(bounds.max[axis]-bounds.min[axis])/extent;
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(rounded.flatMap(v=>v.toArray()),3));
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();return geometry;
}
