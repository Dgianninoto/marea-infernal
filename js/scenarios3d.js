import * as THREE from 'three';

const PALETTES={
  tiles:{stone:'#786c65',dark:'#2d2024',metal:'#a57847',glow:'#ff9b35',vein:'#ff570d',sky:'#100914',ambient:'#98a6d0'},
  frost:{stone:'#759fb3',dark:'#233d54',metal:'#63869a',glow:'#81f2ff',vein:'#339dc7',sky:'#081725',ambient:'#b4e8ff'},
  blood:{stone:'#654450',dark:'#21111e',metal:'#87525d',glow:'#ff4c4c',vein:'#b71732',sky:'#170912',ambient:'#ba9ab8'},
  umbral:{stone:'#706381',dark:'#211b35',metal:'#b6a06b',glow:'#ddb4ff',vein:'#864bdc',sky:'#100d24',ambient:'#bbace1'}
};
export function createArenaLimits(manifest,S,world={w:2600,h:2600}){
  const steps=manifest.colliders.filter(o=>o.name.startsWith('Escalon del santuario'));
  if(!steps.length)throw new Error('Faltan las huellas de la escalinata del santuario');
  const minX=Math.min(...steps.map(o=>o.minX)),maxX=Math.max(...steps.map(o=>o.maxX));
  const front=Math.min(...steps.map(o=>o.minY)),frontY=world.h/2-front/S;
  // Extend the solid northwards beyond the world. There is no rear face inside
  // the arena onto which a spawn or overlap correction could eject an actor.
  return [{name:'Limite / santuario',x:world.w/2+minX/S,y:-world.h,w:(maxX-minX)/S,h:world.h+frontY}];
}
export function createScenarios({scene,arena,manifest,S,toX,toZ,environment,sun,warm,paintedMap}){
  const interior=arena.getObjectByName('Obstaculos_interiores');
  if(!interior)throw new Error('Falta la arquitectura separada para los escenarios');
  const originalSpawn=window.spawnObstacles;
  const fixed=manifest.colliders.filter(o=>!o.name.startsWith('Obstaculo ')).map(o=>({
    x:o.minX/S+1300,y:-o.maxY/S+1300,w:(o.maxX-o.minX)/S,h:(o.maxY-o.minY)/S,name:o.name
  }));
  const original=manifest.colliders.map(o=>({x:o.minX/S+1300,y:-o.maxY/S+1300,w:(o.maxX-o.minX)/S,h:(o.maxY-o.minY)/S,name:o.name}));
  window.arenaLimits=createArenaLimits(manifest,S,window.WORLD);
  const pools=new Map();let current=null;
  const originals=new Map();arena.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(!originals.has(m))originals.set(m,{color:m.color.clone(),emissive:m.emissive.clone(),roughness:m.roughness});});
  window.spawnObstacles=()=>{
    if(window.activeScenario().id==='tiles')window.state.obstacles=original.map(o=>({...o}));
    else{originalSpawn();window.state.obstacles.push(...fixed.map(o=>({...o})));}
    window.state.obstacles.push(...window.arenaLimits.map(o=>({...o})));
    sync();
  };
  function build(id,obstacles){
    const palette=PALETTES[id],root=new THREE.Group();root.name='Escenario / '+id;scene.add(root);
    const stone=new THREE.MeshStandardMaterial({color:palette.dark,roughness:id==='frost'?.35:.82,metalness:id==='blood'?.45:.12});
    const cap=new THREE.MeshStandardMaterial({color:palette.stone,roughness:.55,metalness:.18});
    stone.name='Basalto / '+id+' / bases';cap.name='Basalto / '+id+' / relieves';
    paintedMap?.decorate(stone);paintedMap?.decorate(cap);
    const glow=new THREE.MeshBasicMaterial({color:palette.glow,toneMapped:false});
    const box=new THREE.BoxGeometry(1,1,1),crystal=new THREE.OctahedronGeometry(1,0);
    const batch=(name,geo,mat,n)=>{const m=new THREE.InstancedMesh(geo,mat,n);m.count=0;m.name=name;m.castShadow=true;m.receiveShadow=true;root.add(m);return m;};
    const bases=batch('Bases / '+id,box,stone,36),caps=batch('Relieves / '+id,box,cap,36),runes=batch('Runas / '+id,box,glow,36),spires=batch('Cristales / '+id,crystal,cap,36);
    const d=new THREE.Object3D();
    const put=(m,x,y,z,w,h,depth)=>{d.position.set(x,y,z);d.rotation.set(0,0,0);d.scale.set(w,h,depth);d.updateMatrix();m.setMatrixAt(m.count++,d.matrix);};
    for(const [i,o] of obstacles.entries()){
      const x=toX(o.x+o.w/2),z=toZ(o.y+o.h/2),w=o.w*S,depth=o.h*S;
      const h=id==='frost'?(o.w===76?.65:1.05):id==='blood'?(o.w>100&&o.h>100?.8:1.65):1.8;
      put(bases,x,.15+h/2,z,w,h,depth);
      put(caps,x,.15+h+.05,z,w*.93,.10,depth*.93);
      if(id==='frost'){
        if(o.w===76){put(caps,x,.15+h+.15,z,w*.6,.20,depth*.82);put(runes,x,.15+h+.26,z,w*.10,.015,depth*.6);}
        else{put(spires,x,.15+h+.45,z,w*.48,.75,depth*.48);}
      }else{
        put(runes,x,.15+h+.108,z,w*.7,.02,.035);
        if(id==='umbral'){put(caps,x,.26,z,w*1.02,.15,depth*1.02);put(spires,x,.15+h+.3,z,w*.32,.38,depth*.32);}
        else if(h>.9)put(spires,x,.15+h+.32,z,w*.48,.5,depth*.48);
      }
    }
    root.userData.footprints=obstacles.map(o=>({...o}));pools.set(id,root);return root;
  }
  function sync(){
    const id=window.activeScenario().id;if(current===id)return;
    current=id;const palette=PALETTES[id];interior.visible=id==='tiles';
    for(const root of pools.values())root.visible=false;
    if(id!=='tiles'){
      // Use exactly the original scenario footprints for both models and collisions.
      const layout=window.state.obstacles.filter(o=>!o.name);
      (pools.get(id)||build(id,layout)).visible=true;
    }
    for(const [m,rest] of originals){
      m.color.copy(rest.color);
      if(/Basalto/.test(m.name))m.color.lerp(new THREE.Color(palette.stone),id==='tiles'?.23:.67);
      else if(/Obsidiana/.test(m.name))m.color.set(palette.dark);
      else if(/Bronce/.test(m.name))m.color.lerp(new THREE.Color(palette.metal),.8);
      if(/Magma|Runas|umbral|llama/.test(m.name)){m.color.set(palette.glow);m.emissive.set(palette.glow);}
      m.roughness=id==='frost'?Math.min(rest.roughness,.38):rest.roughness;
    }
    scene.background.set(palette.sky);scene.fog.color.set(palette.sky);
    const hemi=scene.children.find(o=>o.isHemisphereLight);hemi.color.set(palette.ambient);
    sun.color.set(id==='frost'?'#c3eaff':id==='blood'?'#d2b0c6':'#b7c0e2');
    warm.color.set(palette.glow);environment.setPalette(palette);
    rootState.id=id;rootState.name=window.activeScenario().name;
  }
  const rootState={id:null,name:null,palettes:PALETTES};
  return {sync,state:rootState};
}
