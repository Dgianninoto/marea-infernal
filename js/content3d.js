import * as THREE from 'three';
import {createPickupArt} from './pickup-art.js?v=8217e0a98454';

const CAPACITY=8192;
// Recogibles y zonas de clic para los cofres dibujados; sin modelos de actores.
export class WorldContent{
  constructor(scene,{S,toX,toZ}){
    Object.assign(this,{scene,S,toX,toZ});this.chests=[];
    this.chestGeometry=new THREE.PlaneGeometry(1.12,.98).translate(0,(.5-.12)*.98,0);
    this.chestMaterial=new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide});
    this.dummy=new THREE.Object3D();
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
  beginFrame(state,camera){
    this.state=state;this.camera=camera;this.chestCount=0;
    for(const obj of this.chests)obj.visible=false;
    for(const mesh of this.pickupMeshes)mesh.count=0;
  }
  chest(c){
    const index=this.chestCount++;
    if(!this.chests[index]){
      const hit=new THREE.Mesh(this.chestGeometry,this.chestMaterial);hit.name='Cofre ilustrado / zona de clic';
      this.scene.add(hit);this.chests.push(hit);
    }
    const obj=this.chests[index];obj.userData.chest=c;obj.visible=!c.opened;
    obj.position.set(this.toX(c.x),.15,this.toZ(c.y));obj.quaternion.copy(this.camera.quaternion);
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
