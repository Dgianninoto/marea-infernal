import * as THREE from 'three';
import {installTextureQuality} from './texture-quality3d.js?v=5e393422133a';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createCombatParticles} from './combat-particles3d.js?v=8217e0a98454';
import {createArrowProjectiles} from './arrow-projectiles3d.js?v=8217e0a98454';
import {createEnemySignals} from './enemy-signals3d.js?v=5e393422133a';
import {createNecroSignals} from './necro-signals3d.js?v=8217e0a98454';
import {PlayableHeroes} from './playable-heroes3d.js?v=8217e0a98454';
import {createHeroIllustration} from './hero-illustration3d.js?v=8217e0a98454';
import {PaintedHeroSprites} from './painted-hero-sprites3d.js?v=5e393422133a';
import {PaintedEnemies} from './painted-enemies3d.js?v=5e393422133a';
import {createPaintedMap} from './painted-map3d.js?v=8217e0a98454';
import {createSanctuaryDetails} from './sanctuary-details3d.js?v=8217e0a98454';
import {createPaintedSkills} from './painted-skills3d.js?v=8217e0a98454';
import {createPaintedWorld} from './painted-world3d.js?v=5e393422133a';
import {createVisualQuality,WEB_LIGHT} from './visual-quality3d.js?v=5e393422133a';
import {createBasicAttackGhost,createSkillReadiness} from './basic-attack-ghost3d.js?v=5e393422133a';
import {drawPlayerProjectile,drawClassEffect} from './class-effects3d.js?v=8217e0a98454';
import {createMotion,updateMotion,enemyBone,animateEnemyBone,skillPose,smooth} from './animation.js?v=8217e0a98454';
import {WorldContent,drawGroundFracture} from './content3d.js?v=5e393422133a';
import {createInfernalEnvironment} from './environment3d.js?v=5e393422133a';
import {createScenarios} from './scenarios3d.js?v=8217e0a98454';
import {createSpecialEnemy} from './special-enemies3d.js?v=8217e0a98454';
import {createAnimatedWorld,createHostileProjectiles} from './animated-world3d.js?v=8217e0a98454';

// El combate sigue en las coordenadas originales; Blender usa metros.
const S=32/2600, HALF=1300;
const ACTOR_SCALE=.5;
const HERO_SCALE=ACTOR_SCALE*1.05;
const toX=x=>(x-HALF)*S;
const toZ=y=>(y-HALF)*S;
const loading=document.getElementById('loading-3d');
const status=document.getElementById('loading-status');
const playButtons=[document.getElementById('btn-play'),...document.querySelectorAll('[data-weapon]')];
playButtons.forEach(b=>b.disabled=true);

const dashLabel=document.getElementById('dash-status');

const api=window.Marea3D={ready:false,error:null,frame:0,enemyInstances:0,actorScale:ACTOR_SCALE,moveVector:(x,y)=>({x,y}),aimWorld:()=>null};

async function boot(){
  api.textureQuality=await installTextureQuality();
  const gpuPreference=window.MAREA_GPU_PREFERENCE==='low-power'?'low-power':'high-performance';
  const renderer=new THREE.WebGLRenderer({canvas:document.getElementById('scene-3d'),antialias:!WEB_LIGHT,powerPreference:gpuPreference});
  const gl=renderer.getContext(),gpuInfo=gl.getExtension('WEBGL_debug_renderer_info');
  api.gpu=gl.getParameter(gpuInfo?gpuInfo.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  if(window.MAREA_TEST_GPU&&(/SwiftShader|llvmpipe|softpipe|Software|Basic Render Driver/i.test(api.gpu)||(window.MAREA_TEST_GPU==='Radeon 740M'&&!/Radeon.*740M/i.test(api.gpu)))){renderer.dispose();throw new Error('Prueba detenida: GPU no autorizada. GPU: '+api.gpu);}
  renderer.setPixelRatio(Math.min(devicePixelRatio,WEB_LIGHT?.65:1));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
  renderer.shadowMap.enabled=!WEB_LIGHT;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();scene.background=new THREE.Color('#100914');
  scene.fog=new THREE.Fog('#100914',35,78);
  scene.add(new THREE.HemisphereLight('#98a6d0','#29101b',1.65));
  const sun=new THREE.DirectionalLight('#b7c0e2',2.35);sun.position.set(5,18,8);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:.1,far:65});
  sun.shadow.bias=-.0005;sun.shadow.normalBias=.04;scene.add(sun);
  const warm=new THREE.DirectionalLight('#ff572d',1.3);warm.position.set(-12,8,-6);scene.add(warm);
  const camera=new THREE.OrthographicCamera(-20,20,15,-15,.1,120);
  // Isometría real: ejes del suelo a ±30° y rombos simétricos, mirando a la derecha.
  // Los ejes right/down tambien orientan controles y sprites desde esta vista.
  const center=new THREE.Vector3(0,0,0),offset=new THREE.Vector3(23,23.15,-23);
  const pointer=new THREE.Vector2(),ray=new THREE.Raycaster(),hit=new THREE.Vector3();
  const ground=new THREE.Plane(new THREE.Vector3(0,1,0),-.17);
  const right=new THREE.Vector3(offset.z,0,-offset.x).normalize();
  const down=new THREE.Vector3(offset.x,0,offset.z).normalize();
  let viewHeight=16,overview=true,previousState=null,heroMotion=null,enemyMotions=new WeakMap();
  function resize(){
    const w=window.innerWidth,h=window.innerHeight;
    renderer.setSize(w,h,false);
    const height=overview?39:viewHeight,aspect=w/h;
    camera.left=-height*aspect/2;camera.right=height*aspect/2;
    camera.top=height/2;camera.bottom=-height/2;camera.updateProjectionMatrix();
  }
  window.addEventListener('resize',resize);resize();
  api.moveVector=(x,y)=>({x:right.x*x+down.x*y,y:right.z*x+down.z*y});
  api.aimWorld=()=>{
    if(window.TOUCH_MODE&&window.state){
      const p=state.player;
      const targets=[...state.enemies,...state.bosses].filter(e=>e.hp>0).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y));
      return targets[0]||{x:p.x+p.aimX*300,y:p.y+p.aimY*300};
    }
    pointer.set(window.mouse.x/window.W*2-1,-window.mouse.y/window.H*2+1);
    ray.setFromCamera(pointer,camera);
    if(!ray.ray.intersectPlane(ground,hit))return null;
    return {x:hit.x/S+HALF,y:hit.z/S+HALF};
  };
  function zoomBy(amount){viewHeight=THREE.MathUtils.clamp(viewHeight+amount,6,30);resize();}
  document.getElementById('view-zoom-in').onclick=()=>zoomBy(-2);
  document.getElementById('view-zoom-out').onclick=()=>zoomBy(2);
  document.getElementById('game').addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.sign(e.deltaY)*1.2);},{passive:false});

  const loader=new GLTFLoader();
  const manifest=await (await fetch('assets/3d/arena.json')).json();
  const contentManifest=await (await fetch('assets/3d/content.json')).json();
  const heroManifest=await (await fetch('assets/3d/heroes.json')).json();
  const files=['arena','hero','imp','hound','brute',...Object.keys(contentManifest),...Object.keys(heroManifest)];
  let loaded=0;
  const assets=Object.fromEntries(await Promise.all(files.map(async key=>{
    const gltf=await loader.loadAsync('assets/3d/'+(manifest.models[key]||contentManifest[key]?.file||heroManifest[key].file));
    status.textContent=`Recursos preparados: ${++loaded} / ${files.length}`;
    return [key,gltf.scene];
  })));
  assets.arena.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=true;
    for(const m of (Array.isArray(o.material)?o.material:[o.material])){
      if(m.emissiveIntensity>3)m.emissiveIntensity=2.0;
      // Los materiales procedurales se representan con su color base exportado.
    }
  }});
  status.textContent='Preparando los rostros y materiales pintados…';
  const heroIllustration=await createHeroIllustration(assets);api.heroIllustration=heroIllustration;
  const heroSprites=new PaintedHeroSprites(scene,{toX,toZ,right,down,camera,S});api.heroSprites=heroSprites;
  const heroStyle=document.getElementById('dbg-hero-style');
  const requestedStyle=new URLSearchParams(location.search).get('heroes');
  heroStyle.value=requestedStyle==='original'?'original':requestedStyle==='3d'?'illustration':requestedStyle==='painted'?'painted':window.MAREA_HERO_STYLE||'painted';
  async function applyHeroStyle(){
    heroIllustration.setEnabled(heroStyle.value!=='original');heroSprites.enabled=heroStyle.value==='painted';api.heroStyle=heroStyle.value;
    document.getElementById('view-style-label').textContent=heroSprites.enabled?'Vista 2.5D':'Vista 3D';
    if(heroSprites.enabled)await heroSprites.load();
  }
  heroStyle.onchange=()=>{applyHeroStyle().catch(error=>{heroStyle.value='illustration';heroSprites.enabled=false;api.heroStyle='illustration';console.error('No se pudo cargar el dibujo animado',error);});window.focusGameCanvas();};
  if(heroStyle.value==='painted')status.textContent='Preparando los personajes dibujados…';
  await applyHeroStyle();
  const paintedEnemies=new PaintedEnemies(scene,{S,toX,toZ,right,down,camera});api.paintedEnemies=paintedEnemies;
  const enemyStyle=document.getElementById('dbg-enemy-style'),requestedEnemies=new URLSearchParams(location.search).get('enemies');
  enemyStyle.value=requestedEnemies==='3d'?'original':requestedEnemies==='painted'||heroStyle.value==='painted'?'painted':'original';
  async function applyEnemyStyle(){paintedEnemies.enabled=enemyStyle.value==='painted';if(paintedEnemies.enabled)await paintedEnemies.load();}
  enemyStyle.onchange=()=>{applyEnemyStyle().catch(error=>{enemyStyle.value='original';paintedEnemies.enabled=false;console.error('No se pudieron cargar los enemigos ilustrados',error);});window.focusGameCanvas();};
  if(paintedEnemies.enabled||enemyStyle.value==='painted')status.textContent='Preparando los enemigos ilustrados…';
  await applyEnemyStyle();
  status.textContent='Preparando la piedra pintada del santuario…';
  const paintedMap=await createPaintedMap(assets.arena);api.paintedMap=paintedMap;
  scene.add(assets.arena);
  const environment=createInfernalEnvironment(scene,{paintedLava:paintedMap.lavaTexture});
  const sanctuaryDetails=await createSanctuaryDetails(scene);api.sanctuaryDetails=sanctuaryDetails;
  const content=new WorldContent(scene,assets,contentManifest,{S,toX,toZ,actorScale:ACTOR_SCALE});
  const chestButton=document.createElement('button');chestButton.id='open-chest-3d';chestButton.hidden=true;
  chestButton.textContent='E / clic · Abrir cofre';document.getElementById('game-wrap').append(chestButton);
  chestButton.onclick=()=>{window.tryOpenChest();window.focusGameCanvas();};
  document.getElementById('game').addEventListener('click',e=>{
    if(!window.state?.running||window.state.over||window.paused||window.invOpen)return;
    const rect=e.currentTarget.getBoundingClientRect();
    pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
    ray.setFromCamera(pointer,camera);
    const intersections=ray.intersectObjects(content.chests.filter(o=>o.visible&&!o.userData.chest.opened),true);
    if(!intersections.length)return;
    let obj=intersections[0].object;while(obj&&!obj.userData.chest)obj=obj.parent;
    const c=obj?.userData.chest;if(!c)return;
    if(!window.tryOpenChest(c))window.floatText(c.x,c.y-30,'Acercate para abrir el cofre','#ffe2a1');
  });
  const animatedWorld=createAnimatedWorld({scene,camera,manifest,toX,toZ});
  const paintedWorld=await createPaintedWorld(scene,{S,toX,toZ,camera,manifest});api.paintedWorld=paintedWorld;
  const hostileProjectiles=createHostileProjectiles(scene,{S,toX,toZ});
  const arrowProjectiles=createArrowProjectiles(scene,{S,toX,toZ});
  const combatParticles=createCombatParticles(scene,{S,toX,toZ});
  const paintedSkills=await createPaintedSkills(scene,{S,toX,toZ,camera});api.paintedSkills=paintedSkills;
  const basicGhost=createBasicAttackGhost(scene,{S,toX,toZ});api.basicGhost=basicGhost;
  const skillReadiness=createSkillReadiness(scene,{S,toX,toZ});api.skillReadiness=skillReadiness;
  const necroSignals=createNecroSignals(scene,{S,toX,toZ});
  const enemySignals=createEnemySignals(scene,{S,toX,toZ,poseFor:e=>paintedEnemies.enabled?paintedEnemies.poses.get(e)||enemyMotions.get(e):enemyMotions.get(e)});
  // Mismas huellas que las piezas visibles, incluidos los obstaculos interiores.
  const scenarios=createScenarios({scene,arena:assets.arena,manifest,S,toX,toZ,environment,sun,warm,paintedMap});
  api.scenario=scenarios.state;
  api.colliders=manifest.colliders;
  api.boundaries=window.arenaLimits;
  const mapSelect=document.getElementById('dbg-map-select');
  for(const theme of [...window.THEMES,window.FINAL_THEME]){
    const option=document.createElement('option');option.value=theme.id;option.textContent=theme.name;mapSelect.append(option);
  }
  document.getElementById('dbg-map-preview').onclick=()=>{
    const s=window.state;if(!s?.running||s.over)return;
    const index=window.THEMES.findIndex(t=>t.id===mapSelect.value);
    s.debugUsed=true;s.finalChallenge=index<0;s.theme=Math.max(0,index);s.wave=index<0?50:index*10+1;
    s.enemies=[];s.bosses=[];s.boss=null;s.bullets=[];s.bossBullets=[];s.chests=[];s.orbs=[];
    s.aoes=[];s.beams=[];s.weaponEffects=[];s.particles=[];s.floaters=[];s.trios=[];s.bossTrio=null;
    s.stagePortal=null;s.phase='intermission';s.toSpawn=0;s.alive=0;s.victory=false;s.victoryDelay=0;
    s.player.x=s.player.y=1300;s.player.action=null;s.player.hp=s.player.maxHp;
    window.rebuildScenarioObstacles();window.interPanel.style.display='none';window.debugPanel.open=!!window.debugToolsPaused;
    window.clearKeyboardInput();window.updateHud();window.focusGameCanvas();
  };
  const bossSelect=document.getElementById('dbg-boss-select');
  for(const def of [...window.BOSS_ROSTER,...window.BOSS_FINAL_ROSTER]){
    const option=document.createElement('option');option.value=def.id;option.textContent=def.name;bossSelect.append(option);
  }
  document.getElementById('dbg-boss-spawn').onclick=()=>{
    const s=window.state;if(!s?.running||s.over)return;
    const index=window.BOSS_ROSTER.findIndex(d=>d.id===bossSelect.value);
    const final=window.BOSS_FINAL_ROSTER.find(d=>d.id===bossSelect.value);
    s.debugUsed=true;s.enemies=[];s.bosses=[];s.boss=null;s.bullets=[];s.bossBullets=[];
    s.weaponEffects=[];s.aoes=[];s.beams=[];s.chests=[];s.orbs=[];s.particles=[];s.floaters=[];
    s.trios=[];s.bossTrio=null;s.minions=[];s.victory=false;s.victoryDelay=0;
    s.stagePortal=null;s.finalBossList=[];s.phase='fighting';s.toSpawn=0;s.alive=0;
    s.waveTotal=1;s.waveQuota=1;s.batchSize=1;s.batchesSpawned=1;s.bossDefeated=false;
    s.finalChallenge=!!final;s.wave=final?50:(index+1)*10;
    s.theme=Math.floor((s.wave-1)/10)%window.THEMES.length;window.rebuildScenarioObstacles();
    s.player.action=null;s.player.hp=s.player.maxHp;s.player.x=s.player.y=1300;
    s.player.skillCd=[0,0,0];s.player.dashCd=0;
    if(final)window.spawnBoss(final,1,1,0);else window.spawnBoss();
    const preview=s.bosses[0];
    const place=window.resolveObstacles(s.player.x+280,s.player.y-120,preview.r);
    preview.x=place.x;preview.y=place.y;
    window.interPanel.style.display='none';window.debugPanel.open=!!window.debugToolsPaused;
    window.clearKeyboardInput();window.updateHud();window.focusGameCanvas();
  };

  const playableHeroes=new PlayableHeroes(scene,assets,{S,toX,toZ,scale:HERO_SCALE});
  const hero=assets.hero;hero.name='Jugador / modelo';hero.scale.setScalar(HERO_SCALE);scene.add(hero);
  hero.rotation.order='YXZ'; // inclinarse sobre el eje local, cualquiera sea la mira
  const heroParts=[];
  const heroSecondary=[];
  hero.traverse(o=>{if(['Head','Cape'].includes(o.userData.rigPart))heroSecondary.push({o,rotation:o.rotation.clone(),kind:o.userData.rigPart});});
  hero.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;
    heroParts.push({o,pos:o.position.clone(),rot:o.rotation.clone(),scale:o.scale.clone(),name:o.name});
  }});
  // Una sola arma rigida y un pivote a la altura de la mano. La orientacion
  // del filo usa el mismo angulo y progreso que el barrido que aplica dano.
  const axeParts=heroParts.filter(p=>p.name.startsWith('Hacha'));
  const axePivot=new THREE.Group();axePivot.name='Hacha / pivote';axePivot.position.set(0,1.04,0);hero.add(axePivot);
  const axeGrip=new THREE.Group();axeGrip.position.set(.70,0,.24);axePivot.add(axeGrip);
  hero.updateMatrixWorld(true);
  for(const part of axeParts)axeGrip.attach(part.o);
  const axeBlade=axeParts.find(p=>/hoja/i.test(p.name)).o;
  axeBlade.geometry.computeBoundingBox();
  const bladeCenter=axeBlade.geometry.boundingBox.getCenter(new THREE.Vector3());
  axeGrip.rotation.x=.95;hero.updateMatrixWorld(true);
  const bladeRest=hero.worldToLocal(axeBlade.localToWorld(bladeCenter.clone()));
  const bladeRestAngle=Math.atan2(bladeRest.x,bladeRest.z);
  axeGrip.rotation.x=0;
  const thrownAxeTemplate=axeGrip.clone(true),thrownAxes=[];
  const armParts=heroParts.filter(p=>/^(Brazo|Brazal|Guante)/.test(p.name));
  const legParts=heroParts.filter(p=>/^(Muslo|Greba|Bota|Rodillera)/.test(p.name));
  const armAxis=new THREE.Vector3(0,1,0),gripPosition=new THREE.Vector3();
  function poseArm(part,a,b){
    const delta=new THREE.Vector3().subVectors(b,a),direction=delta.clone().normalize();
    part.o.position.copy(a).add(b).multiplyScalar(.5);
    const restQ=new THREE.Quaternion().setFromEuler(part.rot);
    const restDirection=armAxis.clone().applyQuaternion(restQ);
    part.o.quaternion.setFromUnitVectors(restDirection,direction).multiply(restQ);
    part.o.geometry.computeBoundingBox();
    const restLength=part.o.geometry.boundingBox.max.y-part.o.geometry.boundingBox.min.y;
    part.o.scale.y=part.scale.y*delta.length()/Math.max(.001,restLength);
  }
  const cyan=new THREE.MeshBasicMaterial({color:'#66ddff',transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false});
  const selection=new THREE.Mesh(new THREE.RingGeometry(.56,.59,48),cyan);selection.scale.setScalar(HERO_SCALE);selection.rotation.x=-Math.PI/2;selection.position.y=.19;scene.add(selection);
  const reticle=new THREE.Mesh(new THREE.RingGeometry(.10,.125,24),new THREE.MeshBasicMaterial({color:'#f3ddad',side:THREE.DoubleSide,transparent:true,opacity:.7,depthWrite:false}));reticle.rotation.x=-Math.PI/2;scene.add(reticle);

  // Un grupo de instancias por material permite mostrar las oleadas sin clonar
  // decenas de nodos por enemigo. La animacion inicial es procedural.
  function instanceTemplate(model,kind){
    model.updateMatrixWorld(true);
    const factor=model.userData.boneScale??(model.children[0]?.scale.x||1);
    const groups=new Map();
    model.traverse(o=>{
      if(!o.isMesh)return;
      const g=o.geometry.clone().applyMatrix4(o.matrixWorld);
      for(const key of Object.keys(g.attributes))if(!['position','normal'].includes(key))g.deleteAttribute(key);
      if(!g.attributes.normal)g.computeVertexNormals();
      const ng=g.index?g.toNonIndexed():g;
      const material=o.material;
      ng.computeBoundingBox();
      const bone=enemyBone(o.name,ng.boundingBox.getCenter(new THREE.Vector3()),kind,factor);
      const key=bone.id+':'+material.uuid;
      if(!groups.has(key))groups.set(key,{material,bone,geos:[]});
      groups.get(key).geos.push(ng);
    });
    return [...groups.values()].map(({material,bone,geos})=>{
      const geometry=mergeGeometries(geos,false);
      for(const geo of geos)geo.dispose();
      const mesh=new THREE.InstancedMesh(geometry,material,2048);
      mesh.name='Enemigos / '+kind+' / '+bone.id+' / '+material.name;
      mesh.userData.walkBone=bone.id;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.count=0;
      mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;scene.add(mesh);return {mesh,bone,matrix:new THREE.Matrix4()};
    });
  }
  const casterModel=createSpecialEnemy('caster'),bomberModel=createSpecialEnemy('bomber');
  casterModel.userData.boneScale=bomberModel.userData.boneScale=1;
  const batches={imp:instanceTemplate(assets.imp,'imp'),hound:instanceTemplate(assets.hound,'hound'),brute:instanceTemplate(assets.brute,'brute'),caster:instanceTemplate(casterModel,'caster'),bomber:instanceTemplate(bomberModel,'bomber')};
  const dummy=new THREE.Object3D(),color=new THREE.Color();
  dummy.rotation.order='YXZ';
  const batchCounts={imp:0,hound:0,brute:0,caster:0,bomber:0};
  function enemy(e,boss=false){
    const type=['hound','caster','bomber'].includes(e.type)?e.type:(boss||e.type==='brute'?'brute':'imp');
    const index=batchCounts[type]++;
    if(index>=2048)return;
    const base=type==='hound'?16.25:type==='brute'?32.5:type==='caster'?28.75:type==='bomber'?25:18.75;
    const size=ACTOR_SCALE*THREE.MathUtils.clamp(e.r/base,.55,4.5);
    const t=window.state.time;
    if(!enemyMotions.has(e))enemyMotions.set(e,createMotion(e.x,e.y,t));
    const motion=updateMotion(enemyMotions.get(e),e.x,e.y,t,type==='hound'?.70:type==='brute'?.90:.60,e.speed||70,S);
    const bounce=(1-Math.cos(motion.phase*2))*.014*motion.blend;
    dummy.position.set(toX(e.x),.15+bounce*size+(e.leaping>0?.55*ACTOR_SCALE:0),toZ(e.y));
    const target=window.state.player;
    const heading=motion.blend>.1?Math.atan2(motion.dx,motion.dy):Math.atan2(target.x-e.x,target.y-e.y);
    motion.heading=heading;motion.scale=size;
    dummy.rotation.set(type==='hound'?.035*Math.sin(motion.phase*2)*motion.blend:0,heading,.025*Math.sin(motion.phase)*motion.blend);
    dummy.scale.setScalar(size);dummy.updateMatrix();
    const tint=e.flash>0?'#ffffff':e.type==='leaper'?'#6dd7a7':e.type==='goblin'?'#e6cc6f':'#ffffff';
    color.set(tint);
    for(const b of batches[type]){
      animateEnemyBone(b.matrix,dummy.matrix,b.bone,motion);
      b.mesh.setMatrixAt(index,b.matrix);b.mesh.setColorAt(index,color);
    }
  }

  // Recursos reutilizados para proyectiles, telegráficos y habilidades.
  const effectRoot=new THREE.Group();scene.add(effectRoot);
  const sphereGeo=new THREE.IcosahedronGeometry(1,1),boxGeo=new THREE.BoxGeometry(1,1,1);
  const discGeo=new THREE.CircleGeometry(1,64),ringGeo=new THREE.RingGeometry(.96,1,64);
  const geometryCache=new Map(),pools=new Map();let used=new Map();
  function effect(key,geo,hex,opacity=1,solid=false){
    if(!pools.has(key))pools.set(key,[]);
    const pool=pools.get(key),i=used.get(key)||0;used.set(key,i+1);
    if(!pool[i]){
      const mat=solid?new THREE.MeshStandardMaterial({color:hex,transparent:true,opacity,roughness:.95,depthWrite:false}):new THREE.MeshBasicMaterial({color:hex,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false});
      const mesh=new THREE.Mesh(geo,mat);mesh.name='Efecto / '+key;mesh.castShadow=solid;mesh.receiveShadow=solid;effectRoot.add(mesh);pool.push(mesh);
    }
    const mesh=pool[i];mesh.visible=true;mesh.material.color.set(hex);mesh.material.opacity=opacity;
    mesh.position.set(0,0,0);mesh.rotation.set(0,0,0);mesh.scale.set(1,1,1);return mesh;
  }
  function groundMark(x,y,r,hex,alpha=.4,ring=false,angle=0,arc=Math.PI*2,inner=0){
    let geo=ring?ringGeo:discGeo;
    if(arc<Math.PI*2-.01||inner){
      const quant=Math.max(1,Math.round(arc/(Math.PI*2)*96));
      const ratio=ring ? .96 : (inner?Math.round(inner/r*10)/10:0);
      const key=`${quant}:${ratio}`;
      if(!geometryCache.has(key))geometryCache.set(key,ratio?new THREE.RingGeometry(ratio,1,48,1,0,quant/96*Math.PI*2):new THREE.CircleGeometry(1,48,0,quant/96*Math.PI*2));
      geo=geometryCache.get(key);
    }
    const mesh=effect('ground:'+geo.uuid,geo,hex,alpha);
    mesh.position.set(toX(x),ring?.21:.195,toZ(y));mesh.rotation.set(Math.PI/2,0,angle);mesh.scale.setScalar(Math.max(.001,r*S));return mesh;
  }
  function ball(x,y,r,hex,height=.8){
    const m=effect('ball',sphereGeo,hex);m.position.set(toX(x),height,toZ(y));m.scale.setScalar(Math.max(.035,r*S));return m;
  }
  function beam(x,y,len,w,angle,hex,alpha=.6){
    const mesh=effect('beam',boxGeo,hex,alpha);
    mesh.position.set(toX(x)+Math.cos(angle)*len*S/2,.24,toZ(y)+Math.sin(angle)*len*S/2);
    mesh.scale.set(len*S,.04,w*S);mesh.rotation.y=-angle;
    return mesh;
  }
  function project(x,y,height=.2){return new THREE.Vector3(toX(x),height,toZ(y)).project(camera);}
  function screenPoint(x,y,height=.2){const v=project(x,y,height);return {x:(v.x+1)/2*window.W,y:(1-v.y)/2*window.H,visible:Math.abs(v.x)<1.1&&Math.abs(v.y)<1.1&&v.z>-1&&v.z<1};}
  const overlay=window.ctx;
  function goblinLocator(s){
    if(!s.running||s.over||window.paused||window.invOpen||window.debugToolsPaused)return;
    let goblin=null,nearest=Infinity;
    for(const enemy of s.enemies)if(enemy.type==='goblin'&&enemy.hp>0){const d=(enemy.x-s.player.x)**2+(enemy.y-s.player.y)**2;if(d<nearest){nearest=d;goblin=enemy;}}
    if(!goblin)return;
    const target=screenPoint(goblin.x,goblin.y,.35),w=window.W,h=window.H;
    if(target.x>=0&&target.x<=w&&target.y>=0&&target.y<=h)return;
    const origin=screenPoint(s.player.x,s.player.y,.2),dx=target.x-origin.x,dy=target.y-origin.y;
    const margin=window.TOUCH_MODE?40:32,left=margin,right=w-margin,top=margin+16,bottom=Math.max(top+12,h-(window.TOUCH_MODE?190:160));
    const ox=THREE.MathUtils.clamp(origin.x,left,right),oy=THREE.MathUtils.clamp(origin.y,top,bottom);
    const tx=dx>0?(right-ox)/dx:dx<0?(left-ox)/dx:Infinity,ty=dy>0?(bottom-oy)/dy:dy<0?(top-oy)/dy:Infinity;
    const edge=Math.max(0,Math.min(tx,ty)),x=ox+dx*edge,y=oy+dy*edge,ctx=window.locatorCtx;
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));ctx.lineWidth=2;ctx.strokeStyle='#40230d';ctx.fillStyle='#ffd26b';
    ctx.shadowColor='#ffac32';ctx.shadowBlur=8;ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(-9,-10);ctx.lineTo(-4,0);ctx.lineTo(-9,10);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
    ctx.save();ctx.font="700 11px 'Segoe UI',sans-serif";ctx.textAlign='center';ctx.fillStyle='#ffe6a1';ctx.shadowColor='#100914';ctx.shadowBlur=4;
    ctx.fillText('Duende',THREE.MathUtils.clamp(x,36,w-36),y+25);ctx.restore();
  }
  function label(text,x,y,height,hex='#eee',font=12){
    const p=screenPoint(x,y,height);if(!p.visible)return;
    overlay.font=`600 ${font}px 'Segoe UI',sans-serif`;overlay.textAlign='center';
    overlay.fillStyle=hex;overlay.shadowBlur=4;overlay.shadowColor='#000';overlay.fillText(text,p.x,p.y);overlay.shadowBlur=0;
  }
  function healthbar(e,boss=false){
    if(e.hp>=e.maxHp&&!boss)return;
    const height=paintedEnemies.heightFor(e)??(boss?content.bossHeight(e):e.type==='goblin'?content.krampusHeight(e):(.15+(e.type==='brute'?2.9:e.type==='hound'?1.45:1.9)*ACTOR_SCALE));
    const p=screenPoint(e.x,e.y,height);if(!p.visible)return;
    overlay.fillStyle='#05080ecc';overlay.fillRect(p.x-19,p.y-3,38,5);
    overlay.fillStyle=boss?'#e6a15c':'#d95553';overlay.fillRect(p.x-18,p.y-2,36*Math.max(0,e.hp/e.maxHp),3);
  }

  function render(){
    const s=window.state;if(!s)return;
    const menu=!document.getElementById('menu-screen').classList.contains('hidden');
    if(menu!==overview){overview=menu;resize();}
    const p=s.player,t=s.time;
    scenarios.sync();paintedMap.sync(api.scenario.id,heroStyle.value==='painted',t,api.scenario.palettes[api.scenario.id]);environment.setPainted(paintedMap.state.enabled);environment.update(t);
    chestButton.hidden=overview||menu||!s.running||s.over||window.paused||window.invOpen||!s.chests.some(c=>window.canOpenChest(c));
    if(s!==previousState){
      previousState=s;center.set(toX(p.x),0,toZ(p.y));heroMotion=createMotion(p.x,p.y,t);enemyMotions=new WeakMap();
      content.reset();
      for(const [key,pool] of pools)for(const m of pool)m.visible=false;
    }
    content.beginFrame(s,camera);
    const target=overview?new THREE.Vector3(0,0,0):new THREE.Vector3(toX(p.x),0,toZ(p.y));
    center.lerp(target,.16);
    camera.position.copy(center).add(offset);
    const shake=Math.min(s.shake||0,16)*.003;
    camera.position.x+=Math.sin(t*67)*shake;camera.position.y+=Math.cos(t*73)*shake*.6;
    camera.lookAt(center.x,center.y+.15,center.z);camera.updateMatrixWorld();
    sanctuaryDetails.update(t,paintedMap.state.enabled,camera);
    paintedWorld.update(s,t,overview,heroSprites.enabled,api.scenario.palettes[api.scenario.id]);content.paintedObjectsEnabled=paintedWorld.enabled;
    animatedWorld.setPainted(paintedWorld.enabled);animatedWorld.update(s,t,api.scenario.palettes[api.scenario.id]);
    paintedSkills.update(s,t,overview,heroStyle.value==='painted');
    basicGhost.update(s,overview,window.paused,window.invOpen);
    skillReadiness.update(s,t,overview,window.paused,window.invOpen);
    hostileProjectiles.update(overview||paintedSkills.enabled?[]:s.bossBullets,t);
    arrowProjectiles.update(overview||paintedSkills.enabled?[]:s.bullets,t);
    hero.visible=!overview&&s.weaponId==='axe';
    selection.visible=!overview;
    reticle.visible=!overview&&!window.paused&&!window.invOpen&&!s.over;
    const motion=updateMotion(heroMotion,p.x,p.y,t,.85,p.speed||135,S);
    const gait=Math.sin(motion.phase)*motion.blend;
    const action=s.weaponId==='axe'?skillPose(p.action,t):null;
    const sweep=s.weaponEffects.findLast(e=>e.kind==='axe-sweep'&&e.life>0);
    const recovery=sweep?(sweep.prog<1?1:Math.min(1,sweep.life/window.AXE_SWEEP_FADE)):0;
    const aimHeading=Math.atan2(p.aimX,p.aimY);
    const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
    const paintedAllies=heroSprites.enabled&&paintedEnemies.enabled&&s.minions.every(m=>m.life<=0||paintedEnemies.batches[m.archer?'skeleton_archer':'skeleton']);
    if(!heroSprites.enabled){
    hero.position.set(toX(p.x),.15+((1-Math.cos(motion.phase*2))*.025*motion.blend+Math.sin(t*2)*.006*(1-motion.blend)+(action?.crouch||0))*HERO_SCALE,toZ(p.y));
    hero.rotation.set(action?.lean||0,action?Math.PI/2-action.angle:aimHeading+(sweep?wrapAngle(Math.PI/2-(sweep.start+sweep.arc/2)-aimHeading)*recovery:0),action||sweep?0:gait*.02);
    hero.visible=hero.visible&&!(p.dashFx==='blink'&&p.dashTime>0);
    for(const part of heroParts){
      if(part.name.startsWith('Hacha'))continue;
      part.o.position.copy(part.pos);part.o.scale.copy(part.scale);
      part.o.rotation.copy(part.rot);
    }
    const forward=motion.dx*Math.sin(hero.rotation.y)+motion.dy*Math.cos(hero.rotation.y);
    const lateral=motion.dx*Math.cos(hero.rotation.y)-motion.dy*Math.sin(hero.rotation.y);
    for(const part of heroSecondary){
      part.o.rotation.copy(part.rotation);
      if(part.kind==='Head'){part.o.rotation.x+=Math.sin(t*1.8)*.012+motion.blend*.025;part.o.rotation.y+=Math.sin(t*.85)*.025*(1-motion.blend)-lateral*motion.blend*.035;}
      else{part.o.rotation.x+=motion.blend*.18+Math.sin(motion.phase*2)*.035*motion.blend;part.o.rotation.z+=gait*.055+Math.sin(t*1.4)*.014;}
    }
    for(const side of [-1,1]){
      const phase=motion.phase+(side<0?0:Math.PI);
      const stride=Math.cos(phase)*.40*motion.blend;
      const lift=Math.max(0,Math.sin(phase))*.18*motion.blend;
      const hip=new THREE.Vector3(side*.20,.94,0);
      const bodyRise=(hero.position.y-.15)/HERO_SCALE;
      const foot=new THREE.Vector3(side*.28+stride*lateral,.13+lift-bodyRise,.14+stride*forward);
      const knee=hip.clone().lerp(foot,.50);knee.z+=lift*.6;
      for(const part of legParts.filter(b=>Math.sign(b.pos.x)===side)){
        if(part.name.startsWith('Muslo'))poseArm(part,hip,knee);
        else if(part.name.startsWith('Greba'))poseArm(part,knee,foot.clone().add(new THREE.Vector3(0,.02,-.08)));
        else if(part.name.startsWith('Rodillera'))part.o.position.copy(knee).add(new THREE.Vector3(0,0,.10));
        else part.o.position.copy(foot);
      }
    }
    axeGrip.position.set(.70,0,.24-Math.cos(motion.phase+Math.PI)*.22*motion.blend);
    if(sweep)axeGrip.position.z=.24;
    axeGrip.rotation.x=.95*recovery;
    axePivot.rotation.y=sweep?wrapAngle(Math.PI/2-(sweep.start+sweep.arc*sweep.prog)-hero.rotation.y-bladeRestAngle)*recovery:0;
    if(action){axeGrip.position.fromArray(action.grip);axeGrip.rotation.x=action.tilt;axePivot.rotation.y=0;}
    for(const side of [-1,1]){
      const shoulder=new THREE.Vector3(side*.45,1.50,0);
      if(side>0||action?.kind==='axe-slam'){
        hero.updateMatrixWorld(true);axeGrip.getWorldPosition(gripPosition);hero.worldToLocal(gripPosition);
        if(side<0)gripPosition.add(new THREE.Vector3(-.08,-.08,0));
      }else gripPosition.set(-.69,1.04,.24-Math.cos(motion.phase)*.22*motion.blend);
      const elbow=shoulder.clone().lerp(gripPosition,.55);elbow.y-=.15;
      for(const part of armParts.filter(b=>Math.sign(b.pos.x)===side)){
        if(part.name.startsWith('Brazo'))poseArm(part,shoulder,elbow);
        else if(part.name.startsWith('Brazal'))poseArm(part,elbow,gripPosition);
        else part.o.position.copy(gripPosition);
      }
    }
    }
    playableHeroes.update(s,t,motion,overview,{skipHeroes:heroSprites.enabled,skipSummons:paintedAllies});
    if(heroSprites.update(s,t,motion,overview)){
      hero.visible=false;for(const rig of playableHeroes.heroes.values())rig.model.visible=false;
    }
    if(p.dashTime>0&&s.weaponId!=='staff'){
      const dashPulse=Math.sin(Math.PI*(1-p.dashTime/p.dashDur)),model=s.weaponId==='axe'?hero:playableHeroes.heroes.get(s.weaponId)?.model;
      if(model?.visible){model.rotation.y=Math.atan2(p.dashVX,p.dashVY);model.rotation.x=-dashPulse*.30;model.position.y+=dashPulse*.08;}
    }
    api.animation={heroPhase:motion.phase,heroBlend:motion.blend,action:action?.kind||null};
    api.sweepVisual=sweep?{angle:sweep.start+sweep.arc*sweep.prog,progress:sweep.prog}:null;
    selection.position.set(toX(p.x),.20,toZ(p.y));
    if(reticle.visible){const aim=api.aimWorld();if(aim)reticle.position.set(toX(aim.x),.21,toZ(aim.y));}
    for(const type of Object.keys(batchCounts))batchCounts[type]=0;
    paintedEnemies.begin(s,t);
    let paintedKrampusCount=0;
    for(const e of s.enemies)if(e.hp>0){
      if(e.type==='goblin'){if(!overview){if(paintedEnemies.put(e))paintedKrampusCount++;else content.krampus(e,t,p);}}
      else if(!paintedEnemies.put(e))enemy(e);
    }
    let paintedBossCount=0;
    if(!overview)for(const e of s.bosses)if(e.hp>0){
      if(paintedEnemies.put(e,e.def?.id))paintedBossCount++;else content.boss(e,t,p);
    }
    let paintedAllyCount=0;
    if(!overview&&heroSprites.enabled&&paintedEnemies.enabled&&s.weaponId==='necro')for(const m of s.minions)if(m.life>0){
      const kind=m.archer?'skeleton_archer':'skeleton';
      if(paintedAllies){if(paintedEnemies.put(m,kind))paintedAllyCount++;}else paintedEnemies.ensure(kind);
    }
    api.allyInstances=paintedAllyCount;
    paintedEnemies.finish();
    for(const [type,list] of Object.entries(batches))for(const {mesh} of list){mesh.count=Math.min(batchCounts[type],2048);if(mesh.count){mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor){mesh.instanceColor.clearUpdateRanges();mesh.instanceColor.addUpdateRange(0,mesh.count*3);mesh.instanceColor.needsUpdate=true;}}}
    enemySignals.update(s,t,overview);
    necroSignals.update(s,t,overview||paintedSkills.enabled);
    api.enemyInstances=paintedEnemies.count-paintedAllyCount+Object.values(batchCounts).reduce((sum,n)=>sum+n,0)+s.enemies.filter(e=>e.type==='goblin'&&e.hp>0).length+s.bosses.filter(e=>e.hp>0).length-paintedBossCount-paintedKrampusCount;
    used=new Map();
    for(const axe of thrownAxes)axe.visible=false;
    let thrownCount=0;
    if(!overview){
      goblinLocator(s);
      if(!paintedSkills.enabled){
      if(action?.kind==='axe-throw'&&action.flash>0){
        const burst=ball(p.x+p.aimX*38,p.y+p.aimY*38,12,'#ffe19a',.15+1.3*ACTOR_SCALE);
        burst.material.opacity=action.flash*.8;
      }
      const classFx={effect,groundMark,ball,beam,sphereGeo,boxGeo,ringGeo,S,toX,toZ};
      if(!s.over&&s.phase!=='intermission'&&['axe','necro'].includes(s.weaponId)){
        const necro=s.weaponId==='necro',arc=necro?window.NECRO_SWEEP_ARC:window.axeSweepArc(p.dmg),range=necro?window.NECRO_SWEEP_INNER+window.NECRO_SWEEP_LENGTH:window.axeSweepRange(p.dmg);
        if(arc<Math.PI*2-.01)groundMark(p.x,p.y,range,necro?'#a6e8b4':'#ffc38a',.10,true,Math.atan2(p.aimY,p.aimX)-arc/2,arc);
      }
      for(const b of s.bullets){
        if(b.kind==='axe'){
          if(!thrownAxes[thrownCount]){
            thrownAxes[thrownCount]=thrownAxeTemplate.clone(true);
            thrownAxes[thrownCount].name='Hacha arrojadiza / giro ambar';
            thrownAxes[thrownCount].traverse(o=>{
              if(o.isMesh&&/hoja|cabeza/.test(o.name)){
                o.material=o.material.clone();o.material.color.set('#ffd49a');
                o.material.emissive.set('#ff6b0c');o.material.emissiveIntensity=.9;o.material.metalness=.4;
              }
            });
            scene.add(thrownAxes[thrownCount]);
          }
          const axe=thrownAxes[thrownCount++];axe.visible=true;
          axe.position.set(toX(b.x),.15+.85*ACTOR_SCALE,toZ(b.y));
          axe.rotation.set(Math.PI/2,t*18,0);axe.scale.setScalar(ACTOR_SCALE*(b.r/25)*.65);
          for(const [angle,hex] of [[t*18,'#ff8b25'],[t*18+Math.PI,'#ffe19a']]){
            const trail=groundMark(b.x,b.y,b.r*1.05,hex,.62,false,angle,Math.PI*.72,b.r*.72);
            trail.position.y=axe.position.y;
          }
          continue;
        }
        if(b.kind!=='arrow')drawPlayerProjectile(b,t,classFx);
      }
      for(const e of s.weaponEffects){
        if(drawClassEffect(e,t,classFx))continue;
        if(e.kind==='axe-sweep'){
          const alpha=Math.min(1,e.life/(e.fadeTime||window.AXE_SWEEP_FADE));
          const angle=e.start+e.arc*e.prog;
          const tail=Math.max(e.start,angle-.55);
          const trailArc=Math.max(.015,angle-tail);
          const trail=groundMark(e.x,e.y,e.range,e.color,.35*alpha,false,tail,trailArc,e.inner||e.range*.78);
          trail.position.y=.15+1.35*ACTOR_SCALE;
          const edge=groundMark(e.x,e.y,e.range,e.edgeColor||'#ffe6c2',.85*alpha,true,tail,trailArc);
          edge.position.y=trail.position.y+.006;
        }else if(e.kind==='axe-slam'){
          if(!e.impacted){
            const charge=smooth((e.duration-e.life)/e.impactAt);
            groundMark(e.x,e.y,e.radius,'#ffbc66',.08+charge*.18,true);
            groundMark(e.x,e.y,25+charge*30,'#ffe5ac',charge*.55,true);
          }
        }else if(e.kind==='axe-ring'){
          drawGroundFracture(e,{effect,groundMark,beam,ball,toX,toZ,S});
        }else{
          groundMark(e.x,e.y,e.radius||e.range||35,e.color||'#d9b3ff',.35,true);
        }
      }
      }
      for(const e of s.enemies)if(e.type==='goblin'&&e.hp>0&&e.channeling){
        groundMark(e.x,e.y,65,'#d8b2ff',.65,true);
        const portal=effect('krampus-portal',ringGeo,'#f6c76b',.85);
        portal.position.set(toX(e.x),1.0,toZ(e.y));portal.scale.set(.55,.85,1);
        portal.rotation.y=Math.atan2(camera.position.x-portal.position.x,camera.position.z-portal.position.z);
      }
      // EnemySignals renders the full telegraph and active beam in both styles.
      content.pickups(s.orbs,t);
      for(const c of s.chests){
        content.chest(c,t);
        groundMark(c.x,c.y,38,'#edc476',.65,true);
      }
      if(s.stagePortal)groundMark(s.stagePortal.x,s.stagePortal.y,65,s.stagePortal.final?'#d2a2ff':'#65d7ff',.5,true);

    }
    for(const [key,pool] of pools)for(let i=used.get(key)||0;i<pool.length;i++)pool[i].visible=false;
    combatParticles.update(overview||paintedSkills.enabled?[]:s.particles);
    api.particleInstances=paintedSkills.enabled?(paintedSkills.counts[13]||0):combatParticles.mesh.count;
    content.finishFrame();
    renderer.render(scene,camera);
    overlay.clearRect(0,0,window.W,window.H);window.locatorCtx.clearRect(0,0,window.W,window.H);
    if(!overview){
      const layers=skillReadiness.damageLayers;
      if(layers)for(const band of layers.bands){
        label('×'+(Math.round(band.mult*10)/10),layers.target.x+layers.target.radius*band.fraction,layers.target.y,.31,'#ffe1a0',window.TOUCH_MODE?9:11);
      }
      for(const e of s.enemies)healthbar(e);
      for(const e of s.enemies)if(e.type==='goblin'&&e.hp>0){
        label(e.channeling?'Duende · portal '+Math.max(0,window.GOBLIN_PORTAL_CHANNEL-(e.portalTime||0)).toFixed(1)+' s':'Duende del tesoro',e.x,e.y,(paintedEnemies.heightFor(e)??content.krampusHeight(e))+.16,'#ffdb88',12);
      }
      for(const e of s.bosses)healthbar(e,true);
      if(window.debugMinionHp)for(const m of s.minions)if(m.life>0)healthbar(m);
      api.floatingLabels=Math.min(48,s.floaters.length);
      for(let i=Math.max(0,s.floaters.length-48);i<s.floaters.length;i++){const f=s.floaters[i];overlay.globalAlpha=Math.min(1,f.life/.4);label(f.text,f.wx,f.wy,.15+1.5*ACTOR_SCALE+(.9-f.life)*.8,f.color,13);}
      overlay.globalAlpha=1;
      for(const c of s.chests)if(!c.opened&&c.life>0)label(window.canOpenChest(c)?'E / clic · Abrir cofre':`Cofre · ${Math.ceil(c.life)} s`,c.x,c.y,1.05,'#ffe2a1',12);
      if(s.stagePortal)label(window.isNearStagePortal()?'E / Enter · Cruzar':'Portal a la siguiente etapa',s.stagePortal.x,s.stagePortal.y,2.8,'#d8edff',12);
      const dashHint=window.TOUCH_MODE?'ESQUIVE':'ESPACIO · ESQUIVE';
      dashLabel.textContent=p.dashCd>0?`${dashHint} ${p.dashCd.toFixed(1)} s`:`${dashHint} LISTO`;
    }else dashLabel.textContent='';
    api.frame++;api.drawCalls=renderer.info.render.calls;api.triangles=renderer.info.render.triangles;
  }
  // Sustituir exclusivamente el dibujo: menus, estadisticas, dano y oleadas
  // continúan en los scripts originales copiados al prototipo.
  window.draw=render;
  window.selectedWeaponId='axe';
  const visualQuality=createVisualQuality({renderer,scene,sun,onChange:value=>{const effects=value==='ultra'?'high':value;paintedSkills.setQuality(effects);environment.setQuality(effects);api.textureQuality.setQuality(value);}});api.visualQuality=visualQuality;
  api.ready=true;api.renderer=renderer;api.camera=camera;api.scene=scene;api.project=screenPoint;api.content=contentManifest;
  loading.hidden=true;playButtons.forEach(b=>b.disabled=false);
  // The main loop also presents the menu; avoid a second rendering scheduler.
  render();
}

export const ready=boot();
