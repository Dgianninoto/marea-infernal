export function createVisualQuality({renderer,scene,sun,onChange}){
  const select=document.getElementById('visual-quality'),key='marea-visual-quality-v1';
  let saved='auto';try{saved=localStorage.getItem(key)||'auto';}catch{}
  if(!['auto','light','balanced','high'].includes(saved))saved='auto';select.value=saved;
  const state={requested:saved,resolved:null,pixelRatio:1,shadows:true};
  function apply(){
    const requested=select.value,small=(navigator.deviceMemory||8)<=4||(navigator.hardwareConcurrency||8)<=4||matchMedia('(pointer: coarse)').matches;
    const resolved=requested==='auto'?(small?'light':'balanced'):requested;
    const shadow=resolved!=='light',size=resolved==='high'?1024:512;
    renderer.setPixelRatio(Math.min(devicePixelRatio,resolved==='light'?.75:resolved==='high'?1.5:1));
    renderer.shadowMap.enabled=shadow;
    if(sun.shadow.mapSize.x!==size){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(size,size);}
    scene.traverse(o=>{if(o.isPointLight){if(o.userData.qualityVisible==null)o.userData.qualityVisible=o.visible;o.visible=shadow&&o.userData.qualityVisible;}});
    Object.assign(state,{requested,resolved,pixelRatio:renderer.getPixelRatio(),shadows:shadow});
    onChange?.(resolved);try{localStorage.setItem(key,requested);}catch{}
  }
  select.addEventListener('change',apply);apply();return {state,apply};
}
