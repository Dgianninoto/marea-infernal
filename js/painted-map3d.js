import * as THREE from 'three';

// Material-only pass: keep the original mesh footprints, navigation and limits.
// Three shared textures, one projected sample per fragment, no screen pass.
export async function createPaintedMap(arena,{loader=new THREE.TextureLoader()}={}){
  const [floor,stone,lava]=await Promise.all(['piso-pintado-v01.webp','basalto-pintado-v01.webp','lava-pintada-v01.webp'].map(file=>loader.loadAsync('assets/art/map/'+file)));
  for(const texture of [floor,stone,lava]){
    texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.anisotropy=2;
  }
  const enabled={value:0},clock={value:0},pigmentTint={value:new THREE.Color(1,1,1)},lavaTint={value:new THREE.Color(1,1,1)},wash={value:0},materials=new Map(),accents=new Map();
  function decorate(material){
      if(/Obsidiana|Bronce/.test(material.name)&&!accents.has(material))accents.set(material,{color:material.color.clone(),roughness:material.roughness,metalness:material.metalness});
      if(!/Basalto|Magma/.test(material.name)||materials.has(material))return;
      const originalCompile=material.onBeforeCompile,originalKey=material.customProgramCacheKey.bind(material);
      const key=originalKey();
      materials.set(material,{roughness:material.roughness,metalness:material.metalness,emissiveIntensity:material.emissiveIntensity});
      material.onBeforeCompile=function(shader,renderer){
        originalCompile.call(this,shader,renderer);
        Object.assign(shader.uniforms,{paintedMapEnabled:enabled,paintedMapTime:clock,paintedPigmentTint:pigmentTint,paintedLavaTint:lavaTint,paintedWash:wash,paintedIsLava:{value:/Magma/.test(material.name)?1:0},paintedFloor:{value:floor},paintedStone:{value:stone},paintedLava:{value:lava}});
        shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
varying vec3 paintedWorldPosition,paintedWorldNormal;`).replace('#include <begin_vertex>',`#include <begin_vertex>
vec4 paintedLocalPosition=vec4(transformed,1.);vec3 paintedLocalNormal=objectNormal;
#ifdef USE_INSTANCING
paintedLocalPosition=instanceMatrix*paintedLocalPosition;paintedLocalNormal=mat3(instanceMatrix)*paintedLocalNormal;
#endif
paintedWorldPosition=(modelMatrix*paintedLocalPosition).xyz;
paintedWorldNormal=normalize(mat3(modelMatrix)*paintedLocalNormal);`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
uniform float paintedMapEnabled,paintedMapTime,paintedIsLava;
uniform float paintedWash;uniform vec3 paintedPigmentTint,paintedLavaTint;
uniform sampler2D paintedFloor,paintedStone,paintedLava;
varying vec3 paintedWorldPosition,paintedWorldNormal;`).replace('#include <map_fragment>',`#include <map_fragment>
if(paintedMapEnabled>.5){
  vec3 axis=abs(normalize(paintedWorldNormal));
  bool paving=axis.y>.8&&paintedWorldPosition.y<.23&&paintedWorldPosition.y>0.;
  vec2 stoneUv=axis.y>axis.x&&axis.y>axis.z?paintedWorldPosition.xz:axis.x>axis.z?paintedWorldPosition.zy:paintedWorldPosition.xy;
  vec3 pigment=paving?texture2D(paintedFloor,(paintedWorldPosition.xz+.5)*.25).rgb:texture2D(paintedStone,stoneUv*.55).rgb;
  if(paintedIsLava>.5)pigment=texture2D(paintedLava,paintedWorldPosition.xz*.32+vec2(paintedMapTime*.012,-paintedMapTime*.009)).rgb;
  float value=dot(pigment,vec3(.2126,.7152,.0722));
  pigment=mix(pigment,vec3(value)*(paintedIsLava>.5?paintedLavaTint:paintedPigmentTint),paintedWash);
  float soot=mix(.78,1.,smoothstep(.15,.75,paintedWorldPosition.y));
  diffuseColor.rgb=pigment*(paving?1.:soot);
}`).replace('#include <opaque_fragment>',`
if(paintedMapEnabled>.5){
  // Preserve the real shadows and fire while keeping broad painted values.
  float form=.78+.22*max(0.,dot(normalize(paintedWorldNormal),normalize(vec3(-.4,.9,.3))));
  outgoingLight=mix(outgoingLight*.78,diffuseColor.rgb*form,.38);
}
#include <opaque_fragment>`);
      };
      material.customProgramCacheKey=()=>key+'/painted-map-v03';material.needsUpdate=true;
  }
  arena.traverse(object=>{if(object.isMesh)for(const material of Array.isArray(object.material)?object.material:[object.material])decorate(material);});
  let previous=null;
  const state={enabled:false,materials:materials.size,textures:3};
  const normalizeTint=(uniform,hex)=>{uniform.value.set(hex);const c=uniform.value;uniform.value.multiplyScalar(1/Math.max(.05,c.r*.2126+c.g*.7152+c.b*.0722));};
  return {state,decorate,lavaTexture:lava,sync(scenario,painted=true,time=0,palette=null){
    clock.value=time;
    const active=painted,key=scenario+':'+active;
    if(previous===key)return;
    previous=key;enabled.value=active?1:0;state.enabled=active;state.scenario=scenario;state.materials=materials.size;
    wash.value=scenario==='tiles'?0:.88;
    normalizeTint(pigmentTint,palette?.stone||'#759fb3');normalizeTint(lavaTint,palette?.glow||'#81f2ff');
    for(const [material,rest] of materials){
      material.roughness=active?.91:scenario==='frost'?Math.min(rest.roughness,.38):rest.roughness;material.metalness=active?.02:rest.metalness;
      material.emissiveIntensity=active&&/Magma/.test(material.name)?.4:rest.emissiveIntensity;
    }
    for(const [material,rest] of accents){
      if(active){material.color.set(/Bronce/.test(material.name)?(palette?.metal||'#805435'):(palette?.dark||'#292331'));material.metalness=.12;material.roughness=.88;}
      else if(scenario==='tiles'){material.color.copy(rest.color);material.metalness=rest.metalness;material.roughness=rest.roughness;}
      else{material.color.set(/Bronce/.test(material.name)?palette?.metal||'#805435':palette?.dark||'#292331');material.metalness=rest.metalness;material.roughness=scenario==='frost'?Math.min(rest.roughness,.38):rest.roughness;}
    }
  }};
}
