"use strict";

// Shared flow fields: a crowd following the same target reuses one route map.
// Physics uses the actual radius; the coarse grid only chooses a safe detour.
var hostileNavigation = { obstacles: null, grids: new Map() };
function hostilePathClear(x, y, tx, ty, r) {
  const dx = tx - x, dy = ty - y,length2=dx*dx+dy*dy,limit=r*r-.001;
  for (const o of state.obstacles) {
    if(Math.max(x,tx)<o.x-r||Math.min(x,tx)>o.x+o.w+r||Math.max(y,ty)<o.y-r||Math.min(y,ty)>o.y+o.h+r)continue;
    let lo = 0, hi = 1;
    let hit = true;
    for (let axis=0;axis<2;axis++) {
      const p=axis?y:x,d=axis?dy:dx,min=axis?o.y:o.x,max=axis?o.y+o.h:o.x+o.w;
      if (Math.abs(d) < 1e-9) { if (p < min || p > max) { hit = false; break; } }
      else {
        let a = (min-p)/d, b = (max-p)/d;
        if (a > b) [a,b] = [b,a];
        lo = Math.max(lo,a); hi = Math.min(hi,b);
        if (lo > hi) { hit = false; break; }
      }
    }
    if (hit) return false;
    // Exact capsule clearance, rather than an expanded square: a body touching
    // a wall or a rounded corner must still be able to leave along a tangent.
    const ax=x-clamp(x,o.x,o.x+o.w),ay=y-clamp(y,o.y,o.y+o.h);
    const bx=tx-clamp(tx,o.x,o.x+o.w),by=ty-clamp(ty,o.y,o.y+o.h);
    if(Math.min(ax*ax+ay*ay,bx*bx+by*by)<limit)return false;
    for(let corner=0;corner<4;corner++){
      const cx=(corner&1)?o.x+o.w:o.x,cy=(corner&2)?o.y+o.h:o.y;
      const t=length2?clamp(((cx-x)*dx+(cy-y)*dy)/length2,0,1):0;
      const ex=cx-x-t*dx,ey=cy-y-t*dy;if(ex*ex+ey*ey<limit)return false;
    }
  }
  return true;
}
function hostilePositionClear(x,y,r) {
  if(x<WALL+r-.001||y<WALL+r-.001||x>WORLD.w-WALL-r+.001||y>WORLD.h-WALL-r+.001)return false;
  for(const o of state.obstacles){const dx=x-clamp(x,o.x,o.x+o.w),dy=y-clamp(y,o.y,o.y+o.h);if(dx*dx+dy*dy<r*r-.001)return false;}
  return true;
}
function placeHostile(e) {
  if(hostilePositionClear(e.x,e.y,e.r))return;
  const requestedX=e.x,requestedY=e.y;
  for (let i=0;i<6;i++) {
    const pos=resolveObstacles(e.x,e.y,e.r);
    const x=clamp(pos.x,WALL+e.r,WORLD.w-WALL-e.r),y=clamp(pos.y,WALL+e.r,WORLD.h-WALL-e.r);
    if (Math.abs(e.x-x)+Math.abs(e.y-y)<1e-6) break;
    e.x=x;e.y=y;
  }
  if(hostilePositionClear(e.x,e.y,e.r))return;
  // Overlapping scenery or a gap narrower than the actor can make projections
  // alternate between two walls. Find a genuinely free destination instead.
  let best=Infinity,bx=e.x,by=e.y;
  const consider=(x,y)=>{
    x=clamp(x,WALL+e.r,WORLD.w-WALL-e.r);y=clamp(y,WALL+e.r,WORLD.h-WALL-e.r);
    const d=(x-requestedX)**2+(y-requestedY)**2;
    if(d<best&&hostilePositionClear(x,y,e.r)){best=d;bx=x;by=y;}
  };
  for(const o of state.obstacles){
    const left=o.x-e.r-.01,right=o.x+o.w+e.r+.01,top=o.y-e.r-.01,bottom=o.y+o.h+e.r+.01;
    for(const x of [left,right])for(const y of [top,clamp(requestedY,top,bottom),bottom])consider(x,y);
    for(const y of [top,bottom])consider(clamp(requestedX,left,right),y);
  }
  if(!Number.isFinite(best)){
    const g=hostileGrid(e.r);
    for(let i=0;i<g.blocked.length;i++)if(!g.blocked[i])consider((i%g.cols+.5)*g.cell,(Math.floor(i/g.cols)+.5)*g.cell);
  }
  e.x=bx;e.y=by;
}
function moveHostile(e, dx, dy) {
  if(Math.abs(dx)+Math.abs(dy)<1e-9)return;
  // Small steps stop fast catch-up, lunges and crowd pushes crossing thin walls.
  const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/Math.max(4,e.r*.45)));
  dx/=steps;dy/=steps;
  for(let i=0;i<steps;i++) {
    let x=e.x,y=e.y;e.x+=dx;placeHostile(e);
    if(Math.hypot(e.x-x,e.y-y)>Math.abs(dx)+.02){e.x=x;e.y=y;}
    x=e.x;y=e.y;e.y+=dy;placeHostile(e);
    if(Math.hypot(e.x-x,e.y-y)>Math.abs(dy)+.02){e.x=x;e.y=y;}
  }
}
function hostileGrid(radius) {
  if(hostileNavigation.obstacles!==state.obstacles) {
    hostileNavigation.obstacles=state.obstacles;hostileNavigation.grids.clear();
  }
  const r=Math.ceil(radius/8)*8;
  if(hostileNavigation.grids.has(r))return hostileNavigation.grids.get(r);
  const cell=40,cols=Math.ceil(WORLD.w/cell),rows=Math.ceil(WORLD.h/cell),blocked=new Uint8Array(cols*rows);
  // A complete cell has clearance, including its corners.
  const pad=r+cell*Math.SQRT1_2;
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++) {
    const px=(x+.5)*cell,py=(y+.5)*cell;
    if(px<WALL+pad||py<WALL+pad||px>WORLD.w-WALL-pad||py>WORLD.h-WALL-pad){blocked[y*cols+x]=1;continue;}
    for(const o of state.obstacles) {
      const dx=px-clamp(px,o.x,o.x+o.w),dy=py-clamp(py,o.y,o.y+o.h);
      if(dx*dx+dy*dy<pad*pad){blocked[y*cols+x]=1;break;}
    }
  }
  const g={r,cell,cols,rows,blocked,fields:new Map()};hostileNavigation.grids.set(r,g);return g;
}
function hostileField(g, tx, ty) {
  let gx=clamp(Math.floor(tx/g.cell),0,g.cols-1),gy=clamp(Math.floor(ty/g.cell),0,g.rows-1),goal=gy*g.cols+gx;
  const key=goal;if(g.fields.has(key))return g.fields.get(key);
  if(g.blocked[goal]) {
    let best=Infinity;
    for(let i=0;i<g.blocked.length;i++)if(!g.blocked[i]) {
      const dx=(i%g.cols+.5)*g.cell-tx,dy=(Math.floor(i/g.cols)+.5)*g.cell-ty,d=dx*dx+dy*dy;
      if(d<best){best=d;goal=i;}
    }
  }
  const distance=new Int32Array(g.blocked.length);distance.fill(-1);
  const queue=new Int32Array(distance.length);let head=0,tail=1;queue[0]=goal;distance[goal]=0;
  while(head<tail) {
    const i=queue[head++],x=i%g.cols,y=Math.floor(i/g.cols);
    for(const next of [x>0?i-1:-1,x<g.cols-1?i+1:-1,y>0?i-g.cols:-1,y<g.rows-1?i+g.cols:-1]) {
      if(next<0||g.blocked[next]||distance[next]>=0)continue;
      distance[next]=distance[i]+1;queue[tail++]=next;
    }
  }
  // Bound memory when the player or many minions change target cells.
  if(g.fields.size>=12)g.fields.delete(g.fields.keys().next().value);
  g.fields.set(key,distance);return distance;
}
function navigateHostile(e, tx, ty, speed, dt) {
  let wx=tx,wy=ty;
  if(!hostilePathClear(e.x,e.y,tx,ty,e.r+2)) {
    const g=hostileGrid(e.r),field=hostileField(g,tx,ty),cx=Math.floor(e.x/g.cell),cy=Math.floor(e.y/g.cell);
    let best=Infinity;
    // Looking several cells ahead smooths stair steps and escapes blocked start cells.
    for(let y=Math.max(0,cy-3);y<=Math.min(g.rows-1,cy+3);y++)for(let x=Math.max(0,cx-3);x<=Math.min(g.cols-1,cx+3);x++) {
      const i=y*g.cols+x;if(field[i]<0)continue;
      const px=(x+.5)*g.cell,py=(y+.5)*g.cell,d=Math.hypot(px-e.x,py-e.y);
      const score=field[i]*g.cell+d*.7;
      if(score<best&&hostilePathClear(e.x,e.y,px,py,e.r)){best=score;wx=px;wy=py;}
    }
  }
  const dx=wx-e.x,dy=wy-e.y,d=Math.hypot(dx,dy),step=Math.min(d,speed*dt);
  if(d>1e-6)moveHostile(e,dx/d*step,dy/d*step);
}
