import * as THREE from 'three';

export function createNecroSignals(scene,{S,toX,toZ}){
  const root=new THREE.Group();root.name='Nigromante / aura y veneno instanciados';scene.add(root);
  const dummy=new THREE.Object3D(),color=new THREE.Color(),batches={},capacity=8192;
  const sphere=new THREE.IcosahedronGeometry(1,1),disc=new THREE.CircleGeometry(1,64),ring=new THREE.RingGeometry(.96,1,48);
  const add=(key,geo,hex,opacity)=>{
    const mesh=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({color:hex,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide}),capacity);
    mesh.name='Nigromante / '+key;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(mesh);batches[key]=mesh;
  };
  add('aura',disc,'#77ca87',.045);add('borde del aura',ring,'#90d895',.28);add('motas del aura',sphere,'#a6e7a8',.5);add('veneno',sphere,'#91e56f',.8);add('marcas aliadas',ring,'#ffffff',.42);
  const put=(key,x,y,z,r,ground=false,hex=null)=>{
    const mesh=batches[key];if(mesh.count>=capacity)return;const index=mesh.count++;
    dummy.position.set(x,y,z);dummy.scale.setScalar(r);dummy.rotation.set(ground?Math.PI/2:0,0,0);dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);if(hex)mesh.setColorAt(index,color.set(hex));
  };
  return {root,update(state,time,overview){
    for(const mesh of Object.values(batches))mesh.count=0;
    if(!overview&&state.weaponId==='necro'){
      const p=state.player,r=window.necroAuraRadius();put('aura',toX(p.x),.195,toZ(p.y),r*S,true);put('borde del aura',toX(p.x),.21,toZ(p.y),r*S,true);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6+time*.3*(i%2?1:-1),radius=r*(.40+.5*((i*.37+time*.07)%1));
        put('motas del aura',toX(p.x+Math.cos(a)*radius),.22+.05*Math.sin(time*2+i),toZ(p.y+Math.sin(a)*radius),3*S);
      }
      for(const m of state.minions)if(m.life>0)put('marcas aliadas',toX(m.x),.21,toZ(m.y),m.r*1.25*S,true,m.perm?'#e4ce83':'#8bd5a3');
      const poison=targets=>{
        for(const e of targets)if(e.hp>0&&e.necroPoison)for(let i=0;i<3;i++){
          const a=time*2+i*Math.PI*2/3;put('veneno',toX(e.x+Math.cos(a)*e.r),.45+.10*Math.sin(a),toZ(e.y+Math.sin(a)*e.r),3*S);
        }
      };
      poison(state.enemies);poison(state.bosses);
    }
    for(const mesh of Object.values(batches)){
      mesh.visible=mesh.count>0;if(!mesh.count)continue;
      mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor){mesh.instanceColor.clearUpdateRanges();mesh.instanceColor.addUpdateRange(0,mesh.count*3);mesh.instanceColor.needsUpdate=true;}
    }
  }};
}
