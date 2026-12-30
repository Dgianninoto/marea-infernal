export const WEB_LIGHT=document.querySelector('meta[name="marea-visual-profile"]')?.content==='light';

export function createVisualQuality({renderer,scene,sun,onChange}){
  const mobile=matchMedia('(pointer: coarse)').matches;
  // La preferencia movil empieza en equilibrada, tambien tras actualizar desde
  // el perfil web que guardaba Ligera automaticamente. Luego respeta la eleccion.
  const select=document.getElementById('visual-quality');
  const key=mobile?(WEB_LIGHT?'marea-pages-mobile-quality-v2':'marea-mobile-quality-v2'):(WEB_LIGHT?'marea-pages-light-quality-v1':'marea-visual-quality-v1');
  const initial=mobile?'balanced':WEB_LIGHT?'light':'auto';
  let saved=initial;try{saved=localStorage.getItem(key)||initial;}catch{}
  if(!['auto','light','balanced','high'].includes(saved))saved=initial;select.value=saved;
  const state={requested:saved,resolved:null,pixelRatio:1,shadows:true};
  function apply(){
    const requested=select.value,small=(navigator.deviceMemory||8)<=4||(navigator.hardwareConcurrency||8)<=4||matchMedia('(pointer: coarse)').matches;
    const resolved=requested==='auto'?(WEB_LIGHT||small?'light':'balanced'):requested;
    const shadow=resolved!=='light',size=resolved==='high'?1024:512;
    const coarse=matchMedia('(pointer: coarse)').matches;
    const baseRatio=resolved==='light'?(WEB_LIGHT&&coarse?.65:.75):resolved==='high'?1.5:1;
    const pixelBudget=resolved==='light'?(coarse?650000:1100000):Infinity;
    renderer.setPixelRatio(Math.min(devicePixelRatio,baseRatio,Math.sqrt(pixelBudget/Math.max(1,innerWidth*innerHeight))));
    renderer.shadowMap.enabled=shadow;
    if(sun.shadow.mapSize.x!==size){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(size,size);}
    scene.traverse(o=>{if(o.isPointLight){if(o.userData.qualityVisible==null)o.userData.qualityVisible=o.visible;o.visible=shadow&&o.userData.qualityVisible;}});
    Object.assign(state,{requested,resolved,pixelRatio:renderer.getPixelRatio(),shadows:shadow});
    onChange?.(resolved);try{localStorage.setItem(key,requested);}catch{}
  }
  select.addEventListener('change',apply);window.addEventListener('resize',apply);apply();return {state,apply};
}
