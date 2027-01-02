import * as THREE from 'three';

const TAU=Math.PI*2;
export function createMotion(x,y,time){return {x,y,time,phase:0,blend:0,dx:0,dy:1};}
// Los pasos dependen del desplazamiento real. Volver a dibujar una pausa no
// cambia la pose; un teletransporte no produce una carrera en el sitio.
export function updateMotion(m,x,y,time,stride,speed,scale){
  const dt=time-m.time;
  if(dt<=0)return m;
  const dx=x-m.x,dy=y-m.y,distance=Math.hypot(dx,dy);
  m.x=x;m.y=y;m.time=time;
  if(distance>180){m.blend=0;return m;}
  const moving=THREE.MathUtils.clamp(distance/(dt*Math.max(20,speed)*.7),0,1);
  m.blend+=(moving-m.blend)*(1-Math.exp(-12*dt));
  if(distance>.01){m.phase=(m.phase+distance*scale/stride*TAU)%TAU;m.dx=dx/distance;m.dy=dy/distance;}
  return m;
}
