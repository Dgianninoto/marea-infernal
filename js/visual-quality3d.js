export const WEB_LIGHT=document.querySelector('meta[name="marea-visual-profile"]')?.content==='light';

export function createVisualQuality({renderer,scene,sun,onChange}){
  const mobile=matchMedia('(pointer: coarse)').matches;
  // La preferencia movil empieza en equilibrada, tambien tras actualizar desde
  // el perfil web que guardaba Ligera automaticamente. Luego respeta la eleccion.
  const select=document.getElementById('visual-quality');
  const menuSelect=document.getElementById('menu-visual-quality'),menuLabel=document.getElementById('menu-quality-label'),menuDescription=document.getElementById('menu-quality-description');
  const labels={auto:'Automática',light:'Ligera',balanced:'Equilibrada',high:'Alta',ultra:'Ultra'};
  const descriptions={auto:'El juego adapta la calidad a este dispositivo.',light:'Escenario, objetos y sprites reducidos; menos efectos decorativos y sin sombras.',balanced:'Escenario y sprites equilibrados: detalle moderado y buena fluidez.',high:'Escenario y sprites con texturas de alta calidad y más efectos decorativos.',ultra:'Escenario y sprites con texturas originales completas, sin compresión con pérdida. Mayor uso de memoria y descarga.'};
  const key=mobile?(WEB_LIGHT?'marea-pages-mobile-quality-v2':'marea-mobile-quality-v2'):(WEB_LIGHT?'marea-pages-desktop-quality-v2':'marea-desktop-quality-v2');
  const initial='balanced';
  let saved=initial;try{saved=localStorage.getItem(key)||initial;}catch{}
  if(!['auto','light','balanced','high','ultra'].includes(saved))saved=initial;select.value=saved;
  const state={requested:saved,resolved:null,pixelRatio:1,shadows:true};
  function apply(){
    const requested=select.value,small=(navigator.deviceMemory||8)<=4||(navigator.hardwareConcurrency||8)<=4||matchMedia('(pointer: coarse)').matches;
    const resolved=requested==='auto'?(WEB_LIGHT||small?'light':'balanced'):requested;
    const shadow=resolved!=='light',size=resolved==='ultra'?2048:resolved==='high'?1024:512;
    const coarse=matchMedia('(pointer: coarse)').matches;
    const baseRatio=resolved==='light'?(WEB_LIGHT&&coarse?.65:.75):resolved==='ultra'?2:resolved==='high'?1.5:1;
    const pixelBudget=resolved==='light'?(coarse?650000:1100000):Infinity;
    const sourceRatio=resolved==='ultra'?Math.max(1.5,devicePixelRatio):resolved==='high'?Math.max(1.25,devicePixelRatio):devicePixelRatio;
    renderer.setPixelRatio(Math.min(sourceRatio,baseRatio,Math.sqrt(pixelBudget/Math.max(1,innerWidth*innerHeight))));
    renderer.shadowMap.enabled=shadow;
    if(sun.shadow.mapSize.x!==size){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(size,size);}
    scene.traverse(o=>{if(o.isPointLight){if(o.userData.qualityVisible==null)o.userData.qualityVisible=o.visible;o.visible=shadow&&o.userData.qualityVisible;}});
    Object.assign(state,{requested,resolved,pixelRatio:renderer.getPixelRatio(),shadows:shadow});
    document.body.dataset.visualQuality=resolved;
    if(menuSelect)menuSelect.value=requested;
    if(menuLabel)menuLabel.textContent=labels[requested];
    if(menuDescription)menuDescription.textContent=descriptions[requested];
    onChange?.(resolved);try{localStorage.setItem(key,requested);}catch{}
  }
  select.addEventListener('change',apply);
  if(menuSelect)menuSelect.addEventListener('change',()=>{select.value=menuSelect.value;apply();});
  window.addEventListener('resize',apply);apply();return {state,apply};
}
