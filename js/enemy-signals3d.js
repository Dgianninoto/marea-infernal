import * as THREE from 'three';
const clamp01=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
export function createEnemySignals(scene,{S,toX,toZ,poseFor}){
  const root=new THREE.Group();root.name='Enemigos / senales instanciadas';scene.add(root);
  const dummy=new THREE.Object3D(),batches={},capacity=4096,sphere=new THREE.IcosahedronGeometry(1,1),disc=new THREE.CircleGeometry(1,48),ring=new THREE.RingGeometry(.96,1,48);
  const add=(key,geo,hex,opacity)=>{
    const mesh=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({color:hex,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),capacity);
    mesh.name='Senal / '+key;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(mesh);batches[key]=mesh;
  };
  add('carga arcana',sphere,'#56c9ec',.68);add('halo arcano',sphere,'#4e7df3',.22);add('nucleo de area',sphere,'#ff8a22',.65);add('aviso de portador',ring,'#ffbf65',.5);
  add('area aviso',disc,'#ff693b',.18);add('area activa',disc,'#ff250e',.65);add('area borde',ring,'#ffc77b',.70);
  function put(key,x,y,z,r,ground=false){
    const mesh=batches[key];if(mesh.count>=capacity)return;
    dummy.position.set(x,y,z);dummy.scale.setScalar(r);dummy.rotation.set(ground?Math.PI/2:0,0,0);dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,dummy.matrix);
  }
  return {root,update(state,time,overview){
    for(const m of Object.values(batches))m.count=0;
    let largestCharge=0;
    if(!overview){
      for(const e of state.enemies){
        if(e.hp<=0)continue;
        const pose=poseFor(e),scale=pose?.scale??.5,heading=pose?.heading??Math.atan2(state.player.x-e.x,state.player.y-e.y),sin=Math.sin(heading),cos=Math.cos(heading),x=toX(e.x),z=toZ(e.y);
        if(e.type==='caster'){
          const inRange=Math.hypot(e.x-state.player.x,e.y-state.player.y)<520;
          const charge=e.trio?0:clamp01(e.castCharge??(inRange?1-e.shootCd/.65:0));
          if(charge<=0)continue;
          const radius=(.035+charge*.068)*(1+.04*Math.sin(time*17+e.x)),px=x+(cos*.57+sin*.23)*scale,pz=z+(-sin*.57+cos*.23)*scale,y=.15+1.87*scale;
          put('carga arcana',px,y,pz,radius);put('halo arcano',px,y,pz,radius*1.35);largestCharge=Math.max(largestCharge,radius);
        }else if(e.type==='bomber'){
          const inRange=Math.hypot(e.x-state.player.x,e.y-state.player.y)<460;
          const charge=clamp01(e.bombCharge??(inRange?1-e.bombCd/3.2:0));
          put('nucleo de area',x+sin*.34*scale,.15+1.1*scale,z+cos*.34*scale,.05+charge*.025);
          if(charge>.7)put('aviso de portador',x,.21,z,e.r*1.1*S,true);
        }
      }
      for(const a of state.aoes){
        put(a.warn>0?'area aviso':'area activa',toX(a.x),.195,toZ(a.y),a.r*S,true);
        put('area borde',toX(a.x),.21,toZ(a.y),a.r*S,true);
      }
    }
    root.userData.maxChargeRadius=largestCharge;
    for(const m of Object.values(batches)){
      m.visible=m.count>0;if(!m.count)continue;m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,m.count*16);m.instanceMatrix.needsUpdate=true;
    }
  }};
}
