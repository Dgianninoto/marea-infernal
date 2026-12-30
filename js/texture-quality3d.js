import * as THREE from 'three';

// Reuse Texture objects and their animation transforms while swapping images.
export async function installTextureQuality(){
  const manifest=await (await fetch(new URL('../assets/art/texture-levels.json?v='+new URL(import.meta.url).searchParams.get('v'),import.meta.url))).json();
  const root=new URL('../',import.meta.url),original=THREE.TextureLoader.prototype.load;
  const tracked=new Set(),cache=new Map();let level='balanced',revision=0;
  const keyFor=url=>{const u=new URL(url,location.href);return u.href.startsWith(root.href)?u.pathname.slice(root.pathname.length):null;};
  const resolve=(key,current)=>{const entry=manifest.textures[key];return new URL(entry?.[current]||entry?.base||key,root).href;};
  function image(url){if(!cache.has(url))cache.set(url,new Promise((ok,fail)=>{const loader=new THREE.TextureLoader();original.call(loader,url,t=>{ok(t.image);t.dispose();},undefined,fail);}));return cache.get(url);}
  THREE.TextureLoader.prototype.load=function(url,onLoad,onProgress,onError){
    const key=keyFor(url),entry=manifest.textures[key];
    if(!entry)return original.call(this,url,onLoad,onProgress,onError);
    const requestedLevel=level,resolved=resolve(key,requestedLevel);
    const texture=original.call(this,resolved,async t=>{
      if(requestedLevel!==level){try{const data=await image(resolve(key,level));t.dispose();t.image=data;t.needsUpdate=true;}catch(error){console.warn('Textura anterior conservada:',key,error);}}
      t.userData.textureLevel=level;onLoad?.(t);
    },onProgress,onError);
    tracked.add({texture,key});return texture;
  };
  const status={level,pending:0,errors:[]};
  return {status,async setQuality(next){
    if(next===level)return;level=next;status.level=next;const token=++revision;status.errors=[];
    await Promise.all([...tracked].map(async({texture,key})=>{
      status.pending++;
      try{const data=await image(resolve(key,next));if(token===revision){texture.dispose();texture.image=data;texture.needsUpdate=true;texture.userData.textureLevel=next;}}
      catch(error){status.errors.push(key);console.warn('Se conserva la textura disponible:',key,error);}
      finally{status.pending--;}
    }));
    // Retain image data only for the selected tier; active textures keep their images.
    if(token===revision)cache.clear();
  }};
}
