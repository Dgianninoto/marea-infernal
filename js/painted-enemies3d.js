import * as THREE from 'three';
import {spriteDirection} from './sprite-directions3d.js?v=fe3e23c05572';
import {WEB_LIGHT} from './visual-quality3d.js?v=8217e0a98454';

const CAPACITY=2048;
const DEFAULT_GAITS={
  imp:{base:1,limit:2.5,speed:80,reach:.16},
  hound:{base:1.4,limit:3,speed:120,reach:.12},
  brute:{base:.65,limit:1.6,speed:60,reach:.14},
  leaper:{base:1.1,limit:2.8,speed:110,reach:.16},
  bomber:{base:.8,limit:1.9,speed:70,reach:.13},
  caster:{base:.9,limit:2,speed:70,reach:.11}
};
const vertexShader=`
attribute vec3 enemyCenter;
attribute vec3 enemyStyle;
attribute vec4 enemyFrame, enemyAnchor, enemyFeetX, enemyFeetY, enemyFeetExtra, enemyMotion, enemyGait, enemyAction;
uniform mat3 viewRotation;
uniform float quadruped, legCount, gameTime, bodyWeight, footLift, hasTail;
varying vec2 paintUv, paintOrigin, previousPoint, previousOffset, paintStyle;
vec4 foot(float fx,float fy,float cycle,vec2 point){
  float ankle=fy+0.055;
  float amount=clamp((enemyGait.z-point.y)/max(.025,enemyGait.z-ankle),0.,1.);
  float hipX=(enemyFeetX.x+enemyFeetX.y+enemyFeetX.z+enemyFeetX.w)*.25;
  float centerX=mix(fx,hipX,(1.-amount)*(.30-quadruped*.25));
  float mask=(1.-smoothstep(enemyGait.w*.92,enemyGait.w*1.15,abs(point.x-centerX)))*amount*amount;
  float q=fract(cycle),contact=enemyMotion.w,s=clamp((q-contact)/(1.-contact),0.,1.);
  float join=s*(1.-s),tangent=-2.*(1.-contact)/contact;
  float travel=q<contact?1.-2.*q/contact:-1.+2.*smoothstep(0.,1.,s)+tangent*join*(1.-2.*s)*exp(-12.*join);
  float lift=sin(s*3.14159265);lift*=lift;
  vec3 ground=viewRotation*vec3(enemyMotion.x,0.,enemyMotion.y),up=viewRotation*vec3(0.,1.,0.);
  vec3 shift=ground*travel*enemyMotion.z+up*lift*enemyStyle.x*footLift;
  shift.x+=(hipX-fx)*enemyStyle.x*.25*(1.-quadruped)*(1.-bodyWeight*.45);
  return vec4(shift*mask,mask);
}
void main(){
  paintUv=(uv+enemyFrame.xy)*vec2(.25,.125);
  paintOrigin=enemyFrame.xy*vec2(.25,.125);
  previousPoint=uv+enemyAnchor.zw-enemyAnchor.xy;
  previousOffset=enemyFrame.zw*vec2(.25,.125);
  paintStyle=enemyStyle.yz;
  vec4 mv=modelViewMatrix*vec4(enemyCenter,1.);
  mv.xy+=(uv-enemyAnchor.xy)*enemyStyle.x;
  vec4 feet=foot(enemyFeetX.x,enemyFeetY.x,enemyGait.y,uv);
  feet+=foot(enemyFeetX.y,enemyFeetY.y,enemyGait.y+.5,uv);
  if(quadruped>.5){
    feet+=foot(enemyFeetX.z,enemyFeetY.z,enemyGait.y+.5,uv);
    feet+=foot(enemyFeetX.w,enemyFeetY.w,enemyGait.y,uv);
  }
  if(legCount>4.5){
    feet+=foot(enemyFeetExtra.x,enemyFeetExtra.y,enemyGait.y,uv);
    feet+=foot(enemyFeetExtra.z,enemyFeetExtra.w,enemyGait.y+.5,uv);
  }
  if(legCount>.5)mv.xyz+=feet.xyz/max(1.,feet.w)*enemyGait.x;
  float row=7.-enemyFrame.y;float facingRight=row<4.?1.-mod(row,2.):row==7.?1.:0.;
  float tail=facingRight>.5?1.-smoothstep(.16,.30,uv.x):smoothstep(.70,.84,uv.x);
  tail*=smoothstep(.20,.36,uv.y)*(1.-smoothstep(.58,.76,uv.y));
  if(hasTail>.5)mv.x+=tail*sin(gameTime*3.+enemyGait.y*6.2831853)*enemyStyle.x*.006;
  if(bodyWeight>.5){
    float torso=smoothstep(enemyGait.z,enemyGait.z+.28,uv.y);
    mv.x+=sin(enemyGait.y*6.2831853)*enemyStyle.x*.006*enemyGait.x*torso;
    float settle=-abs(sin(enemyGait.y*12.56637))*enemyStyle.x*.006*enemyGait.x;

    mv.xyz+=(viewRotation*vec3(0.,settle,0.))*torso;
  }
  // Small continuous anticipation/follow-through, pivoting above planted feet.
  float upperBody=smoothstep(enemyGait.z-.02,enemyGait.z+.32,uv.y);
  float breath=sin(gameTime*(1.9-bodyWeight*.25)+enemyGait.y*6.2831853)*enemyStyle.x*.002;
  mv.xyz+=(viewRotation*vec3(0.,breath,0.))*upperBody;
  mv.xyz+=(viewRotation*vec3(enemyAction.x*enemyAction.z,enemyAction.w,enemyAction.y*enemyAction.z))*upperBody;
  gl_Position=projectionMatrix*mv;
}`;

const fragmentShader=`
uniform sampler2D atlas;
uniform float alphaCutoff,edgeSoftness,softPoseBlend,outlineWidth;
uniform vec3 outlineTint;
varying vec2 paintUv,paintOrigin,previousPoint,previousOffset,paintStyle;
float edgeAlpha(vec2 point,vec2 origin){
 float inside=step(0.,point.x)*step(point.x,1.)*step(0.,point.y)*step(point.y,1.);
 float alpha=texture2D(atlas,origin+clamp(point,vec2(.001),vec2(.999))*vec2(.25,.125)).a;
 return smoothstep(alphaCutoff,alphaCutoff+max(.025,edgeSoftness),alpha)*inside;
}
float edgeNeighbors(vec2 point,vec2 origin,vec2 d){
 float axial=max(max(edgeAlpha(point+vec2(d.x,0.),origin),edgeAlpha(point-vec2(d.x,0.),origin)),max(edgeAlpha(point+vec2(0.,d.y),origin),edgeAlpha(point-vec2(0.,d.y),origin)));
 vec2 diagonal=d*.707;
 return max(axial,max(max(edgeAlpha(point+diagonal,origin),edgeAlpha(point-diagonal,origin)),max(edgeAlpha(point+vec2(diagonal.x,-diagonal.y),origin),edgeAlpha(point+vec2(-diagonal.x,diagonal.y),origin))));
}
vec4 clippedPose(vec4 paint){
  float coverage=smoothstep(alphaCutoff,alphaCutoff+max(.001,edgeSoftness),paint.a);
  return paint*coverage/max(paint.a,.001);
}
void main(){
  vec2 outlineStep=clamp(fwidth(paintUv)*outlineWidth,vec2(.0003),vec2(.025))/vec2(.25,.125);
  float inside=step(0.,previousPoint.x)*step(previousPoint.x,1.)*step(0.,previousPoint.y)*step(previousPoint.y,1.);
  vec4 oldPaint=texture2D(atlas,previousPoint*vec2(.25,.125)+previousOffset)*inside;
  vec4 newPaint=texture2D(atlas,paintUv);
  // Clip atlas noise before mixing. Clipping the mixture at .55 made the
  // boss silhouette disappear halfway through every pose change.
  if(softPoseBlend>.5){oldPaint=clippedPose(oldPaint);newPaint=clippedPose(newPaint);}
  vec4 color=mix(oldPaint,newPaint,paintStyle.y);
  if(color.a<(softPoseBlend>.5?.18:alphaCutoff)){
    vec2 d=outlineStep;
    float border=edgeNeighbors((paintUv-paintOrigin)/vec2(.25,.125),paintOrigin,d);
    if(paintStyle.y<.999)border=mix(edgeNeighbors(previousPoint,previousOffset,d),border,paintStyle.y);
    float coverage=smoothstep(.22,.68,border);if(coverage<.06)discard;
    color=vec4(outlineTint,coverage);
  }else{
    color.rgb/=max(color.a,.001);
    color.rgb=mix(color.rgb,vec3(1.),paintStyle.x);
    if(edgeSoftness>0.&&softPoseBlend<.5)color.a=smoothstep(alphaCutoff,alphaCutoff+edgeSoftness,color.a);
  }
  gl_FragColor=color;
  #include <colorspace_fragment>
}`;

function makeBatch(scene,kind,definition,texture){
  const plane=new THREE.PlaneGeometry(1,1,WEB_LIGHT?(kind==='hound'?12:10):(kind==='hound'?24:16),WEB_LIGHT?8:12);
  const geometry=new THREE.InstancedBufferGeometry();geometry.index=plane.index;geometry.setAttribute('position',plane.attributes.position);geometry.setAttribute('uv',plane.attributes.uv);
  const sizes={enemyCenter:3,enemyStyle:3,enemyFrame:4,enemyAnchor:4,enemyFeetX:4,enemyFeetY:4,enemyFeetExtra:4,enemyMotion:4,enemyGait:4,enemyAction:4};
  for(const [name,size] of Object.entries(sizes))geometry.setAttribute(name,new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY*size),size).setUsage(THREE.DynamicDrawUsage));
  geometry.instanceCount=0;
  const material=new THREE.ShaderMaterial({uniforms:{atlas:{value:texture},viewRotation:{value:new THREE.Matrix3()},quadruped:{value:kind==='hound'?1:0},gameTime:{value:0},bodyWeight:{value:definition.weight??(kind==='brute'?1:0)},hasTail:{value:definition.tail||['imp','hound'].includes(kind)?1:0},footLift:{value:(definition.gait?.lift??.045)*.4},alphaCutoff:{value:definition.alphaCutoff??.18},edgeSoftness:{value:definition.edgeSoftness??0}},vertexShader,fragmentShader,depthWrite:true,transparent:true,alphaToCoverage:false,toneMapped:false,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);mesh.name='Enemigos ilustrados / '+kind;mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  const legs=definition.legs??(kind==='hound'?4:2);
  material.uniforms.quadruped.value=legs>=4?1:0;
  material.uniforms.legCount={value:legs};
  material.uniforms.softPoseBlend={value:1};
  const special=kind==='caster'||kind==='bomber';
  material.uniforms.outlineWidth={value:special?2:1.25};
  material.uniforms.outlineTint={value:new THREE.Color(kind==='caster'?'#78e3ff':kind==='bomber'?'#ffc261':'#302333')};
  if(definition.boss||definition.ally||kind==='krampus'){
    material.uniforms.alphaCutoff.value=definition.alphaCutoff??.55;
    material.uniforms.edgeSoftness.value=definition.edgeSoftness??.16;
  }
  return {mesh,geometry,material,definition,count:0};
}

export class PaintedEnemies{
  constructor(scene,{S,toX,toZ,right,down,camera}){Object.assign(this,{scene,S,toX,toZ,right,down,camera});this.batches={};this.ready=false;this.enabled=false;this.loading=null;this.poses=new WeakMap();this.count=0;this.state=null;}
  load(){
    if(this.loading)return this.loading;
    this.loading=(async()=>{
      const response=await fetch(new URL('../assets/art/enemies/basicos-v01.json?v='+new URL(import.meta.url).searchParams.get('v'),import.meta.url));if(!response.ok)throw Error('No se pudieron preparar los enemigos ilustrados.');
      this.definitions=await response.json();this.kindLoads=new Map();this.loadErrors=new Map();
      // Todos los actores usan dibujos: comunes, duende e invocaciones listos al inicio.
      const loaded=await Promise.all(Object.keys(this.definitions).filter(kind=>!this.definitions[kind].boss||kind==='B1').map(kind=>this.ensure(kind)));
      if(loaded.some(ok=>!ok))throw Error('No se pudieron cargar todos los sprites iniciales. Reintentá la carga.');
      this.ready=true;
    })().catch(error=>{this.loading=null;throw error;});return this.loading;
  }
  ensure(kind){
    if(this.batches[kind])return Promise.resolve(true);
    if(!this.definitions?.[kind])return Promise.resolve(false);
    if(this.kindLoads.has(kind))return this.kindLoads.get(kind);
    const task=(async()=>{
      const definition=this.definitions[kind],texture=await new THREE.TextureLoader().loadAsync('assets/art/enemies/'+definition.file);
      texture.colorSpace=THREE.SRGBColorSpace;texture.premultiplyAlpha=true;
      this.batches[kind]=makeBatch(this.scene,kind,definition,texture);return true;
    })().catch(error=>{this.loadErrors.set(kind,String(error));console.error('No se pudo cargar el dibujo de '+kind,error);return false;});
    this.kindLoads.set(kind,task);return task;
  }
  prepareStage(wave,finalChallenge){
    const roster=window.BOSS_ROSTER||[],index=Math.min(roster.length-1,Math.floor((Math.max(1,wave)-1)/10));
    const finale=finalChallenge||wave>=(window.BOSS_FINAL_WAVE||50)-5;
    const key=index+':'+finale;if(this.stageKey===key)return;this.stageKey=key;
    const kinds=[roster[index]?.id,...(finale?(window.BOSS_FINAL_ROSTER||[]).map(def=>def.id):[])].filter(Boolean);
    // Preparar el jefe durante sus primeras oleadas, sin cargar todos los finales al abrir.
    Promise.all(kinds.map(kind=>this.ensure(kind))).then(loaded=>{
      if(loaded.some(ok=>!ok))window.showWarning?.('No se pudo cargar un dibujo de jefe. Recargá el juego para reintentar.');
    });
  }
  begin(state,time){
    if(this.state!==state){this.state=state;this.poses=new WeakMap();}
    this.time=time;this.count=0;
    for(const batch of Object.values(this.batches)){batch.count=0;batch.mesh.visible=false;batch.geometry.instanceCount=0;batch.material.uniforms.viewRotation.value.setFromMatrix4(this.camera.matrixWorldInverse);batch.material.uniforms.gameTime.value=time;}
  }
  put(e,kind=e.type==='goblin'?'krampus':e.type){
    if(!this.enabled||!this.ready)return false;
    const batch=this.batches[kind];if(!batch){if(this.definitions?.[kind])this.ensure(kind);return false;}
    if(batch.count>=CAPACITY)return true;
    const t=this.time,p=this.state.player,definition=batch.definition,boss=!!definition.boss,krampus=kind==='krampus',heavy=kind==='brute'||boss,ranged=e.type==='caster'||e.type==='bomber',leaper=e.type==='leaper';
    const gait=definition.gait||DEFAULT_GAITS[e.type]||DEFAULT_GAITS.imp;
    let pose=this.poses.get(e);
    if(!pose){pose={x:e.x,y:e.y,time:t,phase:(e.id_||0)*.618%1,strength:0,mx:0,my:0,row:0,frame:0,cadence:0,reach:0,contact:.5};this.poses.set(e,pose);}
    const animationDt=Math.max(0,Math.min(.35,t-pose.time));
    const size=definition.size*THREE.MathUtils.clamp(e.r/definition.radius,krampus?.1:.55,4.5)*(boss?1.25:1);
    if(t>pose.time){
      const dt=t-pose.time,dx=e.x-pose.x,dy=e.y-pose.y,d=Math.hypot(dx,dy);
      if(d>180||dt>.35){pose.phase=0;pose.strength=0;pose.cadence=0;pose.reach=0;pose.mx=0;pose.my=0;}
      else{
        const speed=d/dt,target=speed>4?Math.min(gait.limit,gait.base+.8*Math.sqrt(speed/gait.speed)):0;
        const exp=Math.exp(-dt/.10),cycles=target*dt+(pose.cadence-target)*.10*(1-exp);pose.cadence=target+(pose.cadence-target)*exp;pose.phase=(pose.phase+cycles)%1;
        const ease=1-Math.exp(-dt*14),walking=THREE.MathUtils.smoothstep(speed,4,Math.max(18,(e.speed||gait.speed)*.35));
        pose.strength+=(walking-pose.strength)*ease;
        if(speed>4){
          pose.mx+=(dx/d-pose.mx)*ease;pose.my+=(dy/d-pose.my)*ease;
          const maxReach=size*gait.reach,contact=THREE.MathUtils.clamp(2*maxReach*target/(speed*this.S),.12,.56);
          pose.contact+=(contact-pose.contact)*ease;pose.reach+=(Math.min(maxReach,speed*this.S*contact/target*.5)-pose.reach)*ease;
        }
      }pose.time=t;pose.x=e.x;pose.y=e.y;
    }
    const heroAge=e.hitHeroAt!=null&&t>=e.hitHeroAt?t-e.hitHeroAt:Infinity;
    const allyAge=e.visualAttackAt!=null&&t>=e.visualAttackAt?t-e.visualAttackAt:Infinity;
    const hitAge=Math.min(heroAge,allyAge),allyHit=allyAge<heroAge&&allyAge<.6;
    let tx=allyHit?e.visualAttackX:p.x,ty=allyHit?e.visualAttackY:p.y;
    if(definition.ally){tx=e.target?.x??p.x;ty=e.target?.y??p.y;}
    if(ranged&&Number.isFinite(e.visualAimX)&&Number.isFinite(e.visualAimY)){tx=e.visualAimX;ty=e.visualAimY;}
    const suppressed=e.tpArrive>0||(heavy&&e.tpCharge>0);
    let attack=!suppressed&&hitAge<(heavy?.28:.22);
    let recovery=heavy&&!suppressed&&hitAge>=.28&&hitAge<.48;
    let windup=heavy&&!suppressed&&!attack&&!recovery&&Math.hypot(tx-e.x,ty-e.y)<e.r+(allyHit?15:p.r)+40;
    let specialStage=null,aimAngle=null,footFactor=1,flight=false,landing=false;pose.lift=definition.hover?.16+Math.sin(t*2.2)*.035:0;
    if(definition.ally){
      attack=e.swing>0;
      if(pose.wasSwinging&&!attack)pose.allyRecoverAt=t;
      recovery=!attack&&t-(pose.allyRecoverAt??-Infinity)<.12;
      windup=!attack&&!recovery&&e.archer&&e.target&&e.attackCd>0&&e.attackCd<.14;
      pose.wasSwinging=attack;specialStage=attack?'ally-attack':recovery?'ally-recover':windup?'ally-aim':null;
      footFactor=attack?.3:1;
    }else if(boss){
      const releaseAt=Math.max(e.visualCastAt??-Infinity,e.visualBombAt??-Infinity);
      const castAge=t>=releaseAt?t-releaseAt:Infinity;
      // Proximity alone is not an attack. Avoid keeping him permanently
      // crouched beside the player and snapping into a deeper recovery pose.
      windup=false;
      if(castAge<.24){attack=true;recovery=false;windup=false;specialStage='release';}
      else if(castAge<.45){attack=false;recovery=true;windup=false;}
      else if(!attack&&!recovery&&e.shootCd>=0&&e.shootCd<.45&&!e.trio)windup=true;
      if((e.beamLock||0)>0){attack=false;recovery=false;windup=true;specialStage='channel';if(Number.isFinite(e.visualBeamAngle))aimAngle=e.visualBeamAngle;}
      const landAge=e.visualLandAt!=null?t-e.visualLandAt:Infinity;
      landing=landAge>=0&&landAge<.22&&!(e.beamLock>0);
      if(landing){attack=false;recovery=true;windup=false;specialStage='landing';}
      if(e.leaping>0){
        const duration=e.leapTime||.5,progress=THREE.MathUtils.clamp(1-e.leaping/duration,0,1);
        flight=e.leaping<duration;pose.lift+=flight?Math.sin(Math.PI*progress)*.7:0;
        attack=flight;windup=!flight;recovery=false;footFactor=0;specialStage=flight?'flight':'crouch';
        if(Number.isFinite(e.lvx)&&Number.isFinite(e.lvy))aimAngle=Math.atan2(e.lvy,e.lvx);
      }
      if(e.trio){attack=false;recovery=false;windup=this.state.bossTrio?.phase==='charge';specialStage=windup?'trio-charge':'trio-move';}
      if(specialStage==='release'&&Number.isFinite(e.visualCastAngle)&&releaseAt===e.visualCastAt)aimAngle=e.visualCastAngle;
      if(!flight&&!(e.leaping>0))footFactor=attack?.12:recovery?.4:windup?.5:1;
      const ease=1-Math.exp(-animationDt/.12);
      pose.footFactor=pose.footFactor==null?footFactor:pose.footFactor+(footFactor-pose.footFactor)*ease;
      footFactor=pose.footFactor;
      const age=Math.min(castAge,hitAge);
      const leanTarget=attack?.045*size*Math.sin(Math.PI*THREE.MathUtils.clamp(age/.28,0,1)):windup?-.018*size:0;
      pose.bodyLean=(pose.bodyLean||0)+(leanTarget-(pose.bodyLean||0))*(1-Math.exp(-animationDt/.065));
    }else if(krampus){
      attack=false;recovery=false;windup=!!e.channeling;specialStage=windup?'escape-channel':null;
      const target=windup?0:1;
      pose.footFactor=pose.footFactor==null?target:pose.footFactor+(target-pose.footFactor)*(1-Math.exp(-animationDt/.12));
      footFactor=pose.footFactor;pose.lift=(e.hopHeight||0)*this.S*.2;
    }else if(ranged){
      const age=e.visualCastAt!=null&&t>=e.visualCastAt?t-e.visualCastAt:Infinity;
      const impactEnd=e.type==='caster'?.20:.24,recoverEnd=e.type==='caster'?.38:.48;
      attack=!e.trio&&age<impactEnd;recovery=!e.trio&&age>=impactEnd&&age<recoverEnd;
      const charge=e.type==='caster'?(e.castCharge||0):(e.bombCharge||0);
      windup=!e.trio&&!attack&&!recovery&&charge>(e.type==='caster'?.16:.55);
      specialStage=attack?'release':recovery?'recovery':windup?'charge':null;
      if((attack||recovery)&&Number.isFinite(e.visualCastAngle))aimAngle=e.visualCastAngle;
    }else if(leaper){
      flight=e.leaping>0;
      if(pose.wasFlying&&!flight)pose.landedAt=t;
      const landAt=Math.max(e.visualLandAt??-Infinity,pose.landedAt??-Infinity),landAge=t-landAt;
      landing=!flight&&landAge>=0&&landAge<.18;
      const range=Math.hypot(tx-e.x,ty-e.y);
      windup=!flight&&!landing&&e.leapCd>=0&&e.leapCd<=.24&&range>70&&range<360;
      attack=flight;recovery=landing;
      specialStage=flight?'flight':landing?'landing':windup?'crouch':null;
      if(flight){
        const progress=THREE.MathUtils.clamp(1-e.leaping/.34,0,1);
        pose.lift=Math.sin(Math.PI*progress)*.45;
        if(Number.isFinite(e.lvx)&&Number.isFinite(e.lvy))aimAngle=Math.atan2(e.lvy,e.lvx);
      }
      footFactor=flight?0:landing?.35:windup?.6:1;
    }
    if(!boss&&!leaper&&!krampus){
      const target=definition.ally?footFactor:attack?.25:windup?.55:recovery?.65:1;
      pose.footFactor=pose.footFactor==null?target:pose.footFactor+(target-pose.footFactor)*(1-Math.exp(-animationDt/.10));footFactor=pose.footFactor;
    }
    if(!boss&&!krampus&&!leaper){
      const age=ranged?t-(e.visualCastAt??-Infinity):hitAge;
      const target=attack?Math.sin(Math.PI*THREE.MathUtils.clamp(age/.28,0,1))*size*.025:windup?-size*.012:0;
      pose.bodyLean=(pose.bodyLean||0)+(target-(pose.bodyLean||0))*(1-Math.exp(-animationDt/.065));
    }
    let headingX=attack||windup||ranged||pose.strength<.15?tx-e.x:pose.mx,headingY=attack||windup||ranged||pose.strength<.15?ty-e.y:pose.my;
    if(Number.isFinite(aimAngle)){headingX=Math.cos(aimAngle);headingY=Math.sin(aimAngle);}
    let sx=headingX*this.right.x+headingY*this.right.z,sy=headingX*this.down.x+headingY*this.down.z;const length=Math.hypot(sx,sy)||1;sx/=length;sy/=length;
    let row=spriteDirection(sx,sy,pose.presented?pose.row:null);
    let frame=attack?3:recovery?(boss?(definition.recoveryFrame??0):2):windup?1:0;
    if(boss||krampus||e.type==='hound'||definition.ally||(!attack&&!windup&&!recovery)){
      if(pose.turnCandidate!==row){pose.turnCandidate=row;pose.turnSince=t;}
      if(pose.presented&&row!==pose.row&&t-pose.turnSince<(krampus?.14:boss?.10:.045))row=pose.row;
    }
    if(leaper){
      if(flight&&!pose.wasFlying)pose.leapRow=row;
      if((flight||landing)&&pose.leapRow!=null)row=pose.leapRow;
      pose.wasFlying=flight;
    }
    if((heavy||definition.ally)&&attack){
      const stamp=definition.ally?t+e.swing:boss&&specialStage==='release'?Math.max(e.visualCastAt??-Infinity,e.visualBombAt??-Infinity):boss&&flight?t+e.leaping:t-hitAge;
      if(pose.hitStamp==null||Math.abs(stamp-pose.hitStamp)>.001){pose.hitStamp=stamp;pose.hitRow=row;pose.hitDirectionX=headingX;pose.hitDirectionY=headingY;}
      row=pose.hitRow;
    }
    if((heavy||definition.ally)&&recovery&&pose.hitRow!=null)row=pose.hitRow;
    if(boss&&pose.presented&&t-pose.transitionStart<(pose.transitionDuration||0)&&!(attack&&pose.frame!==3)){
      row=pose.row;frame=pose.frame;
    }
    if(!pose.presented){pose.previousRow=row;pose.previousFrame=frame;pose.transitionStart=t-.2;pose.presented=true;}
    else if(pose.row!==row||pose.frame!==frame){pose.previousRow=pose.row;pose.previousFrame=pose.frame;pose.transitionStart=t;pose.transitionDuration=boss?(frame===3?.11:frame===1?.17:.22):0;}
    pose.row=row;pose.frame=frame;pose.size=size;pose.stage=specialStage||(attack?'impact':recovery?'recovery':windup?'windup':pose.strength>.15?'walk':'idle');
    pose.heading=Math.atan2(headingX,headingY);pose.scale=size/2.4;
    const anchor=definition.frames[row*4+frame],g=batch.geometry.attributes,i=batch.count++;
    const previous=definition.frames[pose.previousRow*4+pose.previousFrame],mix=THREE.MathUtils.smoothstep((t-pose.transitionStart)/(boss?(pose.transitionDuration||.18):krampus?.16:heavy?(frame===3?.075:.14):.085),0,1);
    const shiftX=anchor.center[0]-previous.center[0],shiftY=anchor.center[1]-previous.center[1];
    pose.headHeight=THREE.MathUtils.lerp(previous.height,anchor.height,mix);
    if(anchor.signal&&previous.signal){
      if(!pose.signalPoint)pose.signalPoint=new THREE.Vector3();
      const sx=THREE.MathUtils.lerp(previous.signal[0]-previous.center[0],anchor.signal[0]-anchor.center[0],mix)*size;
      const sy=THREE.MathUtils.lerp(previous.signal[1]-previous.center[1],anchor.signal[1]-anchor.center[1],mix)*size;
      const camera=this.camera.matrixWorld.elements;
      pose.signalPoint.set(this.toX(e.x)+camera[0]*sx+camera[4]*sy,.195+pose.lift+camera[1]*sx+camera[5]*sy,this.toZ(e.y)+camera[2]*sx+camera[6]*sy);
    }
    let flash=e.flash>0?.65:0;
    if(e.tpCharge>0)flash=Math.max(flash,.4+.4*Math.abs(Math.sin(t*22)));
    if(e.tpArrive>0)flash=Math.max(flash,.25+.65*Math.abs(Math.sin(t*25)));
    g.enemyCenter.setXYZ(i,this.toX(e.x),.195+pose.lift,this.toZ(e.y));g.enemyStyle.setXYZ(i,size,flash,mix);
    g.enemyFrame.setXYZW(i,frame,7-row,pose.previousFrame,7-pose.previousRow);g.enemyAnchor.setXYZW(i,...anchor.center,...previous.center);
    for(let j=0;j<4;j++){g.enemyFeetX.array[i*4+j]=THREE.MathUtils.lerp(previous.feetX[j]+shiftX,anchor.feetX[j],mix);g.enemyFeetY.array[i*4+j]=THREE.MathUtils.lerp(previous.feetY[j]+shiftY,anchor.feetY[j],mix);}
    const extra=anchor.extraFeet||[.5,.1,.5,.1],oldExtra=previous.extraFeet||extra;
    for(let j=0;j<4;j++)g.enemyFeetExtra.array[i*4+j]=THREE.MathUtils.lerp(oldExtra[j]+(j%2?shiftY:shiftX),extra[j],mix);
    g.enemyMotion.setXYZW(i,pose.mx,pose.my,pose.reach,pose.contact);
    const actionX=boss&&(attack||recovery)?pose.hitDirectionX??headingX:headingX,actionY=boss&&(attack||recovery)?pose.hitDirectionY??headingY:headingY;
    const headingLength=Math.hypot(actionX,actionY)||1;
    g.enemyAction.setXYZW(i,actionX/headingLength,actionY/headingLength,pose.bodyLean||0,0);
    g.enemyGait.setXYZW(i,pose.strength*footFactor,pose.phase,THREE.MathUtils.lerp(previous.hip+shiftY,anchor.hip,mix),THREE.MathUtils.lerp(previous.width,anchor.width,mix));
    this.count++;return true;
  }
  finish(){for(const batch of Object.values(this.batches)){
    batch.geometry.instanceCount=batch.count;batch.mesh.visible=batch.count>0;
    for(const attribute of Object.values(batch.geometry.attributes))if(attribute.isInstancedBufferAttribute){attribute.clearUpdateRanges();if(batch.count)attribute.addUpdateRange(0,batch.count*attribute.itemSize);attribute.needsUpdate=true;}
  }}
  heightFor(e){
    const pose=this.poses.get(e),up=Math.max(.4,this.camera.matrixWorld.elements[5]);
    if(pose)return .195+(pose.lift||0)+pose.size*pose.headHeight/up;
    const kind=e.def?.id||(e.type==='goblin'?'krampus':e.type),definition=this.definitions?.[kind];
    if(!definition)return .2+(e.r||12)*this.S*3;
    const size=definition.size*THREE.MathUtils.clamp(e.r/definition.radius,kind==='krampus'?.1:.55,4.5)*(definition.boss?1.25:1);
    return .195+size*definition.frames[0].height/up;
  }
}
