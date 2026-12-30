import * as THREE from 'three';
import {createMotion,updateMotion,smooth} from './animation.js?v=8217e0a98454';
import {createPickupArt} from './pickup-art.js?v=8217e0a98454';

const CAPACITY=8192;
const GAITS={
  normal:{stride:.34,knee:.48,arm:.29,bob:.018,lean:.04,step:1.1},
  heavy:{stride:.27,knee:.35,arm:.19,bob:.012,lean:.085,step:1.20},
  agile:{stride:.47,knee:.64,arm:.28,bob:.022,lean:.025,step:.98},
  stalk:{stride:.35,knee:.45,arm:.16,bob:.012,lean:.035,step:1.06},
  regal:{stride:.33,knee:.44,arm:.14,bob:.014,lean:.025,step:1.12},
  limp:{stride:.35,knee:.45,arm:.21,bob:.018,lean:.11,step:1.10}
};
// Lightweight original fallback; the old caprine asset remains archived unchanged.
function createTreasureGoblin(){
  const root=new THREE.Group();root.name='Duende del tesoro / modelo ligero';root.rotation.order='YXZ';
  const skin=new THREE.MeshStandardMaterial({color:'#91a34e',roughness:.95}),cloth=new THREE.MeshStandardMaterial({color:'#f2bf35',roughness:.8,emissive:'#6e3d05',emissiveIntensity:.24}),leather=new THREE.MeshStandardMaterial({color:'#dba522',roughness:.8,emissive:'#6e3d05',emissiveIntensity:.18}),dark=new THREE.MeshStandardMaterial({color:'#48252a',roughness:1}),gold=new THREE.MeshBasicMaterial({color:'#ffe16a',toneMapped:false});
  const sphere=new THREE.SphereGeometry(1,10,7),box=new THREE.BoxGeometry(1,1,1);
  const part=(parent,name,geometry,material,x,y,z,sx,sy,sz)=>{const m=new THREE.Mesh(geometry,material);m.name=name;m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;parent.add(m);return m;};
  const joint=(parent,name,x,y,z)=>{const g=new THREE.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g;};
  part(root,'Torso',sphere,cloth,0,1.0,.04,.34,.47,.27);
  part(root,'Cinturon',box,dark,0,.77,.08,.62,.10,.48);
  const sack=joint(root,'Sack_Pack',0,1.18,-.28);
  part(sack,'Saco remendado',sphere,leather,0,.13,-.12,.52,.68,.42);
  part(sack,'Parche',box,cloth,.31,.20,-.40,.24,.29,.035);
  for(const side of [-1,1]){
    const suffix=side<0?'L':'R';
    const leg=joint(root,'Leg_Upper_'+suffix,side*.19,.70,.05);
    part(leg,'Muslo',sphere,cloth,0,-.17,0,.13,.25,.15);
    const shin=joint(leg,'Leg_Lower_'+suffix,0,-.31,.015);
    part(shin,'Pantorrilla',sphere,skin,0,-.11,0,.09,.18,.095);
    const foot=joint(shin,'Leg_Foot_'+suffix,0,-.25,.035);
    part(foot,'Pie',sphere,skin,0,.01,.10,.12,.065,.23);
    const arm=joint(root,'Arm_Upper_'+suffix,side*.31,1.22,.10);
    part(arm,'Brazo',sphere,skin,side*.07,-.18,.06,.11,.27,.12);
    const hand=joint(arm,'Arm_Lower_'+suffix,side*.10,-.35,.14);
    part(hand,'Mano',sphere,skin,0,-.08,.07,.12,.15,.11);
    part(root,'Correa '+suffix,box,dark,side*.23,1.19,.23,.07,.56,.05);
    part(sack,'Moneda '+suffix,new THREE.CylinderGeometry(.08,.08,.035,8),gold,side*.28,-.12,-.43,1,1,1);
  }
  const head=joint(root,'Head_Goblin',0,1.47,.18);
  part(head,'Capucha',sphere,cloth,0,.04,-.04,.34,.36,.31);
  part(head,'Cara',sphere,skin,0,-.025,.15,.25,.26,.21);
  const nose=part(head,'Nariz',new THREE.ConeGeometry(.10,.38,7),skin,0,-.02,.42,1,1,1);nose.rotation.x=Math.PI/2;
  for(const side of [-1,1]){
    const ear=part(head,'Oreja '+side,new THREE.ConeGeometry(.14,.65,5),skin,side*.38,.12,.01,1,1,.40);ear.rotation.z=-side*1.12;
    part(head,'Ojo '+side,sphere,gold,side*.105,.055,.335,.05,.03,.025);
  }
  root.userData.parts=[];root.userData.materials=[];
  const materials=new Set();root.traverse(o=>{
    if(/^(Leg_|Arm_|Head_|Sack_)/.test(o.name))root.userData.parts.push({o,rotation:o.rotation.clone(),position:o.position.clone()});
    if(o.isMesh&&!materials.has(o.material)){materials.add(o.material);root.userData.materials.push({mat:o.material,color:o.material.color.clone()});}
  });
  return root;
}
export class WorldContent{
  constructor(scene,assets,manifest,{S,toX,toZ,actorScale}){
    Object.assign(this,{scene,assets,manifest,S,toX,toZ,actorScale});
    this.bossPools=new Map();this.chests=[];this.krampuses=[];this.counts=new Map();this.memories=new WeakMap();
    this.dummy=new THREE.Object3D();this.dummy.rotation.order='YXZ';
    this.pickupMeshes=[];
    const batch=(name,geometry,material)=>{
      const mesh=new THREE.InstancedMesh(geometry,material,CAPACITY);
      mesh.name='Recogibles / '+name;mesh.count=0;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(mesh);this.pickupMeshes.push(mesh);return mesh;
    };
    const basic=color=>new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide});
    const art=createPickupArt();
    const sprite=map=>new THREE.MeshBasicMaterial({map,transparent:true,alphaTest:.02,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
    const glow=color=>new THREE.MeshBasicMaterial({map:art.halo,color,transparent:true,opacity:.30,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false});
    this.xpGlow=batch('halo de experiencia',new THREE.PlaneGeometry(2.64,2.64),glow('#adff53'));
    this.xp=batch('experiencia pixelada',new THREE.PlaneGeometry(2,2),sprite(art.xp));
    this.xp.setColorAt(0,new THREE.Color('#ffffff'));
    this.ashGlow=batch('halo de llama',new THREE.PlaneGeometry(2.7,2.7),glow('#ff962e'));
    this.ash=batch('llama de ceniza',new THREE.PlaneGeometry(2,2.5),sprite(art.ash));
    this.loot=batch('cristal de botin',new THREE.OctahedronGeometry(1,0),basic('#60c6ff'));
  }
  reset(){this.memories=new WeakMap();}
  beginFrame(state,camera){
    this.state=state;this.camera=camera;this.counts.clear();this.chestCount=0;this.krampusCount=0;
    for(const pool of this.bossPools.values())for(const obj of pool)obj.visible=false;
    for(const obj of this.chests)obj.visible=false;
    for(const obj of this.krampuses)obj.visible=false;
    for(const mesh of this.pickupMeshes)mesh.count=0;
  }
  clone(key,name){
    const obj=this.assets[key].clone(true);obj.name=name;obj.rotation.order='YXZ';
    obj.userData.parts=[];obj.userData.materials=[];
    obj.traverse(o=>{
      if(o.isMesh){
        o.castShadow=true;o.receiveShadow=true;o.material=o.material.clone();
        obj.userData.materials.push({mat:o.material,color:o.material.color.clone()});
      }
      if(/^(Tentacle_|Orbit_|Wing_|Arm_|Leg_|Jaw_|Sack_|Bell_|Tongue_|Head_|Cape_|Chain_)/.test(o.name))obj.userData.parts.push({o,rotation:o.rotation.clone(),position:o.position.clone()});
    });
    this.scene.add(obj);return obj;
  }
  bossScale(e){return this.actorScale*1.25*THREE.MathUtils.clamp(e.r/52.8,.65,2.5);}
  bossHeight(e){return .25+(this.manifest[e.def?.id]?.height||3.5)*this.bossScale(e);}
  creaturePose(obj,motion,time,krampus=false,channeling=false,roaring=false,style='normal'){
    const gait=GAITS[style]||GAITS.normal;
    obj.userData.parts.forEach(({o,rotation,position},i)=>{
      o.rotation.copy(rotation);o.position.copy(position);
      const left=/_L(?:[._]?\d+)?$/.test(o.name);
      const phase=motion.phase+(left?0:Math.PI),blend=motion.blend;
      const limp=style==='limp'?(left?.62:1.10):1;
      const upper=-Math.cos(phase)*(style==='treasure'?.34:krampus?.48:gait.stride)*blend*limp;
      const lower=Math.max(0,Math.sin(phase))*(style==='treasure'?.42:krampus?.65:gait.knee)*blend*limp;
      if(o.name.startsWith('Leg_Upper'))o.rotation.x+=upper;
      else if(o.name.startsWith('Leg_Lower'))o.rotation.x+=lower;
      else if(o.name.startsWith('Leg_Foot'))o.rotation.x-=upper+lower;
      else if(o.name.startsWith('Arm_Upper')){o.rotation.x+=Math.cos(phase)*gait.arm*blend+(roaring?-.38:style==='treasure'&&channeling?-.75:0);}
      else if(o.name.startsWith('Arm_Lower'))o.rotation.x+=Math.max(0,Math.sin(phase))*.18*blend+(roaring?.20:0);
      else if(o.name.startsWith('Arm_Hand'))o.rotation.x+=Math.sin(phase)*.035*blend;
      else if(o.name.startsWith('Arm_'))o.rotation.x+=channeling?-.55:Math.cos(phase)*.29*blend;
      else if(o.name.startsWith('Head_'))o.rotation.y+=Math.sin(time*1.3)*.018;
      else if(o.name.startsWith('Cape_'))o.rotation.x+=Math.sin(time*1.7+i)*.024+Math.sin(motion.phase+i)*.045*blend;
      else if(o.name.startsWith('Chain_')){o.rotation.y+=Math.sin(motion.phase+i)*.08*blend;o.rotation.z+=Math.sin(time*1.4+i)*.025;}
      else if(o.name.startsWith('Sack_')){o.rotation.z+=Math.sin(motion.phase)*.075*blend;o.position.y+=Math.abs(Math.sin(motion.phase))*.025*blend;}
      else if(o.name.startsWith('Bell_'))o.rotation.x+=Math.sin(motion.phase*2+i)*.20*blend;
      else if(o.name.startsWith('Jaw_'))o.rotation.x+=roaring?.32:channeling?.20:Math.max(0,Math.sin(time*2.8))*.055;
      else if(o.name.startsWith('Tongue_'))o.rotation.z+=Math.sin(time*6)*.08;
      else if(o.name.startsWith('Tentacle_'))o.rotation.z+=Math.sin(time*1.7+i)*.08;
    });
  }
  krampusScale(e){return this.actorScale*THREE.MathUtils.clamp(e.r/23.4,.35,1.8);}
  krampusHeight(e){return .25+1.98*this.krampusScale(e);}
  krampus(e,time,player){
    const index=this.krampusCount++;
    if(!this.krampuses[index]){this.krampuses[index]=createTreasureGoblin();this.scene.add(this.krampuses[index]);}
    const obj=this.krampuses[index];obj.visible=true;
    if(!this.memories.has(e))this.memories.set(e,createMotion(e.x,e.y,time));
    const motion=updateMotion(this.memories.get(e),e.x,e.y,time,.60,e.speed||105,this.S);
    const heading=motion.blend>.1?Math.atan2(motion.dx,motion.dy):Math.atan2(player.x-e.x,player.y-e.y);
    obj.position.set(this.toX(e.x),.15+Math.abs(Math.sin(motion.phase))*.010*motion.blend,this.toZ(e.y));
    obj.scale.setScalar(this.krampusScale(e));obj.rotation.set(.045*motion.blend,heading,.018*Math.sin(motion.phase)*motion.blend);
    this.creaturePose(obj,motion,time,true,e.channeling,false,'treasure');
    for(const {mat,color} of obj.userData.materials){mat.color.copy(color);if(e.flash>0)mat.color.lerp(new THREE.Color('#fff0ce'),.5);}
    obj.userData.channeling=!!e.channeling;
  }
  boss(e,time,player){
    const key=this.manifest[e.def?.id]?e.def.id:'C2';
    if(!this.bossPools.has(key))this.bossPools.set(key,[]);
    const pool=this.bossPools.get(key),index=this.counts.get(key)||0;this.counts.set(key,index+1);
    if(!pool[index])pool[index]=this.clone(key,'Jefe / '+key+' / '+this.manifest[key].name);
    const obj=pool[index];obj.visible=true;obj.userData.bossId=key;
    if(!this.memories.has(e))this.memories.set(e,createMotion(e.x,e.y,time));
    const style=this.manifest[key]?.gait||'normal',gait=GAITS[style]||GAITS.normal;
    const motion=updateMotion(this.memories.get(e),e.x,e.y,time,gait.step,e.speed||90,this.S);
    const walking=key==='B1'||this.manifest[key]?.locomotion==='walk';
    const hovering=!walking&&['B3','C1','F2'].includes(key);
    obj.position.set(this.toX(e.x),.15+(hovering?.08*Math.sin(time*2):gait.bob*motion.blend*Math.abs(Math.sin(motion.phase)))+(e.leaping>0?.30:0),this.toZ(e.y));
    obj.scale.setScalar(this.bossScale(e));obj.rotation.set(0,Math.atan2(player.x-e.x,player.y-e.y),0);
    if(walking){
      obj.rotation.x=gait.lean*motion.blend;
      obj.rotation.z=Math.sin(motion.phase)*(style==='limp'?.035:.012)*motion.blend;
      obj.scale.y*=1+Math.sin(time*1.8)*.009;
      this.creaturePose(obj,motion,time,false,false,e.shootCd<.45||e.beamLock>0,style);
      obj.userData.walking=true;obj.userData.gait=style;
    }else obj.userData.parts.forEach((part,i)=>{
      part.o.rotation.copy(part.rotation);part.o.position.copy(part.position);
      if(part.o.name.startsWith('Tentacle_')){
        part.o.rotation.x+=Math.sin(time*2.3+i*.8)*.13;
        part.o.rotation.z+=Math.cos(time*1.7+i)*.10;
      }else if(part.o.name.startsWith('Orbit_')){
        part.o.rotation.y+=time*(i%2?.35:-.28);
        part.o.position.y+=Math.sin(time*2+i)*.05;
      }else if(part.o.name.startsWith('Wing_'))part.o.rotation.z+=Math.sin(time*1.8+i)*.08;
      else part.o.rotation.x+=Math.cos(motion.phase+(i%2?Math.PI:0))*.22*motion.blend;
    });
    for(const {mat,color} of obj.userData.materials){mat.color.copy(color);if(e.flash>0)mat.color.lerp(new THREE.Color('#fff4df'),.55);}
  }
  chest(c,time){
    const index=this.chestCount++;
    if(!this.chests[index]){
      const obj=this.clone('chest','Cofre / madera y bronce');
      obj.userData.lid=obj.getObjectByName('Lid_Hinge');this.chests.push(obj);
    }
    const obj=this.chests[index];obj.userData.chest=c;obj.visible=true;obj.position.set(this.toX(c.x),.15,this.toZ(c.y));
    obj.scale.setScalar(.85);
    obj.rotation.y=.12;
    if(!this.memories.has(c))this.memories.set(c,{openedAt:null});
    const memory=this.memories.get(c);
    if(c.opened&&memory.openedAt===null)memory.openedAt=time;
    const progress=c.opened?smooth((time-memory.openedAt)/.25):0;
    if(obj.userData.lid)obj.userData.lid.rotation.x=-1.35*progress;
    const fade=c.opened?Math.min(1,c.life/.3):1;
    for(const {mat} of obj.userData.materials){mat.visible=!this.paintedObjectsEnabled;mat.opacity=fade;mat.transparent=fade<.999;mat.depthWrite=fade>.5;}
    obj.userData.openProgress=progress;
  }
  write(mesh,pos,scale,quaternion=null,angle=0){
    if(mesh.count>=CAPACITY)return;
    const d=this.dummy;d.position.copy(pos);
    if(quaternion)d.quaternion.copy(quaternion);else d.rotation.set(.15,angle,.32);
    if(typeof scale==='number')d.scale.setScalar(scale);else d.scale.copy(scale);
    d.updateMatrix();mesh.setMatrixAt(mesh.count++,d.matrix);
  }
  pickups(orbs,time){
    const axes=this.camera.matrixWorld.elements;
    const billboard=(mesh,x,y,z,sx,sy=sx,sz=sx)=>{
      if(mesh.count>=CAPACITY)return;
      const offset=mesh.count++*16,a=mesh.instanceMatrix.array;
      a[offset]=axes[0]*sx;a[offset+1]=axes[1]*sx;a[offset+2]=axes[2]*sx;a[offset+3]=0;
      a[offset+4]=axes[4]*sy;a[offset+5]=axes[5]*sy;a[offset+6]=axes[6]*sy;a[offset+7]=0;
      a[offset+8]=axes[8]*sz;a[offset+9]=axes[9]*sz;a[offset+10]=axes[10]*sz;a[offset+11]=0;
      a[offset+12]=x;a[offset+13]=y;a[offset+14]=z;a[offset+15]=1;
    };
    for(const orb of orbs){
      const r=Math.max(.105,(orb.r||7)*this.S),x=this.toX(orb.x),z=this.toZ(orb.y);
      if(orb.kind==='xp'){
        const y=.28+Math.sin(time*3+orb.x)*.025,radius=r*.5,index=this.xp.count;
        billboard(this.xpGlow,x-axes[8]*.006,y-axes[9]*.006,z-axes[10]*.006,radius);
        billboard(this.xp,x,y,z,radius);
        const pulse=Math.sin(time*3+orb.x*.13+orb.y*.07);
        if(index<CAPACITY){const tint=this.xp.instanceColor.array,offset=index*3;tint[offset]=.90+pulse*.08;tint[offset+1]=1;tint[offset+2]=.85-pulse*.08;}
      }else if(orb.kind==='ash'){
        const radius=Math.max(.13,r)*1.15*.5,flicker=Math.sin(time*7+orb.x*.17),y=.35+Math.sin(time*3+orb.x)*.02;
        billboard(this.ashGlow,x-axes[8]*.008,y-axes[9]*.008,z-axes[10]*.008,radius);
        billboard(this.ash,x,y,z,radius*(.97+.03*flicker),radius*(1+.045*flicker),radius);
      }else{
        this.dummy.position.set(x,.28+Math.sin(time*3+orb.x)*.025,z);
        this.write(this.loot,this.dummy.position,r*1.2,null,time);
      }
    }
  }
  finishFrame(){
    for(const mesh of this.pickupMeshes)if(mesh.count){
      mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor){mesh.instanceColor.clearUpdateRanges();mesh.instanceColor.addUpdateRange(0,mesh.count*3);mesh.instanceColor.needsUpdate=true;}
    }
  }
}

const crater=new THREE.CircleGeometry(1,13);
const positions=crater.attributes.position;
for(let i=1;i<positions.count;i++){
  const radius=.82+.17*Math.sin(i*13.31);positions.setXY(i,positions.getX(i)*radius,positions.getY(i)*radius);
}
const debris=new THREE.DodecahedronGeometry(1,0);

// Rotura visual temporal: grietas ramificadas, placas levantadas y polvo.
// Todo usa el reloj del combate y desaparece junto con el efecto de habilidad.
export function drawGroundFracture(e,{effect,groundMark,beam,ball,toX,toZ,S}){
  const elapsed=e.duration-e.life,r=e.radius;
  const waveLife=Math.max(0,1-elapsed/.68),spread=.12+.88*smooth(elapsed/.32);
  const fade=1-smooth((elapsed-1.05)/1.15);
  for(const [k,hex] of [[1/3,'#fff0bb'],[2/3,'#ffc05c'],[1,'#ff782c']])groundMark(e.x,e.y,r*k*spread,hex,waveLife*.95,true);
  groundMark(e.x,e.y,r*spread,'#ff7f26',waveLife*.12);
  const hole=effect('crater',crater,'#241e1b',fade*.86);
  hole.position.set(toX(e.x),.18,toZ(e.y));hole.rotation.x=-Math.PI/2;hole.scale.setScalar(r*S*.24);
  groundMark(e.x,e.y,r*.20,'#ffd58e',Math.max(0,1-elapsed/.17)*.8);
  const growth=smooth(elapsed/.20);
  const segment=(a,b,width,color,alpha,height)=>{
    const dx=b.x-a.x,dy=b.y-a.y;
    const line=beam(a.x,a.y,Math.hypot(dx,dy),width,Math.atan2(dy,dx),color,alpha);line.position.y=height;
  };
  for(let i=0;i<9;i++){
    const angle=i*Math.PI*2/9+.16;
    let a={x:e.x+Math.cos(angle)*r*.16,y:e.y+Math.sin(angle)*r*.16};
    for(let j=1;j<=4;j++){
      const bend=angle+Math.sin(i*23+j*9)*.15;
      const distance=r*(.16+j*.19)*growth;
      const b={x:e.x+Math.cos(bend)*distance,y:e.y+Math.sin(bend)*distance};
      segment(a,b,8,'#17171b',fade,.19);
      segment(a,b,2.2,j%2?'#ffae4e':'#ffce7a',fade*.78,.202);
      if(j===2){
        const branch={x:b.x+Math.cos(angle+.6)*r*.20*growth,y:b.y+Math.sin(angle+.6)*r*.20*growth};
        segment(b,branch,5,'#17171b',fade,.19);segment(b,branch,1.6,'#e68e42',fade*.6,.203);
      }
      a=b;
    }
  }
  for(let i=0;i<15;i++){
    const angle=i*2.399+.1,delay=(i%4)*.018,age=Math.max(0,elapsed-delay);
    const travel=Math.min(1,age/.62),radius=r*S*(.16+(i%5)*.105+.12*travel);
    const y=.15+Math.max(0,Math.sin(Math.min(1,age/.72)*Math.PI))*(.3+(i%3)*.16);
    const size=.12+(i%4)*.045;
    const rock=effect('floor-fragment',debris,i%2?'#697080':'#454854',fade,true);
    rock.position.set(toX(e.x)+Math.cos(angle)*radius,y+size*.25,toZ(e.y)+Math.sin(angle)*radius);
    rock.scale.set(size*1.3,size*.35,size);
    rock.rotation.set(age*(i%2?3:-3),angle+age*.7,.2+age);
  }
  for(let i=0;i<6;i++){
    const angle=i*Math.PI/3+.3;
    const cloud=ball(e.x+Math.cos(angle)*r*.35*spread,e.y+Math.sin(angle)*r*.35*spread,25+elapsed*28,'#aba69b',.23);
    cloud.scale.y*=.35;cloud.material.opacity=waveLife*.16;
  }
}
