import * as THREE from 'three';

const CAPACITY=8192,TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const vertexShader=`
attribute vec2 fxStyle;
attribute vec3 fxTint;
attribute vec4 fxRegion;
uniform float gameTime;
varying vec2 spriteUv,style;
varying vec3 pigment;
varying vec4 region;
void main(){
  spriteUv=uv;style=fxStyle;pigment=fxTint;region=fxRegion;
  vec2 anchor=vec2(.5);
  if(fxStyle.x==5.||fxStyle.x==14.||fxStyle.x==4.)anchor.x=.74;
  if(fxStyle.x==6.)anchor=vec2(.70,.32);
  vec3 point=vec3(uv-anchor,0.);
  if(fxStyle.x==5.||fxStyle.x==11.||fxStyle.x==14.)point.y+=sin(uv.x*9.-gameTime*7.)*.012*(1.-uv.x);
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(point,1.);
}`;
const fragmentShader=`
uniform sampler2D atlas;
uniform float gameTime;
varying vec2 spriteUv,style;
varying vec3 pigment;
varying vec4 region;
void main(){
  vec2 point=(spriteUv-.5)*2.;float r=length(point),areaFade=1.;
  if(region.x>=0.){
    float a=atan(-point.y,point.x);
    if(r>1.||r<region.x||a<region.y||a>region.z)discard;
    areaFade=(region.x>0.?smoothstep(region.x,region.x+.035,r):1.)*(1.-smoothstep(.975,1.,r));
    areaFade*=smoothstep(region.y,region.y+.12,a)*(1.-smoothstep(region.z-.12,region.z,a));
  }
  vec2 sampleUv=spriteUv;
  float auraFlow=1.;
  if(style.x==15.){
    float a=atan(point.y,point.x);
    float drift=gameTime*.23+.055*sin(a*5.-gameTime*1.4);
    float radius=r*(1.+.025*sin(a*7.+gameTime*1.8));
    sampleUv=vec2(cos(a+drift),sin(a+drift))*radius*.5+.5;
    auraFlow=.3+.7*smoothstep(-.4,.65,sin(a*3.-gameTime*.9)+.25*sin(a*7.+gameTime*.7));
  }
  if((style.x==0.||style.x==1.)&&region.x>=0.){
    // Fit the whole painted crescent into the swept arc, instead of cutting
    // a rectangular-looking slice out of its bright edge at the start.
    float sourceAngle=atan(-point.y,point.x)*3.14159265/max(.05,region.z-region.y);
    sampleUv=vec2(cos(sourceAngle),-sin(sourceAngle))*r*.5+.5;
  }
  vec2 cell=vec2(mod(style.x,4.),3.-floor(style.x/4.));
  vec4 paint=texture2D(atlas,(cell+clamp(sampleUv,.003,.997))*.25);
  vec3 color=paint.rgb/max(.001,paint.a)*pigment;
  float alpha=smoothstep(.12,.28,paint.a)*style.y;
  if(region.w>0.){
    float stroke=.55+.45*sin(atan(point.y,point.x)*19.+r*31.);
    float bands=0.;
    for(int i=1;i<=3;i++){
      if(float(i)<=region.w){float radius=float(i)/region.w;bands=max(bands,(1.-smoothstep(.008,.022,abs(r-radius+.012)))*stroke);}
    }
    color=mix(color,style.x==8.?vec3(1.,.58,.2):vec3(.55,1.,.7),bands);
    alpha=max(alpha,bands*style.y*.45);
  }
  alpha*=areaFade*auraFlow;if(alpha<.015)discard;
  gl_FragColor=vec4(color,alpha);
  #include <colorspace_fragment>
}`;

// Shared atlas, separate ground/air batches so ground paint stays under actors.
export async function createPaintedSkills(scene,{S,toX,toZ,camera}){
  const atlas=await new THREE.TextureLoader().loadAsync('assets/art/skills/efectos-pintados-v01.webp');
  atlas.colorSpace=THREE.SRGBColorSpace;atlas.premultiplyAlpha=true;
  const clock={value:0};
  function batch(name,capacity,order){
    const geometry=new THREE.PlaneGeometry(1,1,4,2);
    const style=new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2),tint=new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3),region=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
    geometry.setAttribute('fxStyle',style);geometry.setAttribute('fxTint',tint);geometry.setAttribute('fxRegion',region);
    const material=new THREE.ShaderMaterial({uniforms:{atlas:{value:atlas},gameTime:clock},vertexShader,fragmentShader,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
    const mesh=new THREE.InstancedMesh(geometry,material,capacity);mesh.name='Habilidades / '+name;mesh.count=0;mesh.renderOrder=order;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(mesh);
    return {mesh,style,tint,region,capacity};
  }
  const groundBatch=batch('pintura del suelo',512,-10),airBatch=batch('ilustraciones instanciadas',CAPACITY,0),hostileBatch=batch('proyectiles peligrosos',CAPACITY,5),batches=[groundBatch,airBatch,hostileBatch];
  // Threats remain readable through crowds and opaque painted boss billboards.
  // This is a visual overlay only: simulation positions and hit radii stay intact.
  hostileBatch.mesh.material.depthTest=false;
  const mesh=airBatch.mesh,groundMesh=groundBatch.mesh;
  const dummy=new THREE.Object3D(),roll=new THREE.Quaternion(),axis=new THREE.Vector3(0,0,1),color=new THREE.Color();
  let counts={},enabled=false,particleBudget=64,wispBudget=6,poisonBudget=32;
  function put(tile,x,y,z,width,height=width,alpha=1,angle=0,ground=false,inner=-1,min=-4,max=4,bands=0,hex=null,hostile=false){
    const layer=hostile?hostileBatch:ground&&tile!==0&&tile!==1||tile===9?groundBatch:airBatch;
    const {mesh,style,tint,region,capacity}=layer;
    if(mesh.count>=capacity||alpha<=.01)return;
    const i=mesh.count++;counts[tile]=(counts[tile]||0)+1;
    dummy.position.set(x,y,z);dummy.scale.set(width,height,1);
    if(ground)dummy.rotation.set(-Math.PI/2,0,-angle);else dummy.quaternion.copy(camera.quaternion).multiply(roll.setFromAxisAngle(axis,angle));
    dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);style.setXY(i,tile,clamp(alpha));region.setXYZW(i,inner,min,max,bands);
    color.set(hex||'#ffffff');tint.setXYZ(i,color.r,color.g,color.b);
  }
  // The ritual disk reaches .26 m; decals must sit above its inlays too.
  const floor=(tile,x,y,r,alpha=1,angle=0,inner=0,min=-4,max=4,bands=0)=>put(tile,toX(x),.275,toZ(y),r*S*2,r*S*2,alpha,angle,true,inner,min,max,bands);
  const facing=(dx,dz)=>{const m=camera.matrixWorld.elements;return Math.atan2(dx*m[4]+dz*m[6],dx*m[0]+dz*m[2]);};
  const projectile=(b,t,hostile=false)=>{
    if(b.life<=0)return;
    const angle=facing(b.vx,b.vy),x=toX(b.x),z=toZ(b.y);
    if(hostile){const arcane=b.visual==='arcane'||b.col==='#7fb3ff';put(arcane?5:14,x,.70,z,Math.max(.62,b.r*S*4.6),undefined,1,angle,false,-1,-4,4,0,arcane?'#b7e8ff':null,true);return;}
    if(b.kind==='arrow')put(b.big?4:3,x,b.noWalls?.70:.83,z,b.big?1.2:.46,b.big?.60:.30,1,angle,false,-1,-4,4,0,b.noWalls?'#bad8bd':null);
    else if(b.kind==='orb')put(5,x,.96,z,Math.max(.40,b.r*S*4),undefined,1,angle);
    else if(b.kind==='axe'){
      const size=Math.max(.52,b.r*S*2.5);put(2,x,.575,z,size,size,1,t*18);
      put(0,x,.575,z,size*1.2,size*1.2,.65,t*18-1.2);
    }
  };
  function weaponEffect(e,t,necro){
    if(e.kind==='axe-sweep'){
      if(e.prog<=0)return;
      const angle=e.start+e.arc*e.prog,fade=clamp(e.life/(e.fadeTime||.15));
      const size=e.range*S*2,span=Math.min(1.45,e.arc*e.prog);
      put(necro?1:0,toX(e.x),.72,toZ(e.y),size,size,fade*(e.opacity??1)*clamp(span/.35),angle-span/2,true,(e.inner||0)/e.range,-span/2,span/2);
    }else if(e.kind==='axe-slam'&&!e.impacted){
      const charge=clamp((e.duration-e.life)/e.impactAt);floor(8,e.x,e.y,e.radius,.13+charge*.17,0,0,-4,4,3);
    }else if(e.kind==='axe-ring'){
      const age=e.duration-e.life,fade=1-clamp((age-1.05)/1.15),growth=.12+.88*clamp(age/.32);
      floor(8,e.x,e.y,e.radius*growth,fade,0,0,-4,4,3);
      if(age<.65)put(9,toX(e.x),.3,toZ(e.y),e.radius*S*(.7+age*1.2),e.radius*S*.65,(1-age/.65)*.52);
    }else if(e.kind==='meteor'){
      const falling=e.phase==='falling',q=clamp(falling?1-e.life/e.fallDuration:1-e.impactLife/e.impactDuration);
      floor(7,e.x,e.y,e.radius,falling?.24:(1-q)*.85,0,0,-4,4,1);
      if(falling)put(6,toX(e.x),.36+(1-q*q)*7,toZ(e.y),1.2,1.2,1,-Math.PI/4);
      else{floor(7,e.x,e.y,e.radius*(.2+.8*q),(1-q)*.9,q*.25);put(9,toX(e.x),.3,toZ(e.y),e.radius*S*(.6+q),e.radius*S*.65,(1-q)*.45);}
    }else if(e.kind==='blink-in'||e.kind==='blink-out'){
      const q=clamp(1-e.life/e.duration),r=e.radius*(e.kind==='blink-out'?.5+q*1.3:1.8-q*1.3);
      floor(12,e.x,e.y,r,1-q,q*1.8);put(12,toX(e.x),.7,toZ(e.y),r*S*1.6,r*S*2,1-q,-q*1.2);
    }else if(e.kind==='necro-summon'){
      const q=clamp(1-e.life/e.duration);floor(10,e.x,e.y,e.radius*(.4+q*.6),1-q,q*.2);
      put(11,toX(e.x),.4+q*.5,toZ(e.y),e.radius*S*1.5,e.radius*S,1-q);
    }
  }
  return {mesh,groundMesh,hostileMesh:hostileBatch.mesh,batches,setQuality(value){particleBudget=value==='light'?24:64;wispBudget=value==='light'?4:6;poisonBudget=value==='light'?16:32;},get count(){return mesh.count+groundMesh.count+hostileBatch.mesh.count;},get enabled(){return enabled;},get counts(){return counts;},update(state,time,overview,painted){
    enabled=painted&&!overview;counts={};for(const {mesh} of batches){mesh.count=0;mesh.visible=enabled;}if(!enabled)return;
    clock.value=time;
    // Dangerous projectiles have priority over decorative particles.
    for(const b of state.bossBullets)projectile(b,time,true);
    for(const area of state.aoes){
      if(area.visual!=='boss-fire-rain'&&area.visual!=='boss-slam')continue;
      const x=toX(area.x),z=toZ(area.y);
      if(area.warn>0){
        // Descend vertically into the exact warning circle; no lateral travel.
        if(area.visual==='boss-fire-rain'&&area.warn<.5){
          const q=clamp(area.warn/.5);
          put(14,x,.42+q*q*4,z,.95,.70,1,-Math.PI/2,false,-1,-4,4,0,null,true);
        }
      }else if(area.active>0){
        const duration=area.visual==='boss-slam'?.5:.35,q=clamp(1-area.active/duration);
        floor(8,area.x,area.y,area.r,.75*(1-q),0,0,-4,4,2);
        put(9,x,.32+q*.35,z,area.r*S*(1+q),area.r*S*(.55+q*.3),(1-q)*.65,0,false,-1,-4,4,0,'#ffbf81');
      }
    }
    for(const b of state.bullets)projectile(b,time);
    for(const e of state.weaponEffects)weaponEffect(e,time,state.weaponId==='necro');
    if(state.weaponId==='necro'){
      const p=state.player,r=window.necroAuraRadius();floor(15,p.x,p.y,r,.26,time*.12);
      for(let i=0;i<wispBudget;i++){
        const a=time*.45+i*TAU/wispBudget,radius=r*(.91+.035*Math.sin(time*1.3+i));
        put(11,toX(p.x+Math.cos(a)*radius),.35+.10*Math.sin(time*1.7+i),toZ(p.y+Math.sin(a)*radius),.36,.5,.24+.06*Math.sin(time*1.5+i),Math.sin(a)*.25);
      }
      for(const m of state.minions)if(m.life>0)floor(10,m.x,m.y,m.r*1.25,.38,0);
      let marked=0;
      for(const targets of [state.enemies,state.bosses])for(const e of targets)if(e.hp>0&&e.necroPoison&&marked++<poisonBudget)put(11,toX(e.x),.5,toZ(e.y),.45,.6,.65,Math.sin(time*2+e.x)*.15);
    }
    for(let i=Math.max(0,state.particles.length-particleBudget);i<state.particles.length;i++){
      const p=state.particles[i];if(p.life<=0)continue;
      put(13,toX(p.x),.25+p.life*.5,toZ(p.y),Math.max(.055,p.r*S*2.2),undefined,clamp(p.life*2),time*.4+p.x,false,-1,-4,4,0,p.color);
    }
    for(const {mesh,style,tint,region} of batches)if(mesh.count){
      for(const attribute of [mesh.instanceMatrix,style,tint,region]){attribute.clearUpdateRanges();attribute.addUpdateRange(0,mesh.count*attribute.itemSize);attribute.needsUpdate=true;}
    }
  }};
}
