import * as THREE from 'three';
const clamp01=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
export function createEnemySignals(scene,{S,toX,toZ,poseFor}){
  const root=new THREE.Group();root.name='Enemigos / senales instanciadas';scene.add(root);
  const dummy=new THREE.Object3D(),color=new THREE.Color(),batches={},capacity=4096,sphere=new THREE.IcosahedronGeometry(1,1),disc=new THREE.CircleGeometry(1,48),ring=new THREE.RingGeometry(.96,1,48),box=new THREE.BoxGeometry(1,1,1);
  const add=(key,geo,hex,opacity,limit=capacity)=>{
    const mesh=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({color:hex,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),limit);
    mesh.name='Senal / '+key;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);if(geo===disc||geo===ring||geo===box)mesh.renderOrder=-9;root.add(mesh);batches[key]=mesh;
  };
  add('carga arcana',sphere,'#56c9ec',.68);add('halo arcano',sphere,'#4e7df3',.22);add('nucleo de area',sphere,'#ff8a22',.65);add('aviso de portador',ring,'#ffbf65',.5);
  add('sombra de actores',new THREE.PlaneGeometry(2,2),'#120c19',.3);
  batches['sombra de actores'].material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:'varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 tex;void main(){float r=length((tex-.5)*2.);if(r>1.)discard;gl_FragColor=vec4(.018,.01,.025,.68*exp(-r*r*1.4)*(1.-smoothstep(.7,1.,r)));}'});
  batches['sombra de actores'].renderOrder=-12;
  // Identificadores permanentes, agrupados por tipo sin luces individuales.
  add('especial caster',new THREE.RingGeometry(.88,1,24),'#63ddff',.85);
  add('especial bomber',new THREE.RingGeometry(.86,1,4),'#ffaf48',.9);
  add('especial leaper',new THREE.RingGeometry(.85,1,3),'#e7a0ff',.85);
  const sole=new THREE.Shape();sole.moveTo(-.18,-.48);sole.bezierCurveTo(-.42,-.20,-.34,.30,-.20,.45);sole.bezierCurveTo(.14,.62,.40,.34,.27,.10);sole.bezierCurveTo(.16,-.10,.31,-.42,.12,-.49);sole.closePath();
  const footprint=new THREE.ShapeGeometry(sole,5);
  for(const [stage,opacity] of [['nueva',.78],['media',.42],['vieja',.15]])add('huella '+stage,footprint,'#ffda55',opacity,48);
  let trailState=null,tracks=new WeakMap(),footprints=[];
  add('area aviso',disc,'#ff693b',.18);add('area activa',disc,'#ff250e',.65);add('area borde',ring,'#ffc77b',.70);
  add('salto destino',disc,'#ff4c24',.22,16);add('salto borde',ring,'#ffe397',.95,16);add('salto progreso',ring,'#ff9b35',.65,16);
  add('trio aura',ring,'#ffffff',.85,16);add('trio carga',sphere,'#ffffff',.65,16);
  add('rayo aviso',box,'#ff6426',.28,32);add('rayo borde',box,'#ffc976',.9,64);add('rayo activo',box,'#ff4015',.8,32);add('rayo nucleo',box,'#ffe8a3',.95,32);
  function put(key,x,y,z,r,ground=false,hex=null){
    const mesh=batches[key];if(mesh.count>=mesh.instanceMatrix.count)return;
    dummy.position.set(x,y,z);dummy.scale.setScalar(r);dummy.rotation.set(ground?Math.PI/2:0,0,0);dummy.updateMatrix();const i=mesh.count++;mesh.setMatrixAt(i,dummy.matrix);if(hex)mesh.setColorAt(i,color.set(hex));
  }
  function line(key,b,width,height=.03,offset=0){
    const mesh=batches[key];if(mesh.count>=mesh.instanceMatrix.count)return;
    const cos=Math.cos(b.ang),sin=Math.sin(b.ang);
    dummy.position.set(toX(b.x)+cos*b.len*S/2-sin*offset,.30+height/2,toZ(b.y)+sin*b.len*S/2+cos*offset);
    dummy.rotation.set(0,-b.ang,0);dummy.scale.set(b.len*S,height,width);dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,dummy.matrix);
  }
  return {root,update(state,time,overview){
    for(const m of Object.values(batches))m.count=0;
    if(trailState!==state){trailState=state;tracks=new WeakMap();footprints=[];}
    footprints=footprints.filter(mark=>state.time-mark.time<2.4);
    let largestCharge=0;
    if(!overview){
      const shadow=e=>put('sombra de actores',toX(e.x)+.025,.273,toZ(e.y)+.025,Math.max(12,e.r||12)*S*2.05,true);
      if(!(state.player.dashFx==='blink'&&state.player.dashTime>0))shadow(state.player);
      for(const e of state.bosses)if(e.hp>0)shadow(e);
      for(const e of state.minions)if(e.life>0)shadow(e);
      for(const e of state.enemies){
        if(e.hp<=0)continue;
        shadow(e);
        const pose=poseFor(e),scale=pose?.scale??.5,heading=pose?.heading??Math.atan2(state.player.x-e.x,state.player.y-e.y),sin=Math.sin(heading),cos=Math.cos(heading),x=toX(e.x),z=toZ(e.y);
        if(e.type==='goblin'){
          let track=tracks.get(e);
          if(!track){track={x:e.x,y:e.y,side:1};tracks.set(e,track);}
          const dx=e.x-track.x,dy=e.y-track.y,distance=Math.hypot(dx,dy);
          if(distance>180){track.x=e.x;track.y=e.y;}
          else if(distance>=24&&!e.channeling){
            const ux=dx/distance,uy=dy/distance,side=track.side*e.r*.27;
            footprints.push({x:e.x-ux*e.r*.5-uy*side,y:e.y-uy*e.r*.5+ux*side,angle:Math.atan2(dy,dx),time:state.time});
            if(footprints.length>48)footprints.shift();track.x=e.x;track.y=e.y;track.side*=-1;
          }
        }
        if(e.type==='caster'||e.type==='bomber'||e.type==='leaper'){
          put('especial '+e.type,x,.292,z,Math.max(e.r*1.35*S,.17),true);
        }
        if(e.type==='caster'){
          const inRange=Math.hypot(e.x-state.player.x,e.y-state.player.y)<520;
          const charge=e.trio?0:clamp01(e.castCharge??(inRange?1-e.shootCd/.65:0));
          if(charge<=0)continue;
          const radius=(.035+charge*.068)*(1+.04*Math.sin(time*17+e.x)),px=pose?.signalPoint?.x??(x+(cos*.57+sin*.23)*scale),pz=pose?.signalPoint?.z??(z+(-sin*.57+cos*.23)*scale),y=pose?.signalPoint?.y??(.15+1.87*scale);
          put('carga arcana',px,y,pz,radius);put('halo arcano',px,y,pz,radius*1.35);largestCharge=Math.max(largestCharge,radius);
        }else if(e.type==='bomber'){
          const inRange=Math.hypot(e.x-state.player.x,e.y-state.player.y)<460;
          const charge=clamp01(e.bombCharge??(inRange?1-e.bombCd/3.2:0));
          put('nucleo de area',pose?.signalPoint?.x??(x+sin*.34*scale),pose?.signalPoint?.y??(.15+1.1*scale),pose?.signalPoint?.z??(z+cos*.34*scale),.05+charge*.025);
          if(charge>.7)put('aviso de portador',x,.285,z,e.r*1.1*S,true);
        }
      }
      for(const mark of footprints){
        const age=state.time-mark.time,key='huella '+(age<.7?'nueva':age<1.5?'media':'vieja'),mesh=batches[key];
        dummy.position.set(toX(mark.x),.297,toZ(mark.y));dummy.rotation.set(-Math.PI/2,0,-mark.angle-Math.PI/2);dummy.scale.setScalar(14*S);dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,dummy.matrix);
      }
      for(const a of state.aoes){
        put(a.warn>0?'area aviso':'area activa',toX(a.x),.275,toZ(a.y),a.r*S,true);
        put('area borde',toX(a.x),.285,toZ(a.y),a.r*S,true);
      }
      for(const boss of state.bosses){
        if(boss.hp<=0)continue;
        if(boss.leaping>0&&Number.isFinite(boss.leapTx)&&Number.isFinite(boss.leapTy)){
          const x=toX(boss.leapTx),z=toZ(boss.leapTy),r=window.BOSS_LEAP_R*S;
          const total=(window.BOSS_LEAP_WARN||.6)+(boss.leapTime||0),progress=clamp01(1-boss.leaping/total);
          put('salto destino',x,.275,z,r,true);put('salto borde',x,.285,z,r,true);
          put('salto progreso',x,.29,z,r*Math.max(.08,1-progress),true);
        }
      }
      for(const b of state.beams){
        if(b.warn>0){
          line('rayo aviso',b,b.w*S);
          line('rayo borde',b,.025,.035,-b.w*S/2);line('rayo borde',b,.025,.035,b.w*S/2);
        }else if(b.active>0){line('rayo activo',b,b.w*S,.12);line('rayo nucleo',b,b.w*S*.18,.14);}
      }
      const trio=state.bossTrio;
      if(trio)for(const boss of trio.members){
        if(boss.hp<=0||!boss.trio)continue;
        const hex=boss.def?.glow||'#ffd24a',x=toX(boss.x),z=toZ(boss.y),r=boss.r*S*1.25;
        put('trio aura',x,.29,z,r,true,hex);
        if(trio.phase==='charge'){
          const progress=clamp01(trio.t/(window.BOSS_TRIO_CHARGE||.9));
          put('trio aura',x,.295,z,r*(1.6-progress*.5),true,hex);
          for(let i=0;i<3;i++){
            const a=time*3+i*Math.PI*2/3,orbit=r*(1.4-progress*.5);
            put('trio carga',x+Math.cos(a)*orbit,.55+progress*.4,z+Math.sin(a)*orbit,.055+progress*.025,false,hex);
          }
        }
      }
    }
    root.userData.maxChargeRadius=largestCharge;
    for(const m of Object.values(batches)){
      m.visible=m.count>0;if(!m.count)continue;m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,m.count*16);m.instanceMatrix.needsUpdate=true;if(m.instanceColor){m.instanceColor.clearUpdateRanges();m.instanceColor.addUpdateRange(0,m.count*3);m.instanceColor.needsUpdate=true;}
    }
  }};
}
