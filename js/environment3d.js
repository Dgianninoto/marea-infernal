import * as THREE from 'three';

// Decorative magma sits above the tiles; it never changes the arena's collisions.
export function createInfernalEnvironment(scene){
  const group=new THREE.Group();group.name='Ambiente / grietas de lava';scene.add(group);
  const molten=new THREE.ShaderMaterial({
    uniforms:{time:{value:0},tint:{value:new THREE.Color(1,.22,.012)}},side:THREE.DoubleSide,toneMapped:false,
    vertexShader:`varying vec3 surface;void main(){surface=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time;uniform vec3 tint;varying vec3 surface;
      void main(){
        float flow=sin(surface.x*8.+sin(surface.z*5.+time*.7)*1.6-time*1.1);
        float crust=sin(surface.z*18.+surface.x*13.+sin(surface.x*9.-time*.3));
        float heat=smoothstep(-.7,.9,flow*.65+crust*.35);
        vec3 color=mix(tint*.20,tint,heat);
        color=mix(color,mix(tint,vec3(1.),.55),pow(heat,7.)*.65);
        gl_FragColor=vec4(color,1.);
      }`
  });
  const basalt=new THREE.MeshBasicMaterial({color:'#160c13',side:THREE.DoubleSide});
  function ribbon(points,width,material,y,name){
    const vertices=[];
    for(let i=0;i<points.length-1;i++){
      const [x,z]=points[i],[nx,nz]=points[i+1],len=Math.hypot(nx-x,nz-z);
      const dx=-(nz-z)/len*width,dz=(nx-x)/len*width;
      const a=[x+dx,y,z+dz],b=[x-dx,y,z-dz],c=[nx+dx,y,nz+dz],d=[nx-dx,y,nz-dz];
      vertices.push(...a,...b,...c,...b,...d,...c);
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    const mesh=new THREE.Mesh(geo,material);mesh.name=name;group.add(mesh);
  }
  // Broken, irregular seams rather than straight painted stripes.
  const paths=[
    [[-14,-12],[-12.9,-10.8],[-13.1,-9.6],[-11.8,-8.7],[-12.2,-7.1]],
    [[12,-12.8],[11.3,-11.7],[11.7,-10.5],[10.8,-9.2],[11.4,-7.8]],
    [[-13,5],[-11.8,5.7],[-12,7],[-10.9,7.8],[-11.4,9.7]],
    [[9.6,13.6],[9.1,12.6],[10,11.8],[9.5,10.6],[10.4,9.4]],
    [[-5.6,-7.4],[-4.9,-6.6],[-5.3,-5.8],[-4.3,-4.9]],
    [[5.2,3.3],[6,4.1],[5.7,4.9],[6.8,5.7],[6.5,6.7]],
    [[-3,10],[-2.4,9.3],[-2.8,8.5],[-1.9,7.8]],
    [[2.5,-13.4],[1.9,-12.3],[2.5,-11.6],[1.8,-10.7]]
  ];
  for(const [i,points] of paths.entries()){
    const width=i<4?.12:.065;
    ribbon(points,width*2.2,basalt,.151,'Borde carbonizado / '+i);
    ribbon(points,width,molten,.155,'Lava / fisura '+i);
    const mid=points[2],end=[mid[0]+(i%2?-1.1:1.1),mid[1]+.8];
    ribbon([mid,end],width*.48,molten,.156,'Lava / ramificacion '+i);
  }
  ribbon([[-18,-18],[-18,18],[18,18],[18,-18],[-18,-18]],1.1,molten,-.25,'Lava / foso exterior');
  for(const [x,z] of [[-12,-9],[11,11],[5.7,4.9]]){
    const light=new THREE.PointLight('#ff3e0c',8,5,2);light.position.set(x,.7,z);group.add(light);
  }
  const embers=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.018),new THREE.MeshBasicMaterial({color:'#ff9c39',toneMapped:false}),48);
  embers.name='Ambiente / brasas flotantes';group.add(embers);
  const dummy=new THREE.Object3D();
  return {group,setPalette(palette){
    molten.uniforms.tint.value.set(palette.vein);embers.material.color.set(palette.glow);
    for(const o of group.children)if(o.isPointLight)o.color.set(palette.glow);
  },update(time){
    molten.uniforms.time.value=time;
    for(let i=0;i<48;i++){
      const path=paths[i%paths.length],point=path[i%path.length],phase=(time*.22+i*.618)%1;
      dummy.position.set(point[0]+Math.sin(time*.6+i)*.16,.24+phase*1.8,point[1]+Math.cos(time*.4+i)*.12);
      dummy.scale.setScalar(Math.sin(phase*Math.PI));dummy.updateMatrix();embers.setMatrixAt(i,dummy.matrix);
    }
    embers.instanceMatrix.needsUpdate=true;
  }};
}
