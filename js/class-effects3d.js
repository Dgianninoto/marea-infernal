export function drawPlayerProjectile(b,time,ctx){
  const {effect,sphereGeo,boxGeo,ringGeo,S,toX,toZ}=ctx;
  const x=toX(b.x),z=toZ(b.y),speed=Math.hypot(b.vx,b.vy)||1,dx=b.vx/speed,dz=b.vy/speed;
  if(b.kind==='orb'){
    const r=Math.max(.07,b.r*S),y=.96;
    const core=effect('player-orb-core',sphereGeo,'#f0dfff');core.position.set(x,y,z);core.scale.setScalar(r*.72);
    const glow=effect('player-orb-glow',sphereGeo,b.color||'#b17aff',.42);glow.position.copy(core.position);glow.scale.setScalar(r*(1.25+Math.sin(time*15+b.x)*.12));
    const orbit=effect('player-orb-orbit',ringGeo,'#cba6ff',.9);orbit.position.copy(core.position);orbit.scale.setScalar(r*1.45);orbit.rotation.set(time*6,time*4,0);
    for(let i=1;i<=3;i++){const m=effect('player-orb-trail',sphereGeo,'#8a53e6',.5-i*.10);m.position.set(x-dx*r*i*.8,y+Math.sin(time*12+i)*r*.3,z-dz*r*i*.8);m.scale.setScalar(r*(.7-i*.12));}
    return;
  }

}
export function drawClassEffect(e,time,ctx){
  const {effect,groundMark,ball,sphereGeo,boxGeo,S,toX,toZ}=ctx;
  if(e.kind==='meteor'){
    const falling=e.phase==='falling',q=falling?1-e.life/e.fallDuration:1-e.impactLife/e.impactDuration;
    groundMark(e.x,e.y,e.radius,'#8c48d6',falling?.09:.22*(1-q));
    groundMark(e.x,e.y,e.radius,'#e6bbff',falling?.65:.85*(1-q),true);
    groundMark(e.x,e.y,e.radius/3,'#f4ddff',falling?.4:.7*(1-q),true);
    if(falling){
      const h=.36+(1-q*q)*7,x=toX(e.x)-(1-q)*1.5,z=toZ(e.y)-(1-q)*.7;
      const rock=effect('meteor-rock',sphereGeo,'#41304d',1,true);rock.position.set(x,h,z);rock.scale.setScalar(.28);rock.rotation.set(time*5,time*4,time*3);
      const glow=effect('meteor-flame',sphereGeo,'#bd72ff',.45);glow.position.copy(rock.position);glow.scale.setScalar(.37+.025*Math.sin(time*25));
      for(let i=0;i<7;i++){const tail=effect('meteor-trail',sphereGeo,i<2?'#efe0ff':'#9352e0',.7-i*.08);tail.position.set(x-i*.05,h+i*.20,z-i*.025);tail.scale.setScalar(.24-i*.025);}
    }else{
      const flash=ball(e.x,e.y,35,'#f0d6ff',.28+(1-q)*.7);flash.scale.y*=2*(1-q);flash.material.opacity=Math.max(0,1-q*2);
      groundMark(e.x,e.y,e.radius*(.15+.85*q),'#e3b3ff',(1-q)*.8,true);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6,dist=e.radius*S*q*(.45+(i%3)*.2),debris=effect('meteor-fragment',boxGeo,'#4e3c60',1,true);
        debris.position.set(toX(e.x)+Math.cos(a)*dist,.15+Math.sin(q*Math.PI)*(.25+i%3*.15),toZ(e.y)+Math.sin(a)*dist);
        debris.scale.setScalar((.045+(i%3)*.025)*(1-q));debris.rotation.set(q*9+i,q*7,0);
      }
    }
    return true;
  }
  if(e.kind==='blink-out'||e.kind==='blink-in'){
    const q=1-e.life/e.duration,r=e.radius*(e.kind==='blink-out'?.5+q*1.3:1.8-q*1.3);
    groundMark(e.x,e.y,r,'#d5acff',(1-q)*.8,true);
    for(let i=0;i<7;i++){const a=i*Math.PI*2/7+time*2,m=ball(e.x+Math.cos(a)*r,e.y+Math.sin(a)*r,4,'#ce9fff',.2+q*.9);m.material.opacity=1-q;}
    return true;
  }
  if(e.kind==='necro-summon'){
    const q=1-e.life/e.duration;groundMark(e.x,e.y,e.radius*(.4+q*.6),'#8af6b1',(1-q)*.8,true);
    for(let i=0;i<8;i++){const a=i*Math.PI/4+q*2,m=ball(e.x+Math.cos(a)*e.radius*.65,e.y+Math.sin(a)*e.radius*.65,5,'#a9ffd0',.2+Math.sin(q*Math.PI)*1.1);m.material.opacity=1-q;}
    return true;
  }
  return false;
}
