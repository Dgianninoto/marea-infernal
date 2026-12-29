import * as THREE from 'three';
import {smoothHeroNormals,roundHeroSurface} from './hero-surfaces3d.js?v=8217e0a98454';
import {createIllustratedFace} from './hero-faces3d.js?v=8217e0a98454';

// Painted character study based on the user's latest illustrated reference.
// No hatching, wireframe, full-screen pass or additional draw calls.
const pigments={axe:'#9b302c',bow:'#305a3c',staff:'#63379c',necro:'#294e46'};
function palette(source,kind){
  const name=source.name.toLowerCase(),base=source.color.clone();
  if(source.userData.keepIllustratedColor)return base;
  if(/ojo|iris|cristal|alma|espectral|amatista/.test(name))return base;
  if(/cuenca|^sombra|cabello del nigromante/.test(name))return base;
  if(/rasgos/.test(name))return base.lerp(new THREE.Color(kind==='necro'?'#626958':'#855839'),.35);
  if(/piel|rostro/.test(name)&&!/manto/.test(name))return base.lerp(new THREE.Color(kind==='necro'?'#b7bba1':kind==='staff'?'#bd9670':'#c99565'),.55);
  if(/hueso|calavera|cabello de ceniza|blanco|lino|marfil/.test(name))return base.lerp(new THREE.Color('#ddd0af'),.50);
  if(/bronce|oro|hebilla/.test(name))return base.lerp(new THREE.Color('#b5853c'),.50);
  if(/filo de plata|plata grabada/.test(name))return base.lerp(new THREE.Color('#a6a1a0'),.60);
  if(/acero|metal|hierro|armadura/.test(name))return base.lerp(new THREE.Color('#414354'),.82);
  if(/capa|tela|tunica|túnica|manto|pliegue|verde|indigo|índigo|rojo|carmesi|carmesí/.test(name))return base.lerp(new THREE.Color(pigments[kind]),.55);
  if(/cuero|madera/.test(name))return base.lerp(new THREE.Color('#85532e'),.30);
  return base;
}

function paintedMaterial(source,kind,atlas=null){
  const material=source.clone();material.name=source.name+' / ilustrado';
  material.color.copy(palette(source,kind));material.flatShading=false;
  if(atlas){material.map=atlas;material.color.set('#e6e1d5');}
  material.roughness=.85;material.metalness=Math.min(source.metalness||0,.18);
  material.emissiveIntensity=Math.min(source.emissiveIntensity||0,1.1);
  material.userData.heroIllustration=true;
  const magic=/ojo|iris|cristal|alma|amatista|espectral/i.test(source.name)?1:0;
  material.onBeforeCompile=shader=>{
    shader.uniforms.illustrationMagic={value:magic};
    shader.uniforms.illustrationPigment={value:palette(source,kind)};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
varying vec3 vIllustrationPosition;`).replace('#include <begin_vertex>',`#include <begin_vertex>
vIllustrationPosition = position;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vIllustrationPosition;
uniform float illustrationMagic;
uniform vec3 illustrationPigment;`).replace('#include <map_fragment>',`#include <map_fragment>
#ifdef USE_MAP
  diffuseColor.rgb = mix(illustrationPigment, diffuseColor.rgb, 0.44);
#endif
`).replace('#include <opaque_fragment>',`
// Broad painted light and soft dark contour, over smoothly shaded volumes.
// Preserve a portion of scene illumination so fire and shadows still matter.
float illustrationForm = dot(normalize(normal), normalize(vec3(-0.45, 0.75, 0.80))) * 0.5 + 0.5;
float illustrationValue = mix(0.18, 1.85, smoothstep(0.20, 0.98, illustrationForm));
float illustrationWash = 0.96 + 0.04 * sin(vIllustrationPosition.y * 12.0 + sin(vIllustrationPosition.x * 8.0) * 1.8);
vec3 illustrationPaint = diffuseColor.rgb * illustrationValue * illustrationWash;
vec3 illustrationLit = mix(outgoingLight * 0.70, illustrationPaint, 0.66);
float illustrationFacing = abs(dot(normalize(normal), normalize(vViewPosition)));
float illustrationEdge = 1.0 - smoothstep(0.02, 0.12 + min(fwidth(illustrationFacing), 0.08), illustrationFacing);
illustrationLit *= 1.0 - illustrationEdge * 0.52;
outgoingLight = mix(illustrationLit, outgoingLight, illustrationMagic);
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'hero-painted-v2';return material;
}

function textureSlot(mesh,material,kind){
  if(!/Capa|Faldon|Torso|Abdomen|Coraza|Sombrero|Manga|Hombrera|Greba|Brazal/i.test(mesh.name))return null;
  const name=material.name.toLowerCase();
  if(/Hombrera/i.test(mesh.name)&&/acero|plata/.test(name))return [.5,0];
  if(/acero/.test(name))return [.5,0];
  if(/cuero/.test(name))return [0,.5];
  if(/indigo|índigo|tunica|túnica/.test(name)&&kind==='staff')return [.5,.5];
  if(/bosque|funerario|verde/.test(name)&&kind!=='axe')return [0,0];
  return null;
}
function paintUV(geometry,slot){
  geometry.computeBoundingBox();const box=geometry.boundingBox,p=geometry.attributes.position,uv=[];
  for(let i=0;i<p.count;i++){
    const u=THREE.MathUtils.clamp((p.getX(i)-box.min.x)/Math.max(.001,box.max.x-box.min.x),.015,.985);
    const v=THREE.MathUtils.clamp((p.getY(i)-box.min.y)/Math.max(.001,box.max.y-box.min.y),.015,.985);
    uv.push(slot[0]+u*.5,slot[1]+v*.5);
  }
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));return geometry;
}

export async function createHeroIllustration(assets){
  const atlas=await new THREE.TextureLoader().loadAsync('assets/art/heroes/materiales-pintados-v01.webp');
  atlas.colorSpace=THREE.SRGBColorSpace;atlas.anisotropy=2;
  const entries=[],materials=new Map(),geometries=new Map(),faces=[];
  for(const [asset,kind] of [['hero','axe'],['bow','bow'],['staff','staff'],['necro','necro']])faces.push(createIllustratedFace(assets[asset],kind));
  for(const [asset,kind] of [['hero','axe'],['bow','bow'],['staff','staff'],['necro','necro']])assets[asset].traverse(mesh=>{
    if(!mesh.isMesh)return;
    const original=mesh.material;
    const slot=Array.isArray(original)?null:textureSlot(mesh,original,kind);
    const convert=source=>{
      const key=kind+':'+source.uuid+':'+(slot?slot.join(','):'solid');
      if(!materials.has(key))materials.set(key,paintedMaterial(source,kind,slot?atlas:null));return materials.get(key);
    };
    const rounded=/^(Hombrera|Rodillera|Brazo|Muslo|Manga con volumen|Barbaro \/ torso|Capucha del|Capucha de sombras)/i.test(mesh.name);
    const geometryKey=mesh.geometry.uuid+':'+rounded+':'+(slot?slot.join(','):'solid');
    if(!geometries.has(geometryKey)){
      const geometry=rounded?roundHeroSurface(mesh.geometry):smoothHeroNormals(mesh.geometry);
      geometries.set(geometryKey,slot?paintUV(geometry,slot):geometry);
    }
    entries.push({mesh,original,originalGeometry:mesh.geometry,illustratedGeometry:geometries.get(geometryKey),painted:Array.isArray(original)?original.map(convert):convert(original)});
  });
  return {enabled:false,materials:materials.size,meshes:entries.length,setEnabled(enabled){
    this.enabled=!!enabled;
    for(const face of faces)face.setEnabled(this.enabled);
    for(const entry of entries){entry.mesh.material=this.enabled?entry.painted:entry.original;entry.mesh.geometry=this.enabled?entry.illustratedGeometry:entry.originalGeometry;}
  }};
}
