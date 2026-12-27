import * as THREE from 'three';

// Preserve every joint pose but send shared skeleton geometry to the GPU in batches.
export class SummonBatches{
  constructor(scene){
    this.root=new THREE.Group();this.root.name='Aliados / esqueletos instanciados';scene.add(this.root);
    this.batches=new Map();this.capacity=2048;this.dummy=new THREE.Object3D();
    this.a=new THREE.Vector3();this.b=new THREE.Vector3();this.direction=new THREE.Vector3();this.forward=new THREE.Vector3(0,0,1);
    this.string=this.create('strings',new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:'#ded8b4'}),'Cuerdas');this.string.castShadow=false;
  }
  create(key,geometry,material,name){
    const mesh=new THREE.InstancedMesh(geometry,material,this.capacity);mesh.name='Aliados / lote / '+name;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.root.add(mesh);this.batches.set(key,mesh);return mesh;
  }
  register(r){
    r.renderSources=[];
    r.model.traverse(source=>{
      if(source.isMesh){
        const held=r.arrow.children.indexOf(source);
        const key=held>=0?'held-arrow-'+held:source.geometry.uuid+':'+(source.material.uuid||'multi');
        const batch=this.batches.get(key)||this.create(key,source.geometry,source.material,source.name);
        if(/Luz|Cuenca|Flecha/.test(source.name))batch.castShadow=false;
        r.renderSources.push({source,batch});
      }
      if(source.isMesh||source.isLine){source.layers.set(1);source.castShadow=false;}
    });
  }
  begin(){for(const mesh of this.batches.values())mesh.count=0;}
  emit(r){
    r.model.updateMatrixWorld(true);
    for(const {source,batch} of r.renderSources){
      if(batch.count>=this.capacity)continue;
      let visible=true;
      for(let o=source;o&&o!==r.model.parent;o=o.parent)if(!o.visible){visible=false;break;}
      if(visible)batch.setMatrixAt(batch.count++,source.matrixWorld);
    }
    if(r.weapon.visible&&r.string.visible){
      const attr=r.string.geometry.attributes.position;
      for(let i=0;i<2;i++){
        if(this.string.count>=this.capacity)break;
        this.a.fromBufferAttribute(attr,i).applyMatrix4(r.weapon.matrixWorld);this.b.fromBufferAttribute(attr,i+1).applyMatrix4(r.weapon.matrixWorld);
        this.direction.subVectors(this.b,this.a);const length=this.direction.length();
        const thickness=.005*Math.max(.8,r.model.scale.x/.38);
        this.dummy.position.copy(this.a).add(this.b).multiplyScalar(.5);this.dummy.quaternion.setFromUnitVectors(this.forward,this.direction.normalize());this.dummy.scale.set(thickness,thickness,length);this.dummy.updateMatrix();this.string.setMatrixAt(this.string.count++,this.dummy.matrix);
      }
    }
  }
  end(){
    for(const mesh of this.batches.values()){
      mesh.visible=mesh.count>0;
      if(mesh.count){mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true;}
    }
  }
}
