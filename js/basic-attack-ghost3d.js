import * as THREE from 'three';

export function nextBasicAttackPreview(state,kit){
  const p=state?.player;if(!p)return null;
  const angle=Math.atan2(p.aimY,p.aimX);
  if(state.weaponId==='axe')return {angle,arc:kit.axeArc(p.dmg),range:kit.axeRange(p.dmg),inner:0,color:'#dab18b'};
  if(state.weaponId==='necro')return {angle,arc:kit.necroArc,range:kit.necroInner+kit.necroLength,inner:kit.necroInner,color:'#a5d5bb'};
  return null;
}

// One shared quad. Preview reads the same geometry helpers as the real hit;
// it never changes damage, targets, attack timing or collision rules.
export function createBasicAttackGhost(scene,{S,toX,toZ}){
  const uniforms={innerRadius:{value:0},halfArc:{value:1},tint:{value:new THREE.Color()},strength:{value:1}};
  const material=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
    vertexShader:'varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 tex;uniform float innerRadius,halfArc,strength;uniform vec3 tint;
void main(){
 vec2 p=(tex-.5)*2.;float r=length(p),a=abs(atan(p.y,p.x));
 if(r>1.||r<innerRadius||a>halfArc)discard;
 float edge=1.-smoothstep(.008,.025,abs(1.-r));
 if(innerRadius>.01)edge=max(edge,1.-smoothstep(.008,.025,abs(r-innerRadius)));
 edge=max(edge,(1.-smoothstep(.008,.026,abs(a-halfArc)))*smoothstep(.02,.08,r));
 float arrow=(1.-smoothstep(.012,.028,abs(abs(p.y)-(.88-p.x)*.65)))*step(.69,p.x)*step(p.x,.88);
 float alpha=(.045+max(edge,arrow)*.24)*strength;
 gl_FragColor=vec4(tint,alpha);
 #include <colorspace_fragment>
}`});
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),material);mesh.name='Jugador / siguiente ataque basico';mesh.visible=false;mesh.renderOrder=-9;scene.add(mesh);
  return {mesh,state:null,update(state,overview,paused,inventory){
    const definition=nextBasicAttackPreview(state,{axeArc:window.axeSweepArc,axeRange:window.axeSweepRange,necroArc:window.NECRO_SWEEP_ARC,necroInner:window.NECRO_SWEEP_INNER,necroLength:window.NECRO_SWEEP_LENGTH});
    this.state=definition;
    mesh.visible=!!definition&&!overview&&state.running&&!state.over&&!paused&&!inventory&&!(state.player.dashTime>0);
    if(!mesh.visible)return;
    const p=state.player;mesh.position.set(toX(p.x),.278,toZ(p.y));mesh.rotation.set(-Math.PI/2,0,-definition.angle);mesh.scale.setScalar(definition.range*S*2);
    uniforms.innerRadius.value=definition.inner/definition.range;uniforms.halfArc.value=definition.arc/2;uniforms.tint.value.set(definition.color);
    const cooldown=window.weaponSkillCooldown(p,0);uniforms.strength.value=.6+.4*(1-Math.min(1,(p.skillCd[0]||0)/Math.max(.001,cooldown)));
  }};
}

// Two floor quads, no textures, lights, particles or gameplay changes.
export function createSkillReadiness(scene,{S,toX,toZ}){
  const geometry=new THREE.PlaneGeometry(1,1);
  const vertexShader='varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
  const auraUniforms={tint:{value:new THREE.Color()},progress:{value:0},clock:{value:0},strength:{value:1}};
  const auraMaterial=new THREE.ShaderMaterial({uniforms:auraUniforms,vertexShader,transparent:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide,
    fragmentShader:`varying vec2 tex;uniform vec3 tint;uniform float progress,clock,strength;
void main(){
 vec2 p=(tex-.5)*2.;float r=length(p);if(r>1.||r<.3)discard;
 float angle=mod(atan(p.y,p.x)+6.2831853,6.2831853)/6.2831853;
 float ring=1.-smoothstep(.012,.045,abs(r-.77));
 float fill=step(angle,progress),pulse=.75+.25*sin(clock*9.);
 float sparks=pow(max(0.,cos(atan(p.y,p.x)*3.-clock*3.)),12.);
 float glow=exp(-pow((r-.72)*7.,2.));
 float alpha=(ring*(.12+.5*fill)+glow*(.10+.12*sparks))*pulse*strength;
 gl_FragColor=vec4(mix(tint,vec3(1.),progress*.28),alpha);
 #include <colorspace_fragment>
}`});
  const meteorUniforms={decay:{value:4},minimum:{value:2},maximum:{value:100},strength:{value:1},seismic:{value:0},ringLimits:{value:new THREE.Vector3()},ringDamage:{value:new THREE.Vector3()}};
  const meteorMaterial=new THREE.ShaderMaterial({uniforms:meteorUniforms,vertexShader,transparent:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide,
    fragmentShader:`varying vec2 tex;uniform float decay,minimum,maximum,strength,seismic;uniform vec3 ringLimits,ringDamage;
void main(){
 float r=length((tex-.5)*2.);if(r>1.)discard;
 float tail=exp(-decay),falloff=(exp(-decay*r)-tail)/(1.-tail);
 float damage=minimum+(maximum-minimum)*falloff;
 float normalized=(damage-minimum)/max(.001,maximum-minimum);
 vec3 tint=mix(vec3(.66,.25,.12),vec3(1.,.65,.22),sqrt(max(0.,normalized)));
 tint=mix(tint,vec3(1.,.92,.66),pow(normalized,3.));
 float band=min(min(abs(r-.25),abs(r-.5)),min(abs(r-.75),abs(r-1.)));
 float edge=1.-smoothstep(.004,.014,band);
 float center=1.-smoothstep(.008,.018,min(abs(tex.x-.5),abs(tex.y-.5)));
 center*=1.-smoothstep(.045,.085,r);
 if(seismic>.5){
   damage=r<=ringLimits.x?ringDamage.x:r<=ringLimits.y?ringDamage.y:ringDamage.z;
   normalized=damage/max(.001,ringDamage.x);
   tint=r<=ringLimits.x?vec3(1.,.84,.44):r<=ringLimits.y?vec3(1.,.48,.13):vec3(.78,.19,.09);
   band=min(abs(r-ringLimits.x),min(abs(r-ringLimits.y),abs(r-ringLimits.z)));
   edge=1.-smoothstep(.005,.018,band);
 }
 float alpha=(.10+.22*normalized+edge*.35+center*.28)*strength;
 gl_FragColor=vec4(tint,alpha);
 #include <colorspace_fragment>
}`});
  const aura=new THREE.Mesh(geometry,auraMaterial),meteor=new THREE.Mesh(geometry,meteorMaterial);
  aura.name='Jugador / ulti en un segundo';meteor.name='Jugador / capas de dano de ulti';
  for(const mesh of [aura,meteor]){mesh.visible=false;mesh.rotation.x=-Math.PI/2;mesh.renderOrder=-8;scene.add(mesh);}
  let player=null,previous=0,readyUntil=0;
  return {aura,meteor,damageLayers:null,update(state,time,overview,paused,inventory){
    const p=state?.player;
    aura.visible=meteor.visible=false;
    this.damageLayers=null;
    if(!p)return;
    if(player!==p){player=p;previous=0;readyUntil=0;}
    const remaining=Math.max(0,p.skillCd[2]||0),weapon=window.getWeapon(state.weaponId);
    const active=weapon.skills[2]&&!weapon.skills[2].passive;
    if(active&&previous>0&&previous<=1&&remaining===0)readyUntil=time+.45;
    if(remaining>1)readyUntil=0;
    previous=remaining;
    if(overview||!state.running||state.over||paused||inventory||p.dashTime>0)return;
    const charging=active&&remaining>0&&remaining<=1;
    if(charging||active&&time<readyUntil){
      aura.visible=true;aura.position.set(toX(p.x),.294,toZ(p.y));aura.scale.setScalar(Math.max(p.r*2.5,34)*S*2);
      auraUniforms.tint.value.set(weapon.color);auraUniforms.progress.value=charging?1-remaining:1;auraUniforms.clock.value=time;
      auraUniforms.strength.value=charging?1:Math.max(0,(readyUntil-time)/.45);
    }
    const mage=state.weaponId==='staff',barbarian=state.weaponId==='axe';
    if(!mage&&!barbarian)return;
    let effect=null;
    for(let i=state.weaponEffects.length-1;i>=0;i--){const e=state.weaponEffects[i];if(e.kind===(mage?'meteor':'axe-slam')&&e.life>0){effect=e;break;}}
    if(!effect&&remaining>1)return;
    const target=effect||(mage?window.meteorTarget(p):{x:p.x,y:p.y,radius:window.SEISMIC_RADIUS});
    meteor.visible=true;meteor.position.set(toX(target.x),.287,toZ(target.y));meteor.scale.setScalar(target.radius*S*2);
    meteorUniforms.decay.value=window.METEOR_DECAY_K;meteorUniforms.minimum.value=window.METEOR_MULT_EDGE;meteorUniforms.maximum.value=window.METEOR_MULT_CENTER;
    meteorUniforms.seismic.value=barbarian?1:0;
    if(barbarian){
      const rings=window.SEISMIC_RINGS;
      meteorUniforms.ringLimits.value.set(rings[0].r,rings[1].r,rings[2].r);
      meteorUniforms.ringDamage.value.set(rings[0].mult,rings[1].mult,rings[2].mult);
      this.damageLayers={target,bands:rings.map((ring,i)=>({fraction:((i?rings[i-1].r:0)+ring.r)/2,mult:ring.mult}))};
    }else this.damageLayers={target,bands:[.125,.375,.625,.875].map(fraction=>({fraction,mult:window.meteorMult(fraction)}))};
    meteorUniforms.strength.value=effect?(mage?(effect.phase==='impact'?Math.max(0,effect.impactLife/effect.impactDuration):1):effect.impacted?Math.max(0,effect.life/(effect.duration-effect.impactAt)):1):remaining>0?.55:1;
  }};
}
