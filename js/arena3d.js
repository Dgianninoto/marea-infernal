import * as THREE from 'three';
import {installTextureQuality} from './texture-quality3d.js?v=fe3e23c05572';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createEnemySignals} from './enemy-signals3d.js?v=fe3e23c05572';
import {PaintedHeroSprites} from './painted-hero-sprites3d.js?v=fe3e23c05572';
import {PaintedEnemies} from './painted-enemies3d.js?v=fe3e23c05572';
import {createPaintedMap} from './painted-map3d.js?v=8217e0a98454';
import {createSanctuaryDetails} from './sanctuary-details3d.js?v=8217e0a98454';
import {createPaintedSkills} from './painted-skills3d.js?v=8217e0a98454';
import {createPaintedWorld} from './painted-world3d.js?v=fe3e23c05572';
import {createVisualQuality,WEB_LIGHT} from './visual-quality3d.js?v=fe3e23c05572';
import {createBasicAttackGhost,createSkillReadiness} from './basic-attack-ghost3d.js?v=fe3e23c05572';
import {createMotion,updateMotion} from './animation.js?v=fe3e23c05572';
import {WorldContent} from './content3d.js?v=fe3e23c05572';
import {createInfernalEnvironment} from './environment3d.js?v=fe3e23c05572';
import {createScenarios} from './scenarios3d.js?v=fe3e23c05572';
import {createBrazierLights} from './brazier-lights3d.js?v=fe3e23c05572';

// El combate sigue en las coordenadas originales; Blender usa metros.
const S=32/2600, HALF=1300;
const ACTOR_SCALE=.5;
const HERO_SCALE=ACTOR_SCALE*1.05;
const toX=x=>(x-HALF)*S;
const toZ=y=>(y-HALF)*S;
const loading=document.getElementById('loading-3d');
const status=document.getElementById('loading-status');
const playButtons=[...document.querySelectorAll('[data-weapon]')];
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
  let viewHeight=16,overview=true,previousState=null,heroMotion=null;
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
  status.textContent='Preparando el escenario…';
  const arena=await loader.loadAsync('assets/3d/'+manifest.models.arena);
  const assets={arena:arena.scene};
  assets.arena.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=true;
    for(const m of (Array.isArray(o.material)?o.material:[o.material])){
      if(m.emissiveIntensity>3)m.emissiveIntensity=2.0;
      // Los materiales procedurales se representan con su color base exportado.
    }
  }});
  status.textContent='Preparando los personajes dibujados…';
  const heroSprites=new PaintedHeroSprites(scene,{toX,toZ,right,down,camera,S});api.heroSprites=heroSprites;
  heroSprites.enabled=true;api.heroStyle='painted';await heroSprites.load();
  status.textContent='Preparando los enemigos ilustrados…';
  const paintedEnemies=new PaintedEnemies(scene,{S,toX,toZ,right,down,camera});api.paintedEnemies=paintedEnemies;
  paintedEnemies.enabled=true;await paintedEnemies.load();
  status.textContent='Preparando la piedra pintada del santuario…';
  const paintedMap=await createPaintedMap(assets.arena);api.paintedMap=paintedMap;
  scene.add(assets.arena);
  const environment=createInfernalEnvironment(scene,{paintedLava:paintedMap.lavaTexture});
  const sanctuaryDetails=await createSanctuaryDetails(scene);api.sanctuaryDetails=sanctuaryDetails;
  const content=new WorldContent(scene,{S,toX,toZ});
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
  const brazierLights=createBrazierLights(scene,manifest);
  const paintedWorld=await createPaintedWorld(scene,{S,toX,toZ,camera,manifest});api.paintedWorld=paintedWorld;
  const paintedSkills=await createPaintedSkills(scene,{S,toX,toZ,camera});api.paintedSkills=paintedSkills;
  const basicGhost=createBasicAttackGhost(scene,{S,toX,toZ});api.basicGhost=basicGhost;
  const skillReadiness=createSkillReadiness(scene,{S,toX,toZ});api.skillReadiness=skillReadiness;
  const enemySignals=createEnemySignals(scene,{S,toX,toZ,poseFor:e=>paintedEnemies.poses.get(e)});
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

  const cyan=new THREE.MeshBasicMaterial({color:'#66ddff',transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false});
  const selection=new THREE.Mesh(new THREE.RingGeometry(.56,.59,48),cyan);selection.scale.setScalar(HERO_SCALE);selection.rotation.x=-Math.PI/2;selection.position.y=.19;scene.add(selection);
  const reticle=new THREE.Mesh(new THREE.RingGeometry(.10,.125,24),new THREE.MeshBasicMaterial({color:'#f3ddad',side:THREE.DoubleSide,transparent:true,opacity:.7,depthWrite:false}));reticle.rotation.x=-Math.PI/2;scene.add(reticle);

  // Recursos reutilizados para proyectiles, telegráficos y habilidades.
  const effectRoot=new THREE.Group();scene.add(effectRoot);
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
  function project(x,y,height=.2){return new THREE.Vector3(toX(x),height,toZ(y)).project(camera);}
  function screenPoint(x,y,height=.2){const v=project(x,y,height);return {x:(v.x+1)/2*window.W,y:(1-v.y)/2*window.H,visible:Math.abs(v.x)<1.1&&Math.abs(v.y)<1.1&&v.z>-1&&v.z<1};}
  const overlay=window.ctx;
  let locatorTarget=null,locatorDistant=false;
  function goblinLocator(s){
    if(!s.running||s.over||window.paused||window.invOpen||window.debugToolsPaused)return;
    let goblin=null,nearest=Infinity;
    for(const enemy of s.enemies)if(enemy.type==='goblin'&&enemy.hp>0){const d=(enemy.x-s.player.x)**2+(enemy.y-s.player.y)**2;if(d<nearest){nearest=d;goblin=enemy;}}
    if(!goblin){locatorTarget=null;locatorDistant=false;return;}
    // Distancia del mundo: el zoom no cambia cuándo perdemos la cercanía.
    if(locatorTarget!==goblin){locatorTarget=goblin;locatorDistant=nearest>360**2;}
    else if(nearest>360**2)locatorDistant=true;
    else if(nearest<280**2)locatorDistant=false;
    const w=window.W,h=window.H,margin=window.TOUCH_MODE?30:28;
    const left=margin,right=w-margin,top=margin+24;
    const hudSpace=window.TOUCH_MODE?(h<500?98:205):145;
    const bottom=Math.max(top+12,h-hudSpace);
    const target=screenPoint(goblin.x,goblin.y,paintedEnemies.heightFor(goblin)+.2);
    const onScreen=target.x>=left&&target.x<=right&&target.y>=top+28&&target.y<=bottom;
    if(onScreen&&!locatorDistant)return;
    let x,y,angle;
    if(onScreen){
      // Sobre su cabeza cuando aún se ve, pero ya se alejó del personaje.
      x=target.x;y=target.y-24;angle=Math.PI/2;
    }else{
      // La dirección se proyecta con la cámara isométrica, no con los ejes del mapa.
      const origin=screenPoint(s.player.x,s.player.y,.2),dx=target.x-origin.x,dy=target.y-origin.y;
      if(Math.abs(dx)+Math.abs(dy)<.001)return;
      const ox=THREE.MathUtils.clamp(origin.x,left,right),oy=THREE.MathUtils.clamp(origin.y,top,bottom);
      const tx=dx>0?(right-ox)/dx:dx<0?(left-ox)/dx:Infinity,ty=dy>0?(bottom-oy)/dy:dy<0?(top-oy)/dy:Infinity;
      const edge=Math.max(0,Math.min(tx,ty));x=ox+dx*edge;y=oy+dy*edge;angle=Math.atan2(dy,dx);
    }
    const ctx=window.locatorCtx;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.lineWidth=2;ctx.strokeStyle='#40230d';ctx.fillStyle='#ffd26b';
    ctx.shadowColor='#ffac32';ctx.shadowBlur=8;ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(-9,-10);ctx.lineTo(-4,0);ctx.lineTo(-9,10);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
    const tiles=Math.max(1,Math.round(Math.sqrt(nearest)/window.BALDOSA_PX));
    const labelY=onScreen||y>h/2?y-19:y+27;
    ctx.save();ctx.font="700 11px 'Segoe UI',sans-serif";ctx.textAlign='center';ctx.fillStyle='#ffe6a1';ctx.strokeStyle='#160d18';ctx.lineWidth=3;ctx.lineJoin='round';
    const caption='Duende · '+tiles+' bald.',labelX=THREE.MathUtils.clamp(x,75,Math.max(75,w-75));
    ctx.strokeText(caption,labelX,labelY);ctx.fillText(caption,labelX,labelY);ctx.restore();
  }
  function label(text,x,y,height,hex='#eee',font=12){
    const p=screenPoint(x,y,height);if(!p.visible)return;
    overlay.font=`600 ${font}px 'Segoe UI',sans-serif`;overlay.textAlign='center';
    overlay.fillStyle=hex;overlay.shadowBlur=4;overlay.shadowColor='#000';overlay.fillText(text,p.x,p.y);overlay.shadowBlur=0;
  }
  function healthbar(e,boss=false){
    if(e.hp>=e.maxHp&&!boss)return;
    const height=paintedEnemies.heightFor(e);
    const p=screenPoint(e.x,e.y,height);if(!p.visible)return;
    overlay.fillStyle='#05080ecc';overlay.fillRect(p.x-19,p.y-3,38,5);
    overlay.fillStyle=boss?'#e6a15c':'#d95553';overlay.fillRect(p.x-18,p.y-2,36*Math.max(0,e.hp/e.maxHp),3);
  }

  function render(){
    const s=window.state;if(!s)return;
    const menu=!document.getElementById('menu-screen').classList.contains('hidden');
    if(menu!==overview){overview=menu;resize();}
    const p=s.player,t=s.time;
    scenarios.sync();paintedMap.sync(api.scenario.id,true,t,api.scenario.palettes[api.scenario.id]);environment.setPainted(paintedMap.state.enabled);environment.update(t);
    chestButton.hidden=overview||menu||!s.running||s.over||window.paused||window.invOpen||!s.chests.some(c=>window.canOpenChest(c));
    if(s!==previousState){
      previousState=s;center.set(toX(p.x),0,toZ(p.y));heroMotion=createMotion(p.x,p.y,t);
      for(const pool of pools.values())for(const m of pool)m.visible=false;
    }
    content.beginFrame(s,camera);
    const target=overview?new THREE.Vector3(0,0,0):new THREE.Vector3(toX(p.x),0,toZ(p.y));
    center.lerp(target,.16);
    camera.position.copy(center).add(offset);
    const shake=Math.min(s.shake||0,16)*.003;
    camera.position.x+=Math.sin(t*67)*shake;camera.position.y+=Math.cos(t*73)*shake*.6;
    camera.lookAt(center.x,center.y+.15,center.z);camera.updateMatrixWorld();
    sanctuaryDetails.update(t,paintedMap.state.enabled,camera);
    paintedWorld.update(s,t,overview,true,api.scenario.palettes[api.scenario.id]);
    brazierLights.update(t,api.scenario.palettes[api.scenario.id]);
    paintedSkills.update(s,t,overview,true);
    basicGhost.update(s,overview,window.paused,window.invOpen);
    skillReadiness.update(s,t,overview,window.paused,window.invOpen);
    selection.visible=!overview;
    reticle.visible=!overview&&!window.paused&&!window.invOpen&&!s.over;
    const motion=updateMotion(heroMotion,p.x,p.y,t,.85,p.speed||135,S);
    heroSprites.update(s,t,motion,overview);
    api.animation={heroPhase:motion.phase,heroBlend:motion.blend,action:p.action?.kind||null};
    selection.position.set(toX(p.x),.20,toZ(p.y));
    if(reticle.visible){const aim=api.aimWorld();if(aim)reticle.position.set(toX(aim.x),.21,toZ(aim.y));}
    paintedEnemies.prepareStage(s.wave,s.finalChallenge);
    paintedEnemies.begin(s,t);
    if(!overview){
      for(const e of s.enemies)if(e.hp>0)paintedEnemies.put(e);
      for(const e of s.bosses)if(e.hp>0)paintedEnemies.put(e,e.def.id);
      let allies=0;
      if(s.weaponId==='necro')for(const m of s.minions)if(m.life>0&&paintedEnemies.put(m,m.archer?'skeleton_archer':'skeleton'))allies++;
      api.allyInstances=allies;
    }else api.allyInstances=0;
    paintedEnemies.finish();
    api.enemyInstances=paintedEnemies.count-api.allyInstances;
    enemySignals.update(s,t,overview);
    used=new Map();
    if(!overview){
      for(const e of s.enemies)if(e.type==='goblin'&&e.hp>0&&e.channeling){
        groundMark(e.x,e.y,65,'#d8b2ff',.65,true);
        const portal=effect('krampus-portal',ringGeo,'#f6c76b',.85);
        portal.position.set(toX(e.x),1.0,toZ(e.y));portal.scale.set(.55,.85,1);
        portal.rotation.y=Math.atan2(camera.position.x-portal.position.x,camera.position.z-portal.position.z);
      }
      // Las señales de peligro se conservan sobre los sprites ilustrados.
      content.pickups(s.orbs,t);
      for(const c of s.chests){
        content.chest(c);
        groundMark(c.x,c.y,38,'#edc476',.65,true);
      }
      if(s.stagePortal)groundMark(s.stagePortal.x,s.stagePortal.y,65,s.stagePortal.final?'#d2a2ff':'#65d7ff',.5,true);

    }
    for(const [key,pool] of pools)for(let i=used.get(key)||0;i<pool.length;i++)pool[i].visible=false;
    api.particleInstances=paintedSkills.counts[13]||0;
    content.finishFrame();
    renderer.render(scene,camera);
    overlay.clearRect(0,0,window.W,window.H);window.locatorCtx.clearRect(0,0,window.W,window.H);
    if(!overview){
      goblinLocator(s);
      const layers=skillReadiness.damageLayers;
      if(layers)for(const band of layers.bands){
        label('×'+(Math.round(band.mult*10)/10),layers.target.x+layers.target.radius*band.fraction,layers.target.y,.31,'#ffe1a0',window.TOUCH_MODE?9:11);
      }
      for(const e of s.enemies)healthbar(e);
      for(const e of s.enemies)if(e.type==='goblin'&&e.hp>0){
        label(e.channeling?'Duende · portal '+Math.max(0,window.GOBLIN_PORTAL_CHANNEL-(e.portalTime||0)).toFixed(1)+' s':'Duende del tesoro',e.x,e.y,paintedEnemies.heightFor(e)+.16,'#ffdb88',12);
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
  api.ready=true;api.renderer=renderer;api.camera=camera;api.scene=scene;api.project=screenPoint;api.content=paintedEnemies.definitions;
  loading.hidden=true;playButtons.forEach(b=>b.disabled=b.hasAttribute('data-weapon')&&!b.dataset.weapon);
  // The main loop also presents the menu; avoid a second rendering scheduler.
  render();
}

export const ready=boot();
