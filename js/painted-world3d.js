import * as THREE from 'three';

export async function createPaintedWorld(scene,{S,toX,toZ,camera,manifest}){
  const atlasUrl=new URL('../assets/art/objects/objetos-pintados-v01.webp?v='+new URL(import.meta.url).searchParams.get('v'),import.meta.url);
  const atlas=await new THREE.TextureLoader().loadAsync(atlasUrl.href);atlas.colorSpace=THREE.SRGBColorSpace;atlas.premultiplyAlpha=true;
  atlas.minFilter=THREE.LinearMipmapLinearFilter;atlas.magFilter=THREE.LinearFilter;atlas.anisotropy=2;
  const capacity=256,geometry=new THREE.PlaneGeometry(1,1),frames=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4),tints=new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3);
  geometry.setAttribute('propFrame',frames);geometry.setAttribute('propTint',tints);
  const flameTint={value:new THREE.Color(1,1,1)},flameWash={value:0},gameTime={value:0};
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,uniforms:{atlas:{value:atlas},flameTint,flameWash,gameTime},
    vertexShader:`attribute vec4 propFrame;attribute vec3 propTint;varying vec2 tex;varying vec4 frame;varying vec3 tint;
void main(){tex=uv;frame=propFrame;tint=propTint;vec2 anchor=vec2(.5,propFrame.x<4.?.12:.05);gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(uv-anchor,0.,1.);}`,
    fragmentShader:`uniform sampler2D atlas;uniform vec3 flameTint;uniform float flameWash;uniform float gameTime;varying vec2 tex;varying vec4 frame;varying vec3 tint;
vec4 rawCell(float tile,vec2 uv){return texture2D(atlas,(vec2(mod(tile,4.),3.-floor(tile/4.))+clamp(uv,.003,.997))*.25);}
vec4 cell(float tile){
  vec2 uv=tex;
  if(tile==4.){
    // Keep the arch and its footing fixed; only the inner energy bends.
    vec2 center=vec2(.51,.39),radius=vec2(.23,.29),p=(uv-center)/radius;
    float r=length(p),mask=1.-smoothstep(.65,1.,r);
    float angle=.16*sin(gameTime*1.8-r*7.)*mask;
    uv=center+vec2(p.x*cos(angle)-p.y*sin(angle),p.x*sin(angle)+p.y*cos(angle))*radius;
  }
  return rawCell(tile,uv);
}
void main(){
 vec2 edgeStep=clamp(fwidth(tex)*.9,vec2(.001),vec2(.045));
 vec4 a=cell(frame.x),b=cell(frame.y);a*=smoothstep(.13,.32,a.a)/max(.001,a.a);b*=smoothstep(.13,.32,b.a)/max(.001,b.a);
 vec4 color=mix(a,b,frame.z);
 if(frame.x<4.&&color.a<.13){
   float tile=frame.z<.5?frame.x:frame.y;
   float border=max(max(rawCell(tile,tex+vec2(edgeStep.x,0.)).a,rawCell(tile,tex-vec2(edgeStep.x,0.)).a),max(rawCell(tile,tex+vec2(0.,edgeStep.y)).a,rawCell(tile,tex-vec2(0.,edgeStep.y)).a));
   float coverage=smoothstep(.22,.68,border)*.8;color=vec4(vec3(.10,.055,.045)*coverage,coverage);
 }
 if(color.a*frame.w<.025)discard;
 vec3 pigment=color.rgb/max(.001,color.a);
 if(frame.x<4.)pigment=clamp((pigment-.5)*1.06+.5,0.,1.);
 if(frame.x>=8.&&frame.x<12.){float value=dot(pigment,vec3(.2126,.7152,.0722));pigment=mix(pigment,vec3(value)*flameTint,flameWash);}
 gl_FragColor=vec4(pigment*tint,color.a*frame.w);
#include <colorspace_fragment>
}`});
  const mesh=new THREE.InstancedMesh(geometry,material,capacity);mesh.name='Objetos / ilustrados';mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(mesh);
  const dummy=new THREE.Object3D(),color=new THREE.Color(),memories=new WeakMap();let enabled=false;
  const flames=manifest.colliders.filter(o=>o.name.startsWith('Brasero / base')).map(c=>({x:(c.minX+c.maxX)/2,z:-(c.minY+c.maxY)/2}));
  const put=(tile,next,mix,x,y,z,width,height,alpha=1,tint='#ffffff')=>{
    if(mesh.count>=capacity)return;const i=mesh.count++;dummy.position.set(x,y,z);dummy.quaternion.copy(camera.quaternion);dummy.scale.set(width,height,1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);frames.setXYZW(i,tile,next,mix,alpha);color.set(tint);tints.setXYZ(i,color.r,color.g,color.b);
  };
  return {mesh,get enabled(){return enabled;},update(state,time,overview,painted,palette){
    enabled=painted&&!overview;mesh.count=0;mesh.visible=enabled;if(!enabled)return;gameTime.value=time;
    flameWash.value=palette?.vein&&palette.vein!=='#ff570d'?.92:0;
    flameTint.value.set(palette?.glow||'#ff9b35');const ft=flameTint.value;ft.multiplyScalar(1/Math.max(.05,ft.r*.2126+ft.g*.7152+ft.b*.0722));
    for(const chest of state.chests){
      if(!memories.has(chest))memories.set(chest,{openedAt:null});const memory=memories.get(chest);
      if(chest.opened&&memory.openedAt===null)memory.openedAt=time;
      const progress=chest.opened?Math.min(3,(time-memory.openedAt)/.25*3):0,index=Math.floor(progress);
      put(index,Math.min(3,index+1),progress-index,toX(chest.x),.15,toZ(chest.y),1.12,.98,chest.opened?Math.min(1,chest.life/.3):1);
    }
    if(state.stagePortal){const p=state.stagePortal;put(4,4,0,toX(p.x),.15,toZ(p.y),2.05,2.65,1,p.final?'#e6b6ff':'#ffffff');}
    for(const [i,f] of flames.entries()){
      const q=time*9+i*.73,index=Math.floor(q)%4;
      put(8+index,8+(index+1)%4,q%1,f.x,1.62,f.z,1.05,1.5);
    }
    for(const attribute of [mesh.instanceMatrix,frames,tints]){attribute.clearUpdateRanges();if(mesh.count)attribute.addUpdateRange(0,mesh.count*attribute.itemSize);attribute.needsUpdate=true;}
  }};
}
