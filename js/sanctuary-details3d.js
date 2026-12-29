import * as THREE from 'three';

// Decoration stays inside the existing wall/sanctuary footprints.
export async function createSanctuaryDetails(scene){
  const map=await new THREE.TextureLoader().loadAsync('assets/art/map/estandarte-pintado-v01.webp');map.colorSpace=THREE.SRGBColorSpace;
  const root=new THREE.Group();root.name='Santuario / detalles pintados';root.visible=false;scene.add(root);
  const clock={value:0},material=new THREE.MeshBasicMaterial({map,alphaTest:.45,side:THREE.DoubleSide,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.uniforms.clothTime=clock;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float clothTime;').replace('#include <begin_vertex>',`#include <begin_vertex>
float freeCloth=pow(1.-uv.y,2.);
transformed.z+=sin(clothTime*1.5+uv.y*4.)*.025*freeCloth;
transformed.x+=sin(clothTime*1.1+uv.y*3.)*.012*freeCloth;`);
  };
  const banners=new THREE.InstancedMesh(new THREE.PlaneGeometry(1.25,2.0,4,12),material,4),dummy=new THREE.Object3D();
  banners.name='Santuario / estandartes';root.add(banners);
  [[-3.5,2.25,-13.65],[3.5,2.25,-13.65],[-8,1.2,-15.43],[8,1.2,-15.43]].forEach(([x,y,z],i)=>{
    dummy.position.set(x,y,z);dummy.scale.setScalar(i<2?1:.75);dummy.updateMatrix();banners.setMatrixAt(i,dummy.matrix);
  });
  const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(.38,0),new THREE.MeshStandardMaterial({color:'#ffc266',emissive:'#ff5b12',emissiveIntensity:.55,roughness:.65,metalness:.1}));
  crystal.name='Santuario / cristal del altar';crystal.position.set(0,1.8,-13.1);crystal.scale.set(.7,1.6,.7);root.add(crystal);
  const halo=new THREE.Mesh(new THREE.PlaneGeometry(1.65,1.65),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
    uniforms:{time:clock},vertexShader:'varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 tex;uniform float time;void main(){float r=length(tex-.5)*2.;float a=pow(max(0.,1.-r),3.)*(.26+.03*sin(time*2.));gl_FragColor=vec4(1.,.35,.035,a);}'
  }));halo.name='Santuario / resplandor del altar';halo.position.copy(crystal.position);root.add(halo);
  return {root,update(time,active,camera){
    root.visible=active;if(!active)return;
    clock.value=time;crystal.position.y=1.8+Math.sin(time*1.7)*.04;crystal.rotation.y=time*.18;
    halo.position.copy(crystal.position);halo.quaternion.copy(camera.quaternion);
  }};
}
