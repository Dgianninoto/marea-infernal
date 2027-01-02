import * as THREE from 'three';

// Conserva la iluminación del escenario; llamas y portales se dibujan con su atlas 2D.
export function createBrazierLights(scene,manifest){
  const root=new THREE.Group();root.name='Braseros / iluminación';scene.add(root);
  const flames=manifest.colliders.filter(o=>o.name.startsWith('Brasero / base')).map(c=>({x:(c.minX+c.maxX)/2,z:-(c.minY+c.maxY)/2}));
  const lights=flames.map(f=>{const light=new THREE.PointLight('#ff8c32',8,5,2);light.position.set(f.x,2,f.z);root.add(light);return light;});
  const sparks=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.023),new THREE.MeshBasicMaterial({color:'#ffc15a',toneMapped:false}),flames.length*9);
  sparks.name='Braseros / chispas';root.add(sparks);const dummy=new THREE.Object3D();
  return {update(time,palette){
    const tint=palette?.glow||'#ff7119';sparks.material.color.set(tint);
    flames.forEach((f,i)=>{
      lights[i].intensity=6.5+1.4*Math.sin(time*9+i)+.8*Math.sin(time*17+i);lights[i].color.set(tint);
      for(let j=0;j<9;j++){
        const q=(time*.55+j*.137+i*.21)%1;
        dummy.position.set(f.x+Math.sin(j*6+time)*(.08+q*.18),1.7+q*1.95,f.z+Math.cos(j*4-time)*(.08+q*.18));
        dummy.scale.setScalar(Math.sin(q*Math.PI));dummy.rotation.set(0,0,0);dummy.updateMatrix();sparks.setMatrixAt(i*9+j,dummy.matrix);
      }
    });sparks.instanceMatrix.needsUpdate=true;
  }};
}
