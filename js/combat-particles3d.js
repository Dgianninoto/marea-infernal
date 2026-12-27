import * as THREE from 'three';

// One instanced draw for sparks, instead of one mesh/material per particle.
export function createCombatParticles(scene,{S,toX,toZ}){
  const capacity=160,geometry=new THREE.IcosahedronGeometry(1,1),alpha=new THREE.InstancedBufferAttribute(new Float32Array(capacity),1);
  geometry.setAttribute('particleAlpha',alpha);
  const material=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float particleAlpha;\nvarying float vParticleAlpha;').replace('#include <begin_vertex>','#include <begin_vertex>\nvParticleAlpha=particleAlpha;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vParticleAlpha;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a *= vParticleAlpha;');
  };
  const mesh=new THREE.InstancedMesh(geometry,material,capacity);mesh.name='Particulas / combate instanciado';mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(mesh);
  const dummy=new THREE.Object3D(),color=new THREE.Color();
  return {mesh,update(particles){
    mesh.count=0;
    for(let i=Math.max(0,particles.length-capacity);i<particles.length;i++){
      const p=particles[i];if(p.life<=0)continue;const index=mesh.count++;
      dummy.position.set(toX(p.x),.25+p.life*.5,toZ(p.y));dummy.scale.setScalar(Math.max(.035,p.r*S));dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);
      mesh.setColorAt(index,color.set(p.color));alpha.setX(index,Math.min(1,p.life*2));
    }
    if(mesh.count){
      mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.clearUpdateRanges();mesh.instanceColor.addUpdateRange(0,mesh.count*3);mesh.instanceColor.needsUpdate=true;
      alpha.clearUpdateRanges();alpha.addUpdateRange(0,mesh.count);alpha.needsUpdate=true;
    }
  }};
}
