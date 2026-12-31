import * as THREE from 'three';
import {spriteDirection} from './sprite-directions3d.js?v=5e393422133a';
import {walkCadence,paperWalkUniforms,attachPaperWalk} from './painted-walk3d.js?v=5e393422133a';
import {WEB_LIGHT} from './visual-quality3d.js?v=8217e0a98454';

const names={axe:'Bárbaro',bow:'Arquero',staff:'Mago',necro:'Nigromante'};
const HERO_SIZE=1.65*.70*1.05,TAU=Math.PI*2;

// Real illustrated animation frames in the existing 3D arena. Collision,
// targeting and skill simulation stay in world coordinates; only presentation
// changes. One shared deformable surface per hero; all vertex work stays on GPU.
export class PaintedHeroSprites{
  constructor(scene,{toX,toZ,right,down,camera=null,S=32/2600}){
    Object.assign(this,{scene,toX,toZ,right,down,camera,S});this.heroes=new Map();this.enabled=false;this.ready=false;this.loading=null;this.pose=null;this.anchors={};
    this.paperGeometry=new THREE.PlaneGeometry(1,1,WEB_LIGHT?20:40,WEB_LIGHT?24:40);this.presentations=new Map();this.baseTextures=new Map();this.scytheSheet=null;
  }
  load(){
    if(this.loading)return this.loading;
    this.loading=(async()=>{
      const response=await fetch(new URL('../assets/art/heroes/animacion-v03.json?v='+new URL(import.meta.url).searchParams.get('v'),import.meta.url));
      if(!response.ok)throw new Error('No se pudo cargar la alineación de los personajes.');
      this.anchors=await response.json();
      await Promise.all(Object.entries(names).map(async([id,label])=>{
      if(this.heroes.has(id))return;
      const texture=await new THREE.TextureLoader().loadAsync('assets/art/heroes/'+id+'-animado-v01.webp');
      texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
      // Ignore stray RGB in nearly transparent texels when filtering edges.
      texture.premultiplyAlpha=true;
      texture.repeat.set(.25,.125);texture.offset.set(0,.875);
      const material=new THREE.SpriteMaterial({map:texture,transparent:true,alphaTest:.12,depthWrite:false,toneMapped:false});
      attachPaperWalk(material,paperWalkUniforms());
      const sprite=new THREE.Sprite(material);sprite.name='Ilustrado animado / '+label;sprite.center.fromArray(this.anchors[id][0].center);sprite.scale.set(HERO_SIZE,HERO_SIZE,1);sprite.visible=false;
      sprite.geometry=this.paperGeometry;
      sprite.userData={kind:id,frame:0,row:0,baseSize:HERO_SIZE};this.scene.add(sprite);this.heroes.set(id,sprite);this.baseTextures.set(id,texture);
      }));
      const scytheResponse=await fetch(new URL('../assets/art/heroes/necro-siega-v01.json?v='+new URL(import.meta.url).searchParams.get('v'),import.meta.url));
      if(!scytheResponse.ok)throw new Error('No se pudo preparar la animación de Siega espectral.');
      const scythe=await scytheResponse.json(),texture=await new THREE.TextureLoader().loadAsync('assets/art/heroes/'+scythe.file);
      texture.colorSpace=THREE.SRGBColorSpace;texture.premultiplyAlpha=true;texture.repeat.set(.25,.125);texture.offset.set(0,.875);
      this.scytheSheet={texture,frames:scythe.frames};this.ready=true;
    })().catch(error=>{this.loading=null;throw error;});
    return this.loading;
  }
  update(state,time,motion,overview){
    for(const sprite of this.heroes.values())sprite.visible=false;
    if(!this.enabled||!this.ready||overview)return false;
    const sprite=this.heroes.get(state.weaponId),p=state.player;
    if(!sprite)return false;
    if(!this.baseTextures.has(state.weaponId))this.baseTextures.set(state.weaponId,sprite.material.map);
    if(this.pose?.state!==state){
      this.pose={state,time,x:p.x,y:p.y,phase:0,direction:null,attack:null,attackRow:0,strength:0,reach:0,contact:.50,cadence:0,mx:0,my:0};
      this.presentations.clear();
    }
    const pose=this.pose;
    if(time>pose.time){
      const dt=time-pose.time,mx=p.x-pose.x,my=p.y-pose.y,distance=Math.hypot(mx,my);
      const valid=distance<=180&&dt<=.35&&!(p.dashTime>0);
      if(!valid){pose.phase=0;pose.strength=0;pose.reach=0;pose.cadence=0;}
      else{
        const speed=distance/dt,targetCadence=distance>.001?walkCadence(speed):0;
        const previousCadence=pose.cadence,e=Math.exp(-dt/.10);
        pose.cadence=targetCadence+(previousCadence-targetCadence)*e;
        // Exact exponential integral: easing does not depend on render FPS.
        const cycles=targetCadence*dt+(previousCadence-targetCadence)*.10*(1-e);
        pose.phase=(pose.phase+cycles*TAU)%TAU;
        if(distance>.001){
          const contact=THREE.MathUtils.clamp((state.weaponId==='bow'?.30:.40)*targetCadence/(speed*this.S),.16,.56);
          const reach=Math.min(state.weaponId==='bow'?.14:.20,speed*this.S*contact/targetCadence*.5),ease=1-Math.exp(-dt*14);
          pose.contact+=(contact-pose.contact)*ease;pose.reach+=(reach-pose.reach)*ease;
          pose.mx+=(mx/distance-pose.mx)*ease;pose.my+=(my/distance-pose.my)*ease;
        }
        const target=motion.blend;
        pose.strength+=(target-pose.strength)*(1-Math.exp(-dt*14));
        if(pose.strength<.0001)pose.strength=0;
      }
      pose.time=time;pose.x=p.x;pose.y=p.y;
    }
    const dx=p.aimX*this.right.x+p.aimY*this.right.z,dy=p.aimX*this.down.x+p.aimY*this.down.z;
    pose.direction=spriteDirection(dx,dy,pose.direction);
    const action=p.action&&time-p.action.startedAt>=0&&time-p.action.startedAt<p.action.duration?p.action:null;
    let scytheSweep=null;
    if(state.weaponId==='necro'){
      // Finish the visible stroke when cooldown upgrades create overlapping
      // sweeps; repeatedly selecting a fresh windup would freeze the weapon.
      const held=pose.scytheSweep;
      scytheSweep=held&&held.life>0&&state.weaponEffects.includes(held)?held:state.weaponEffects.findLast(e=>e.kind==='axe-sweep'&&e.life>0);
      pose.scytheSweep=scytheSweep;
    }
    if(state.weaponId==='axe'){
      const held=pose.axeSweep;
      pose.axeSweep=held&&held.life>0&&state.weaponEffects.includes(held)?held:state.weaponEffects.findLast(e=>e.kind==='axe-sweep'&&e.life>0);
    }
    const sweep=scytheSweep||(state.weaponId==='axe'?pose.axeSweep:null)||state.weaponEffects.findLast(e=>e.kind==='axe-sweep'&&e.life>0&&e.duration-e.life<(e.windup||0)+e.sweepTime);
    const attack=scytheSweep||(action?.skillIndex>0?action:state.weaponId==='axe'&&pose.axeSweep?pose.axeSweep:action&&action.kind!=='necro-sweep'?action:sweep||action),scythe=scytheSweep&&this.scytheSheet;
    let progress=0;
    if(attack){
      progress=scythe?(scytheSweep.duration-scytheSweep.life)/scytheSweep.duration:attack===sweep?(sweep.duration-sweep.life)/((sweep.windup||0)+sweep.sweepTime):(time-action.startedAt)/action.duration;
      if(pose.attack!==attack){
        const angle=attack===sweep?sweep.start+sweep.arc/2:action.angle;
        const ax=Number.isFinite(angle)?Math.cos(angle):p.aimX,ay=Number.isFinite(angle)?Math.sin(angle):p.aimY;
        pose.attackRow=spriteDirection(ax*this.right.x+ay*this.right.z,ax*this.down.x+ay*this.down.z);
      }
    }
    pose.attack=attack;
    const dashing=p.dashTime>0&&state.weaponId!=='staff',dashProgress=dashing?1-p.dashTime/p.dashDur:0,dashPulse=Math.sin(Math.PI*dashProgress);
    const dashX=p.dashVX*this.right.x+p.dashVY*this.right.z,dashY=p.dashVX*this.down.x+p.dashVY*this.down.z;
    const row=dashing?spriteDirection(dashX,dashY):attack?pose.attackRow:pose.direction,walking=motion.blend>.15;
    let stage=attack?(progress<.08?'windup':progress>.82?'recover':'attack'):walking?'walk':'idle';
    // Keep one registered drawing: the GPU moves each leg continuously instead
    // of snapping between idle and two inconsistent walking illustrations.
    let frame=attack&&stage==='attack'?3:0,sheet='base',frames=this.anchors[state.weaponId],texture=this.baseTextures.get(state.weaponId);
    if(state.weaponId==='axe'&&attack){stage=progress<.2?'windup':progress<.64?'attack':'recover';frame=stage==='attack'?3:0;}
    if(state.weaponId==='bow'&&walking){frame=0;stage='walk';}
    if(scythe){
      const age=scytheSweep.duration-scytheSweep.life,windup=scytheSweep.windup||0,active=(age-windup)/scytheSweep.sweepTime;
      stage=age<windup?'windup':active<1?'attack':'recover';
      frame=stage==='windup'?0:stage==='recover'?3:active<.5?1:2;
      sheet='scythe';frames=scythe.frames;texture=scythe.texture;
    }
    if(dashing){frame=0;sheet='base';frames=this.anchors[state.weaponId];texture=this.baseTextures.get(state.weaponId);stage='dash';}
    const pulse=attack?Math.sin(Math.PI*THREE.MathUtils.clamp(progress,0,1)):0;
    const uniforms=sprite.material.userData.paperWalk||(sprite.material.userData.paperWalk=paperWalkUniforms());
    const anchor=frames[row*4+frame];
    let previous=this.presentations.get(state.weaponId);
    if(!previous){
      previous={row,frame,sheet,texture,anchor,sourceAnchor:anchor,sourceIndex:row*4+frame,transitionStart:time-.2,transitionDuration:.085};this.presentations.set(state.weaponId,previous);
      uniforms.paperPreviousOffset.value.set(frame*.25,(7-row)*.125);uniforms.paperPreviousAnchor.value.fromArray(anchor.center);
      uniforms.paperPreviousMap.value=texture;
    }else if(previous.row!==row||previous.frame!==frame||previous.sheet!==sheet){
      previous.sourceIndex=previous.row*4+previous.frame;
      previous.sourceAnchor=previous.anchor;
      uniforms.paperPreviousOffset.value.set(previous.frame*.25,(7-previous.row)*.125);
      uniforms.paperPreviousAnchor.value.fromArray(previous.anchor.center);uniforms.paperPreviousMap.value=previous.texture;
      previous.transitionStart=time;previous.transitionDuration=scythe||previous.sheet==='scythe'?.065:previous.row!==row?.10:state.weaponId==='axe'?.11:.075;
    }
    uniforms.paperMix.value=THREE.MathUtils.smoothstep((time-previous.transitionStart)/previous.transitionDuration,0,1);
    previous.row=row;previous.frame=frame;previous.sheet=sheet;previous.texture=texture;previous.anchor=anchor;
    uniforms.paperAnchor.value.fromArray(anchor.center);
    const source=previous.sourceAnchor,mix=uniforms.paperMix.value;
    const displayScale=THREE.MathUtils.lerp(source.scale||1,anchor.scale||1,mix),sourceRatio=(source.scale||1)/displayScale;
    uniforms.paperPreviousScale.value=displayScale/(source.scale||1);
    const shiftX=anchor.center[0]-source.center[0]*sourceRatio,shiftY=anchor.center[1]-source.center[1]*sourceRatio;
    const a=source.legs,b=anchor.legs;
    uniforms.paperLegs.value.set(THREE.MathUtils.lerp(a[0]*sourceRatio+shiftX,b[0],mix),THREE.MathUtils.lerp(a[1]*sourceRatio+shiftX,b[1],mix),THREE.MathUtils.lerp(a[2]*sourceRatio+shiftY,b[2],mix),THREE.MathUtils.lerp(a[3]*sourceRatio+shiftY,b[3],mix));
    uniforms.paperWidth.value=THREE.MathUtils.lerp(source.legs[4]*sourceRatio,anchor.legs[4],mix);
    uniforms.paperPhase.value=pose.phase/TAU;uniforms.paperBlend.value=pose.strength*(state.weaponId==='axe'&&attack?.kind==='axe-sweep' ? .35 : 1);uniforms.paperReach.value=pose.reach;uniforms.paperContact.value=pose.contact;
    uniforms.paperFootLift.value=state.weaponId==='bow'?.026:.035;
    uniforms.paperDash.value.set(dashX,dashY,dashPulse,dashing?1:0);
    uniforms.paperRecoil.value=state.weaponId==='bow'&&walking?pulse*.018:0;
    const strike=state.weaponId==='axe'&&attack&&!dashing?(progress<.2?-.5*THREE.MathUtils.smoothstep(progress,0,.2):progress<.64?THREE.MathUtils.lerp(-.5,1,THREE.MathUtils.smoothstep(progress,.2,.64)):1-THREE.MathUtils.smoothstep(progress,.64,1)):0;
    uniforms.paperStrike.value.set(strike,dx<0?-1:1);
    uniforms.paperGround.value.set(pose.mx,0,pose.my);uniforms.paperUp.value.set(0,1,0);
    if(this.camera){const length=uniforms.paperGround.value.length();uniforms.paperGround.value.transformDirection(this.camera.matrixWorldInverse).multiplyScalar(length);uniforms.paperUp.value.transformDirection(this.camera.matrixWorldInverse);}
    sprite.material.map=texture;texture.offset.set(frame*.25,(7-row)*.125);
    sprite.center.fromArray(anchor.center);
    sprite.material.rotation=dashing?-dashX*dashPulse*.16:attack?-(pose.attackRow%2===0?1:-1)*pulse*.015:0;
    sprite.scale.set(HERO_SIZE*displayScale,HERO_SIZE*displayScale,1);
    sprite.position.set(this.toX(p.x),.195+dashPulse*.065,this.toZ(p.y));
    sprite.visible=!(p.dashFx==='blink'&&p.dashTime>0);
    Object.assign(sprite.userData,{row,frame,sheet,stage,action:!!attack,walkPhase:pose.phase,cadence:pose.cadence,walkStrength:pose.strength});
    return true;
  }
}
