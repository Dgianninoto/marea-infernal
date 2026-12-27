import * as THREE from 'three';

// Arte original: llama semejante al indicador de cenizas y orbe pixelado.
function canvas(width,height){const image=document.createElement('canvas');image.width=width;image.height=height;return image;}
function texture(image,pixelated=false){
  const map=new THREE.CanvasTexture(image);map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=map.minFilter=pixelated?THREE.NearestFilter:THREE.LinearFilter;
  map.generateMipmaps=false;return map;
}
export function createPickupArt(){
  const xp=canvas(20,20),p=xp.getContext('2d');
  for(let y=0;y<20;y++)for(let x=0;x<20;x++){
    const dx=(x-9.5)/10,dy=(y-9.5)/10,r=Math.hypot(dx,dy);
    if(r>1)continue;
    let color;
    if(r>.88)color='#174710';
    else if(r>.72)color=dx+dy>.35?'#4c8b13':'#89d72c';
    else if(r<.34)color='#f0ff8b';
    else if(dx+dy<-.2)color='#c9f85a';
    else if(dx+dy>.45)color='#62a91a';
    else color='#a3db2c';
    p.fillStyle=color;p.fillRect(x,y,1,1);
  }
  p.fillStyle='#faffb2';p.fillRect(6,5,3,2);p.fillRect(5,7,2,2);

  const ash=canvas(64,80),f=ash.getContext('2d');
  const outer=f.createLinearGradient(0,4,0,76);
  outer.addColorStop(0,'#ffad35');outer.addColorStop(.48,'#ff7b1d');outer.addColorStop(1,'#ef3b16');
  f.beginPath();f.moveTo(31,76);
  f.bezierCurveTo(12,76,4,63,8,47);
  f.bezierCurveTo(9,38,17,32,20,23);
  f.bezierCurveTo(21,32,27,35,25,43);
  f.bezierCurveTo(34,31,29,17,37,4);
  f.bezierCurveTo(49,15,53,28,47,39);
  f.bezierCurveTo(51,35,55,31,56,27);
  f.bezierCurveTo(64,44,65,57,57,67);
  f.bezierCurveTo(51,74,41,77,31,76);f.closePath();
  f.lineJoin='round';f.lineWidth=3;f.strokeStyle='#7d260d';f.fillStyle=outer;f.fill();f.stroke();
  const inner=f.createLinearGradient(0,31,0,72);inner.addColorStop(0,'#fff7b0');inner.addColorStop(.55,'#ffe060');inner.addColorStop(1,'#ffb629');
  f.beginPath();f.moveTo(33,72);f.bezierCurveTo(19,72,17,61,23,49);
  f.bezierCurveTo(24,54,27,57,28,59);f.bezierCurveTo(34,50,38,42,36,32);
  f.bezierCurveTo(49,43,51,59,44,67);f.bezierCurveTo(41,71,37,72,33,72);
  f.fillStyle=inner;f.fill();
  f.beginPath();f.moveTo(31,70);f.quadraticCurveTo(26,64,34,55);f.quadraticCurveTo(41,65,36,70);f.fillStyle='#fff6c4';f.fill();

  const halo=canvas(32,32),h=halo.getContext('2d');
  const glow=h.createRadialGradient(16,16,2,16,16,16);
  glow.addColorStop(0,'rgba(255,255,255,.65)');glow.addColorStop(.45,'rgba(255,255,255,.24)');glow.addColorStop(1,'rgba(255,255,255,0)');
  h.fillStyle=glow;h.fillRect(0,0,32,32);
  return {xp:texture(xp,true),ash:texture(ash),halo:texture(halo)};
}
