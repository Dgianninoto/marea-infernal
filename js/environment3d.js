import * as THREE from 'three';

// Decorative magma sits above the tiles; it never changes the arena's collisions.
export function createInfernalEnvironment(scene,{paintedLava=null}={}){
  const group=new THREE.Group();group.name='Ambiente / grietas de lava';scene.add(group);
  const molten=new THREE.ShaderMaterial({
    uniforms:{time:{value:0},tint:{value:new THREE.Color(1,.22,.012)},wash:{value:0},paintedLava:{value:paintedLava},painted:{value:0}},side:THREE.DoubleSide,toneMapped:false,
    vertexShader:`varying vec3 surface;varying vec2 shoreUv;void main(){surface=position;shoreUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time,painted,wash;uniform vec3 tint;uniform sampler2D paintedLava;varying vec3 surface;varying vec2 shoreUv;
      void main(){
        float flow=sin(surface.x*8.+sin(surface.z*5.+time*.7)*1.6-time*1.1);
        float crust=sin(surface.z*18.+surface.x*13.+sin(surface.x*9.-time*.3));
        float heat=smoothstep(-.7,.9,flow*.65+crust*.35);
        vec3 color=mix(tint*.20,tint,heat);
        color=mix(color,mix(tint,vec3(1.),.55),pow(heat,7.)*.65);
        if(painted>.5){
          vec2 uv=surface.xz*.32+vec2(time*.012,-time*.009);
          uv+=vec2(sin(surface.z*2.+time*.3),cos(surface.x*2.-time*.25))*.018;
          vec3 pigment=texture2D(paintedLava,uv).rgb;
          float value=dot(pigment,vec3(.2126,.7152,.0722));pigment=mix(pigment,vec3(value)*tint/max(.05,dot(tint,vec3(.2126,.7152,.0722))),wash);
          color=pigment*(.9+.1*sin(time*1.8+surface.x*.8));
          float coast=.8+.1*sin(surface.x*11.+surface.z*9.);
          color=mix(color,vec3(.07,.015,.025),smoothstep(coast-.12,coast,abs(shoreUv.y-.5)*2.));
        }
        gl_FragColor=vec4(color,1.);
        if(painted>.5){
          #include <colorspace_fragment>
        }
      }`
  });
  const basalt=new THREE.MeshBasicMaterial({color:'#160c13',side:THREE.DoubleSide});
  function ribbon(points,width,material,y,name){
    const vertices=[],uvs=[],indices=[];
    for(let i=0;i<points.length;i++){
      const [x,z]=points[i],prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)];
      const dx=next[0]-prev[0],dz=next[1]-prev[1],len=Math.hypot(dx,dz)||1;
      const px=-dz/len*width,pz=dx/len*width;
      vertices.push(x+px,y,z+pz,x-px,y,z-pz);uvs.push(i/(points.length-1),0,i/(points.length-1),1);
      if(i<points.length-1){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geo.setIndex(indices);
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
  embers.name='Ambiente / cenizas flotantes';group.add(embers);
  const dummy=new THREE.Object3D();
  let emberLimit=48;
    return {group,setQuality(value){emberLimit=value==='light'?16:value==='balanced'?32:48;embers.count=emberLimit;},setPainted(active){molten.uniforms.painted.value=active&&paintedLava?1:0;},setPalette(palette){
    molten.uniforms.wash.value=palette.vein==='#ff570d'?0:.88;
    molten.uniforms.tint.value.set(palette.vein);embers.material.color.set(palette.glow);
    for(const o of group.children)if(o.isPointLight)o.color.set(palette.glow);
  },update(time){
    molten.uniforms.time.value=time;
    for(let i=0;i<emberLimit;i++){
      const path=paths[i%paths.length],point=path[i%path.length],phase=(time*.22+i*.618)%1;
      dummy.position.set(point[0]+Math.sin(time*.6+i)*.16,.24+phase*1.8,point[1]+Math.cos(time*.4+i)*.12);
      dummy.scale.setScalar(Math.sin(phase*Math.PI));dummy.updateMatrix();embers.setMatrixAt(i,dummy.matrix);
    }
    embers.instanceMatrix.clearUpdateRanges();embers.instanceMatrix.addUpdateRange(0,emberLimit*16);embers.instanceMatrix.needsUpdate=true;
  }};
}
