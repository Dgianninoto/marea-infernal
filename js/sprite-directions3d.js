// Atlas rows: four existing diagonals, then front, left, back and right.
const rows=[7,0,4,1,5,3,6,2],step=Math.PI/4;
export function spriteDirection(x,y,previous=null){
  if(Math.hypot(x,y)<.001)return previous??0;
  const angle=Math.atan2(y,x),index=(Math.round(angle/step)+8)%8;
  if(previous!=null){const old=rows.indexOf(previous);if(old>=0){let difference=angle-old*step;difference=Math.atan2(Math.sin(difference),Math.cos(difference));if(Math.abs(difference)<step*.62)return previous;}}
  return rows[index];
}
