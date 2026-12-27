import * as THREE from 'three';

function broadhead(){
  const shape=new THREE.Shape();shape.moveTo(0,.66);shape.lineTo(-.50,-.13);shape.lineTo(-.15,-.04);shape.lineTo(-.12,-.40);shape.lineTo(.12,-.40);shape.lineTo(.15,-.04);shape.lineTo(.50,-.13);shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:.12,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.025,bevelThickness:.025});geo.translate(0,0,-.06);return geo;
}
function fletching(){
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute([
    -.10,0,-.20,0,0,-.30,0,0,-.09,
    .10,0,-.20,0,0,-.09,0,0,-.30,
    0,.09,-.20,0,0,-.30,0,0,-.09,
    0,-.06,-.20,0,0,-.09,0,0,-.30
  ],3));geo.computeVertexNormals();return geo;
}
export function createArrowProjectiles(scene,{S,toX,toZ}){
  const root=new THREE.Group();root.name='Flechas / proyectiles instanciados';scene.add(root);
  const box=new THREE.BoxGeometry(1,1,1),tip=broadhead(),vanes=fletching(),sphere=new THREE.IcosahedronGeometry(1,0),ring=new THREE.RingGeometry(.9,1,24,1,0,Math.PI*1.6);
  const capacity=8192,batches={},dummy=new THREE.Object3D(),color=new THREE.Color();dummy.rotation.order='YXZ';
  function batch(key,geo,material){const mesh=new THREE.InstancedMesh(geo,material,capacity);mesh.name='Efecto / '+key;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(mesh);batches[key]=mesh;}
  const standard=(metal,rough)=>new THREE.MeshStandardMaterial({color:'#ffffff',metalness:metal,roughness:rough,side:THREE.DoubleSide});
  const light=opacity=>new THREE.MeshBasicMaterial({color:'#ffffff',transparent:opacity<1,opacity,depthWrite:opacity===1,side:THREE.DoubleSide,toneMapped:false});
  batch('arrow-shaft',box,standard(.12,.72));batch('arrow-tip',tip,standard(.72,.30));batch('arrow-fletching',vanes,standard(.05,.88));batch('arrow-binding',box,standard(.6,.4));
  batch('power-arrow-tip',tip,light(1));batch('power-arrow-core',box,light(1));batch('power-arrow-trail',box,light(.55));batch('power-arrow-shock',ring,light(.65));batch('power-arrow-embers',sphere,light(.75));
  function put(key,x,y,z,sx,sy,sz,heading,hex,pitch=0,roll=0){
    const mesh=batches[key];if(mesh.count>=capacity)return;
    const index=mesh.count++;dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(pitch,heading,roll,'YXZ');dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);mesh.setColorAt(index,color.set(hex));
  }
  return {root,update(bullets,time){
    for(const mesh of Object.values(batches))mesh.count=0;
    for(const b of bullets){
      if(b.kind!=='arrow'||b.life<=0)continue;
      const speed=Math.hypot(b.vx,b.vy)||1,dx=b.vx/speed,dz=b.vy/speed,heading=Math.atan2(dx,dz),x=toX(b.x),z=toZ(b.y),y=b.noWalls?.70:.83;
      const big=!!b.big,length=big?1.04:.58,thick=big?.045:.022;
      put('arrow-shaft',x,y,z,thick,thick,length,heading,big?'#e0b55d':b.noWalls?'#cadbc1':'#ba8d50');
      put(big?'power-arrow-tip':'arrow-tip',x+dx*length*.52,y,z+dz*length*.52,big?.30:.145,big?.37:.22,big?.65:.40,heading,big?'#ffe197':'#cbd6df',Math.PI/2);
      put('arrow-fletching',x-dx*(big?.10:0),y,z-dz*(big?.10:0),big?1.8:1,big?1.8:1,big?1.8:1,heading,big?'#f4c970':b.noWalls?'#9fcda7':'#e8d8b4');
      put('arrow-binding',x-dx*length*.23,y,z-dz*length*.23,thick*1.8,thick*1.8,big?.1:.065,heading,big?'#fff0b5':'#b37d38');
      if(big){
        put('power-arrow-core',x,y+.012,z,.018,.018,length*1.16,heading,'#fff7cd');
        // A continuous taper reads as a piercing shot, with two moving edge trails.
        for(let i=0;i<6;i++){
          const d=.35+i*.23,wave=Math.sin(time*25-i*.8)*.055,tailX=x-dx*d,tailZ=z-dz*d,width=.11*(1-i/7);
          put('power-arrow-trail',tailX-dz*wave,y+.008,tailZ+dx*wave,width,.018,.29,heading,i<2?'#ffdf80':'#ee7e24');
          if(i<3)put('power-arrow-embers',tailX+dz*.12*Math.sin(time*17+i),y+.04*Math.cos(time*18+i),tailZ-dx*.12*Math.sin(time*17+i),.023,.023,.06,heading,'#fff0a7');
        }
        for(let i=0;i<2;i++){const d=i*.23,r=.18+i*.04;put('power-arrow-shock',x-dx*d,y,z-dz*d,r,r,r,heading,'#ffcf6b',0,time*8+i*Math.PI);}
      }
    }
    for(const mesh of Object.values(batches)){
      mesh.visible=mesh.count>0;if(!mesh.count)continue;
      mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.clearUpdateRanges();mesh.instanceColor.addUpdateRange(0,mesh.count*3);mesh.instanceColor.needsUpdate=true;
    }
  }};
}
