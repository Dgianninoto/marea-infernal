import * as THREE from 'three';
import {createMotion,updateMotion,smooth} from './animation.js?v=8217e0a98454';
import {SummonBatches} from './summon-batches3d.js?v=8217e0a98454';

const down=new THREE.Vector3(0,-1,0),sides=[[-1,'L'],[1,'R']];
const armDirection=new THREE.Vector3(),armBend=new THREE.Vector3(),armJoint=new THREE.Vector3(),armHand=new THREE.Vector3(),lowerRotation=new THREE.Quaternion();
function rig(model){
  const parts=new Map();model.traverse(o=>{
    if(o.userData.rigPart)parts.set(o.userData.rigPart,o);
    if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}
    if(o.name.startsWith('Cuerda_referencia'))o.visible=false;
  });
  const weapon=parts.get('Weapon');weapon.rotation.order='YXZ';
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(9),3));
  const string=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:'#e0d8b6'}));string.name='Cuerda / tensado';weapon.add(string);
  const arrow=new THREE.Group();arrow.name='Flecha / preparada';weapon.add(arrow);
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.70,5),new THREE.MeshStandardMaterial({color:'#9b7242'}));shaft.rotation.x=Math.PI/2;arrow.add(shaft);
  const tip=new THREE.Mesh(new THREE.ConeGeometry(.04,.13,4),new THREE.MeshStandardMaterial({color:'#c7ced2',metalness:.7,roughness:.4}));tip.rotation.x=Math.PI/2;tip.position.z=.40;arrow.add(tip);
  const memories=[...parts.values()].map(o=>({o,position:o.position.clone(),rotation:o.quaternion.clone()}));
  let scytheRestAngle=.44;
  model.updateMatrixWorld(true);
  model.traverse(o=>{if(o.isMesh&&/Filo.*espectral/.test(o.name)){
    o.geometry.computeBoundingBox();const center=o.geometry.boundingBox.getCenter(new THREE.Vector3());
    weapon.worldToLocal(o.localToWorld(center));scytheRestAngle=Math.atan2(center.x,center.y);
  }});
  return {model,parts,weapon,string,arrow,memories,scytheRestAngle,left:new THREE.Vector3(),right:new THREE.Vector3(),foot:new THREE.Vector3()};
}
function footPose(r,label,target){
  const hip=r.parts.get('Hip_'+label),knee=r.parts.get('Knee_'+label),ankle=r.parts.get('Ankle_'+label);
  armDirection.subVectors(target,hip.position);const length=THREE.MathUtils.clamp(armDirection.length(),.08,.778);
  armDirection.normalize();const a=(.38**2-.40**2+length**2)/(2*length),h=Math.sqrt(Math.max(0,.38**2-a*a));
  armBend.set(0,0,1).addScaledVector(armDirection,-armBend.dot(armDirection)).normalize();
  armJoint.copy(hip.position).addScaledVector(armDirection,a).addScaledVector(armBend,h);
  armHand.copy(hip.position).addScaledVector(armDirection,length);
  armDirection.subVectors(armJoint,hip.position).normalize();hip.quaternion.setFromUnitVectors(down,armDirection);
  armDirection.subVectors(armHand,armJoint).normalize();lowerRotation.setFromUnitVectors(down,armDirection);
  knee.quaternion.copy(hip.quaternion).invert().multiply(lowerRotation);
  ankle.quaternion.copy(lowerRotation).invert();
}
function arm(r,label,target){
  const shoulder=r.parts.get('Shoulder_'+label),elbow=r.parts.get('Elbow_'+label),origin=shoulder.position;
  armDirection.subVectors(target,origin);const length=THREE.MathUtils.clamp(armDirection.length(),.06,.685);
  armDirection.normalize();const a=(.35**2-.34**2+length**2)/(2*length),h=Math.sqrt(Math.max(0,.35**2-a*a));
  armBend.set(0,-1,.10).addScaledVector(armDirection,-armBend.dot(armDirection)).normalize();
  armJoint.copy(origin).addScaledVector(armDirection,a).addScaledVector(armBend,h);
  armHand.copy(origin).addScaledVector(armDirection,length);
  armDirection.subVectors(armJoint,origin).normalize();shoulder.quaternion.setFromUnitVectors(down,armDirection);
  armDirection.subVectors(armHand,armJoint).normalize();lowerRotation.setFromUnitVectors(down,armDirection);
  elbow.quaternion.copy(shoulder.quaternion).invert().multiply(lowerRotation);
}
function stringPose(r,pull){
  const a=r.string.geometry.attributes.position;
  a.setXYZ(0,0,-.65,.20);a.setXYZ(1,0,0,.20-pull);a.setXYZ(2,0,.65,.20);a.needsUpdate=true;
  r.arrow.position.set(0,0,.45-pull);r.arrow.visible=pull>.12;
}
function pose(r,kind,motion,time,heading,action,sweep){
  for(const rest of r.memories){rest.o.position.copy(rest.position);rest.o.quaternion.copy(rest.rotation);}
  const root=r.model,blend=motion.blend,phase=motion.phase;
  const forward=motion.dx*Math.sin(heading)+motion.dy*Math.cos(heading);
  const lateral=motion.dx*Math.cos(heading)-motion.dy*Math.sin(heading);
  for(const [side,label] of sides){
    const q=phase+(side<0?0:Math.PI),stride=-Math.cos(q)*.55*blend,lift=Math.max(0,Math.sin(q))*.7*blend;
    const hip=r.parts.get('Hip_'+label),knee=r.parts.get('Knee_'+label),ankle=r.parts.get('Ankle_'+label);
    if(r.isSummon){hip.rotation.x+=stride*forward;hip.rotation.z-=stride*lateral*.6;knee.rotation.x+=lift;ankle.rotation.x-=stride*forward*.3+lift*.4;}
    else{
      hip.position.y-=.075*blend;
      const step=-Math.cos(q)*.29*blend,bodyRise=(root.position.y-.15)/root.scale.y;
      footPose(r,label,r.foot.set(side*.19+step*lateral,.13+Math.max(0,Math.sin(q))*.13*blend-bodyRise,.04+step*forward));
      ankle.rotation.x+=Math.max(0,-Math.sin(q))*.12*blend;
    }
  }
  const wave=Math.cos(phase)*.18*blend;
  const left=r.left.set(-.48,1.02,.08-wave),right=r.right.set(.48,1.02,.08+wave);
  r.weapon.scale.setScalar(1);
  if(kind==='necro')root.userData.scytheSweep=null;
  const elapsed=action?.elapsed||0,q=action?THREE.MathUtils.clamp(elapsed/action.duration,0,1):0,pulse=action?Math.sin(Math.PI*q):0;
  r.string.visible=kind==='bow';r.arrow.visible=false;
  const body=r.parts.get('Body');body.rotation.z=Math.sin(phase)*.018*blend;
  if(!r.isSummon){
    body.scale.y=1+Math.sin(time*2.3)*.005*(1-blend);
    const head=r.parts.get('Head'),cape=r.parts.get('Cape');
    head.rotation.x+=Math.sin(time*1.8)*.012+blend*.025;
    head.rotation.y+=Math.sin(time*.85)*.025*(1-blend)-lateral*blend*.035;
    if(cape){cape.rotation.x+=.04+blend*.16+Math.sin(phase*2)*.035*blend+pulse*.09;cape.rotation.z+=Math.sin(phase)*.055*blend+Math.sin(time*1.4)*.014;}
    for(const [side,label] of sides){const tabard=r.parts.get('Tabard_'+label);if(tabard){tabard.rotation.x+=Math.sin(phase+(side<0?0:Math.PI))*.16*blend;tabard.rotation.z+=side*.025+Math.sin(time*1.7)*.012;}}
  }
  if(kind==='bow'){
    left.set(-.20,1.36,.50);r.weapon.position.copy(left);r.weapon.rotation.set(0,0,-.06);
    right.set(.25,1.20,.20+wave*.45);
    const shooting=action?.kind.startsWith('bow-');
    const pull=shooting?.55*(1-smooth(Math.min(1,elapsed/.14))):.04;
    if(shooting){const release=smooth(Math.min(1,elapsed/.22));right.set(-.20+.40*release,1.36-.08*release,.15+.12*release);body.rotation.y=-.10*(1-q);}
    stringPose(r,pull);
  }else if(kind==='staff'){
    right.set(.47,1.10+pulse*(action?.kind==='mage-meteor'?.60:.22),.20+pulse*.15);
    left.set(-.42,1.12+pulse*.35,.18+pulse*.32);
    r.weapon.position.copy(right);r.weapon.rotation.set(-pulse*.30,0,-.12-pulse*.15);
    body.rotation.x=-pulse*.08;
  }else if(kind==='necro'){
    right.set(.47,1.08,.20);left.set(-.45,1.10,.14);
    r.weapon.position.copy(right);r.weapon.rotation.set(0,0,-.12);
    if(sweep){
      const elapsed=sweep.duration-sweep.life,windup=sweep.windup||.10,fade=sweep.fadeTime||.20;
      let combatAngle=sweep.start+sweep.arc*sweep.prog;
      let stage='sweep';
      if(elapsed<windup){combatAngle=sweep.start-.75*(1-smooth(elapsed/windup));stage='windup';}
      else if(sweep.prog>=1){combatAngle+=.60*smooth((elapsed-windup-sweep.sweepTime)/fade);stage='follow-through';}
      const yaw=Math.PI/2-combatAngle-heading-r.scytheRestAngle;
      const full=smooth(Math.min(1,elapsed/sweep.duration));
      right.set(.26+Math.sin(yaw)*.12,1.20,.34+Math.cos(yaw)*.12);
      r.weapon.position.copy(right);r.weapon.rotation.set(Math.PI/2,yaw,0,'YXZ');r.weapon.scale.setScalar(1.18);
      left.copy(right);left.x-=Math.sin(yaw)*.24;left.z-=Math.cos(yaw)*.24;
      body.rotation.y=.40-.80*full;body.rotation.x=-.08*Math.sin(full*Math.PI);
      root.userData.scytheSweep={yaw,stage,progress:sweep.prog};
    }else if(action?.kind==='necro-summon'){
      left.set(-.39,1.25+pulse*.5,.25);right.set(.40,1.15+pulse*.40,.23);r.weapon.position.copy(right);r.weapon.rotation.x=-pulse*.22;
    }
  }else if(action){right.set(.38,1.18,.42);left.set(-.35,1.12,.28);}
  arm(r,'L',left);arm(r,'R',right);
  const metadata=root.userData.pose||(root.userData.pose={});metadata.phase=phase;metadata.blend=blend;metadata.kind=action?.kind||null;
}
export class PlayableHeroes{
  constructor(scene,assets,{S,toX,toZ,scale}){
    Object.assign(this,{scene,assets,S,toX,toZ,scale});this.heroes=new Map();this.summons=[];this.previous=null;this.motions=new WeakMap();this.summonBatches=new SummonBatches(scene);
    for(const [id,label] of [['bow','Arquero'],['staff','Mago'],['necro','Nigromante']]){
      const model=assets[id];model.name='Jugador / '+label;model.visible=false;model.scale.setScalar(scale);scene.add(model);this.heroes.set(id,rig(model));
    }
  }
  update(state,time,motion,overview,{skipHeroes=false,skipSummons=false}={}){
    if(this.previous!==state){this.previous=state;this.motions=new WeakMap();}
    for(const [id,r] of this.heroes){
      const active=!overview&&!skipHeroes&&state.weaponId===id;r.model.visible=active;if(!active)continue;
      const p=state.player,heading=Math.atan2(p.aimX,p.aimY),elapsed=p.action?time-p.action.startedAt:Infinity;
      const action=p.action&&elapsed>=0&&elapsed<p.action.duration?{...p.action,elapsed}:null;
      const sweep=id==='necro'?state.weaponEffects.findLast(e=>e.kind==='axe-sweep'&&e.life>0):null;
      r.model.position.set(this.toX(p.x),.15+(1-Math.cos(motion.phase*2))*.012*motion.blend,this.toZ(p.y));r.model.rotation.set(0,heading,0);
      pose(r,id,motion,time,heading,action,sweep);r.model.visible=active&&!(p.dashFx==='blink'&&p.dashTime>0);
    }
    let index=0;this.summonBatches.begin();
    if(!overview&&!skipSummons&&state.weaponId==='necro')for(const m of state.minions){
      if(m.life<=0)continue;
      if(!this.summons[index]){
        const model=this.assets.skeleton.clone(true);model.name='Aliado / esqueleto';this.scene.add(model);this.summons[index]=rig(model);this.summons[index].isSummon=true;this.summonBatches.register(this.summons[index]);
      }
      const r=this.summons[index++];r.model.visible=true;r.model.userData.minion=m;
      if(!this.motions.has(m))this.motions.set(m,createMotion(m.x,m.y,time));
      const mm=updateMotion(this.motions.get(m),m.x,m.y,time,.7,200,this.S),target=m.target||state.player;
      const heading=Math.atan2(target.x-m.x,target.y-m.y),size=.38*THREE.MathUtils.clamp(m.r/12,.7,4.5);
      r.model.position.set(this.toX(m.x),.15+Math.abs(Math.sin(mm.phase))*.01*mm.blend,this.toZ(m.y));r.model.rotation.set(0,heading,0);r.model.scale.setScalar(size);
      const action=m.swing>0?{kind:m.archer?'bow-shot':'skeleton-hit',elapsed:.18-m.swing,duration:.18}:null;
      pose(r,m.archer?'bow':'skeleton',mm,time,heading,action,null);r.weapon.visible=!!m.archer;
      r.model.userData.archer=!!m.archer;
      this.summonBatches.emit(r);
    }
    for(let i=index;i<this.summons.length;i++)this.summons[i].model.visible=false;
    this.summonBatches.end();
  }
}
