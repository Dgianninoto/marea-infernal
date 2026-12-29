import * as THREE from 'three';

export function createAnimatedWorld({scene,camera,manifest,toX,toZ}){
  let painted=false;
  const flameMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
    uniforms:{time:{value:0},tint:{value:new THREE.Color('#ff7119')}},
    vertexShader:`varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time;uniform vec3 tint;varying vec2 tex;
      void main(){float y=tex.y;float bend=sin(y*9.-time*5.)*.08*y+sin(time*3.)*.045*y;
        float x=abs(tex.x-.5-bend);float width=pow(1.-y,.75)*.36;
        width*=.85+.15*sin(y*26.-time*9.);
        float alpha=(1.-smoothstep(width-.015,width+.025,x))*smoothstep(0.,.09,y);
        float core=clamp(1.-x/max(.01,width)-y*.65,0.,1.);
        vec3 color=mix(tint,vec3(1.,.92,.6),pow(core,2.));
        gl_FragColor=vec4(color,alpha*(1.-smoothstep(.9,1.,y)));}`});
  const brazierRoot=new THREE.Group();brazierRoot.name='Calderos / fuego animado';scene.add(brazierRoot);
  const flames=[],lights=[];
  const plane=new THREE.PlaneGeometry(1.05,1.35);
  for(const c of manifest.colliders.filter(o=>o.name.startsWith('Brasero / base'))){
    const x=(c.minX+c.maxX)/2,z=-(c.minY+c.maxY)/2;
    const flame=new THREE.Mesh(plane,flameMaterial);flame.position.set(x,2.16,z);flame.name='Llama / caldero';brazierRoot.add(flame);flames.push(flame);
    const light=new THREE.PointLight('#ff8c32',8,5,2);light.position.set(x,2,z);brazierRoot.add(light);lights.push(light);
  }
  const sparks=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.023),new THREE.MeshBasicMaterial({color:'#ffc15a',toneMapped:false}),flames.length*9);
  sparks.name='Calderos / chispas';brazierRoot.add(sparks);const dummy=new THREE.Object3D();
  const portal=new THREE.Group();portal.name='Portal / umbral animado';portal.visible=false;scene.add(portal);
  const stone=new THREE.MeshStandardMaterial({color:'#322a3c',metalness:.35,roughness:.5});
  const energy=new THREE.MeshBasicMaterial({color:'#74dfff',toneMapped:false,transparent:true,opacity:.9,side:THREE.DoubleSide});
  const diskMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
    uniforms:{time:{value:0},tint:{value:new THREE.Color('#65d7ff')}},
    vertexShader:`varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time;uniform vec3 tint;varying vec2 tex;
      void main(){vec2 p=tex-.5;float r=length(p)*2.;float a=atan(p.y,p.x);
        float swirl=.5+.5*sin(a*5.-r*17.+time*3.);
        float filaments=pow(swirl,5.);float rim=smoothstep(.55,.95,r);
        vec3 color=mix(vec3(.012,.008,.035),tint,filaments*.45+rim*.7);
        float eye=exp(-r*9.)*.4;color+=tint*eye;
        gl_FragColor=vec4(color,(1.-smoothstep(.94,1.,r))*.94);}`});
  const surface=new THREE.Mesh(new THREE.PlaneGeometry(2,2),diskMaterial);surface.scale.set(.70,1.09,1);surface.name='Portal / vortice';portal.add(surface);
  const frame=new THREE.Mesh(new THREE.TorusGeometry(1,.115,6,48),stone);frame.scale.set(.77,1.17,1);frame.position.z=-.03;frame.name='Portal / marco';portal.add(frame);
  const rings=[];
  for(let i=0;i<2;i++){
    const ring=new THREE.Mesh(new THREE.RingGeometry(.97,1,64,1,0,Math.PI*1.55),energy);ring.scale.set(.73+i*.10,1.12+i*.10,1);ring.position.z=.025+i*.01;portal.add(ring);rings.push(ring);
  }
  const runes=new THREE.Group();portal.add(runes);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,o=new THREE.Mesh(new THREE.OctahedronGeometry(.07,0),energy);
    o.position.set(Math.cos(a)*.79,Math.sin(a)*1.20,.09);o.scale.set(.65,1.6,.4);o.rotation.z=a;runes.add(o);
  }
  const motes=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.026),energy,36);motes.name='Portal / particulas';portal.add(motes);
  return {portal,brazierRoot,setPainted(value){painted=value;},update(state,time,palette){
    flameMaterial.uniforms.time.value=time;flameMaterial.uniforms.tint.value.set(palette?.glow||'#ff7119');
    sparks.material.color.set(palette?.glow||'#ffc15a');
    flames.forEach((f,i)=>{
      f.visible=!painted;
      f.rotation.y=Math.atan2(camera.position.x-f.position.x,camera.position.z-f.position.z);
      f.scale.set(1+.08*Math.sin(time*8+i),1+.13*Math.sin(time*6+i*2),1);
      lights[i].intensity=6.5+1.4*Math.sin(time*9+i)+.8*Math.sin(time*17+i);lights[i].color.copy(flameMaterial.uniforms.tint.value);
      for(let j=0;j<9;j++){
        const q=(time*.55+j*.137+i*.21)%1;
        dummy.position.set(f.position.x+Math.sin(j*6+time)*(.08+q*.18),1.7+q*1.95,f.position.z+Math.cos(j*4-time)*(.08+q*.18));
        dummy.scale.setScalar(Math.sin(q*Math.PI));dummy.rotation.set(0,0,0);dummy.updateMatrix();sparks.setMatrixAt(i*9+j,dummy.matrix);
      }
    });sparks.instanceMatrix.needsUpdate=true;
    portal.visible=!!state.stagePortal&&!painted;if(!portal.visible)return;
    const p=state.stagePortal;portal.position.set(toX(p.x),1.40,toZ(p.y));
    portal.rotation.y=Math.atan2(camera.position.x-portal.position.x,camera.position.z-portal.position.z);
    const tint=p.final?'#d2a2ff':['#ffb05f','#65d7ff','#ff6682'][Math.floor(state.wave/10)%3];
    energy.color.set(tint);diskMaterial.uniforms.tint.value.set(tint);diskMaterial.uniforms.time.value=time;
    rings[0].rotation.z=time*.5;rings[1].rotation.z=-time*.32;runes.scale.setScalar(1+.015*Math.sin(time*3));
    for(let i=0;i<36;i++){
      const a=i*2.399+time*.45,r=.9+.1*Math.sin(time*2+i);
      dummy.position.set(Math.cos(a)*r*.8,Math.sin(a)*r*1.25,.10+.10*Math.sin(time*2+i));dummy.scale.setScalar(.5+.5*Math.sin(time*3+i)**2);dummy.updateMatrix();motes.setMatrixAt(i,dummy.matrix);
    }motes.instanceMatrix.needsUpdate=true;
    portal.userData.clock=time;
  }};
}

export function createHostileProjectiles(scene,{S,toX,toZ}){
  const root=new THREE.Group();root.name='Proyectiles / hostiles';scene.add(root);
  const sphere=new THREE.IcosahedronGeometry(1,1),ring=new THREE.RingGeometry(.95,1,24);
  const batches={},dummy=new THREE.Object3D(),capacity=8192;
  for(const [key,color,opacity,geo] of [
    ['fireball-core','#fff2a8',1,sphere],['fireball-shell','#ff5b0a',.40,sphere],['fireball-flame','#ff9b20',.65,sphere],
    ['arcane-core','#d8f8ff',1,sphere],['arcane-shell','#6087ff',.40,sphere],['arcane-trail','#746bff',.5,sphere],['arcane-orbit','#9adfff',.9,ring]
  ]){
    const material=new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,side:THREE.DoubleSide,toneMapped:false});
    const mesh=new THREE.InstancedMesh(geo,material,capacity);mesh.name='Proyectiles / '+key;mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(mesh);batches[key]=mesh;
  }
  function put(key,x,y,z,sx,sy=sx,sz=sx,rx=0,ry=0){
    const mesh=batches[key];if(mesh.count>=capacity)return;
    dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(rx,ry,0);dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,dummy.matrix);
  }
  return {root,update(bullets,time){
    for(const mesh of Object.values(batches))mesh.count=0;
    for(const b of bullets){
      const arcane=b.visual==='arcane'||(!b.visual&&b.col==='#7fb3ff');
      const kind=arcane?'arcane':'fireball',r=Math.max(.06,b.r*S),speed=Math.hypot(b.vx,b.vy)||1,dx=b.vx/speed,dz=b.vy/speed;
      const x=toX(b.x),z=toZ(b.y),height=.70;
      put(kind+'-core',x,height,z,r*.83);
      put(kind+'-shell',x,height,z,r*(1.18+.10*Math.sin(time*23+b.x)));
      if(arcane)put('arcane-orbit',x,height,z,r*1.4,r*1.4,r*1.4,time*5,time*3);
      for(let i=0;i<(arcane?3:6);i++){
        const q=(i+1)/6,offset=r*(i+1)*.65,wiggle=Math.sin(time*22-i*1.6+b.y)*r*q*.6,size=r*(1-q*.8);
        put(arcane?'arcane-trail':'fireball-flame',x-dx*offset-dz*wiggle,height+Math.sin(time*16+i)*r*q*.5,z-dz*offset+dx*wiggle,size,size*(arcane?1:1.25),size,0,time*8+i);
      }
    }
    for(const mesh of Object.values(batches))if(mesh.count){mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true;}
  }};
}
