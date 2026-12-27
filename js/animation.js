import * as THREE from 'three';

const TAU=Math.PI*2;
export const smooth=q=>{q=THREE.MathUtils.clamp(q,0,1);return q*q*(3-2*q);};
export function createMotion(x,y,time){return {x,y,time,phase:0,blend:0,dx:0,dy:1};}
// Los pasos dependen del desplazamiento real. Volver a dibujar una pausa no
// cambia la pose; un teletransporte no produce una carrera en el sitio.
export function updateMotion(m,x,y,time,stride,speed,scale){
  const dt=time-m.time;
  if(dt<=0)return m;
  const dx=x-m.x,dy=y-m.y,distance=Math.hypot(dx,dy);
  m.x=x;m.y=y;m.time=time;
  if(distance>180){m.blend=0;return m;}
  const moving=THREE.MathUtils.clamp(distance/(dt*Math.max(20,speed)*.7),0,1);
  m.blend+=(moving-m.blend)*(1-Math.exp(-12*dt));
  if(distance>.01){m.phase=(m.phase+distance*scale/stride*TAU)%TAU;m.dx=dx/distance;m.dy=dy/distance;}
  return m;
}

export function enemyBone(name,center,kind,factor=1){
  const n=name.toLowerCase(),side=center.x<0?-1:1;
  const vec=(x,y,z)=>new THREE.Vector3(x,y,z).multiplyScalar(factor);
  if(kind==='hound'){
    const front=center.z>0;
    const phase=(side<0?0:Math.PI)+(front?0:Math.PI);
    const hip=vec(side*.22,.70,front?.32:-.47);
    const knee=vec(side*.28,.30,front?.21:-.58);
    if(/pierna|pata|garra/.test(n))return {
      id:`${front?'front':'back'}-${side}-${n.includes('pierna')?'upper':n.includes('garra')?'foot':'lower'}`,
      kind:n.includes('pierna')?'upper':n.includes('garra')?'foot':'lower',hip,knee,
      ankle:vec(side*.28,.10,front?.38:-.41),phase,quadruped:true
    };
    if(/craneo|hocico|ojo|oreja|colmillo/.test(n))return {id:'head',kind:'head',hip:vec(0,.82,.45)};
    if(n.includes('cola'))return {id:'tail',kind:'tail',hip:vec(0,.70,-.67)};
  }else{
    const phase=side<0?0:Math.PI;
    if(/muslo|corvejon|pezuna/.test(n))return {
      id:`leg-${side}-${n.includes('muslo')?'upper':n.includes('pezuna')?'foot':'lower'}`,
      kind:n.includes('muslo')?'upper':n.includes('pezuna')?'foot':'lower',
      hip:vec(side*.17,.70,0),knee:vec(side*.26,.39,-.14),ankle:vec(side*.27,.12,.08),phase
    };
    if(/brazo|garra/.test(n))return {id:`arm-${side}`,kind:'arm',hip:vec(side*.34,1.02,-.02),phase:phase+Math.PI};
    if(/cabeza|mandibula|cuerno|ojo/.test(n))return {id:'head',kind:'head',hip:vec(0,1.12,0)};
    if(n.startsWith('cola'))return {id:'tail',kind:'tail',hip:vec(0,.70,-.15)};
  }
  return {id:'body',kind:'body'};
}

const shift=new THREE.Matrix4(),rotation=new THREE.Matrix4(),back=new THREE.Matrix4();
function rotateAt(out,pivot,angle,axis='x'){
  shift.makeTranslation(pivot.x,pivot.y,pivot.z);
  if(axis==='x')rotation.makeRotationX(angle);else rotation.makeRotationY(angle);
  back.makeTranslation(-pivot.x,-pivot.y,-pivot.z);
  out.multiply(shift).multiply(rotation).multiply(back);
}
export function animateEnemyBone(out,base,bone,motion){
  out.copy(base);
  const phase=motion.phase+(bone.phase||0),blend=motion.blend;
  if(['upper','lower','foot'].includes(bone.kind)){
    const hipAngle=-Math.cos(phase)*(bone.quadruped?.58:.46)*blend;
    const kneeAngle=Math.max(0,Math.sin(phase))*.76*blend;
    rotateAt(out,bone.hip,hipAngle);
    if(bone.kind!=='upper')rotateAt(out,bone.knee,kneeAngle);
    if(bone.kind==='foot')rotateAt(out,bone.ankle,-hipAngle-kneeAngle);
  }else if(bone.kind==='arm')rotateAt(out,bone.hip,Math.cos(phase)*.32*blend);
  else if(bone.kind==='tail')rotateAt(out,bone.hip,Math.sin(motion.phase)*.22*blend,'y');
  else if(bone.kind==='head')rotateAt(out,bone.hip,Math.sin(motion.phase*2)*.025*blend);
  return out;
}

// Posiciones de la empunadura relativas a la cintura del modelo del barbaro.
export function skillPose(action,time){
  if(!action)return null;
  const elapsed=time-action.startedAt;
  if(elapsed<0||elapsed>=action.duration)return null;
  if(action.kind==='axe-throw'){
    const q=elapsed/action.duration;
    const reach=Math.sin(Math.PI*Math.pow(q,.6));
    return {kind:action.kind,angle:action.angle,elapsed,grip:[.70-.18*reach,.12*reach,.24+.72*reach],
      tilt:.82*reach,crouch:-.04*reach,lean:.07*reach,flash:Math.max(0,1-elapsed/.18)};
  }
  const keys=[
    {t:0,grip:[.70,0,.24],tilt:0,crouch:0,lean:0},
    {t:.14,grip:[.08,.90,-.20],tilt:-.70,crouch:-.06,lean:-.04},
    {t:.24,grip:[.10,-.32,.75],tilt:2.00,crouch:-.22,lean:.14},
    {t:.35,grip:[.10,-.32,.75],tilt:2.00,crouch:-.22,lean:.14},
    {t:.72,grip:[.70,0,.24],tilt:0,crouch:0,lean:0}
  ];
  let a=keys[0],b=keys.at(-1);
  for(let i=1;i<keys.length;i++)if(elapsed<=keys[i].t){a=keys[i-1];b=keys[i];break;}
  const q=smooth((elapsed-a.t)/(b.t-a.t));
  const lerp=(x,y)=>THREE.MathUtils.lerp(x,y,q);
  return {kind:action.kind,angle:action.angle,elapsed,grip:a.grip.map((v,i)=>lerp(v,b.grip[i])),
    tilt:lerp(a.tilt,b.tilt),crouch:lerp(a.crouch,b.crouch),lean:lerp(a.lean,b.lean),flash:0};
}
