import * as THREE from 'three';

export function walkCadence(speed){return Math.min(2.4,1.1+.85*Math.sqrt(Math.max(0,speed)/150));}

export function paperWalkUniforms(){
  return {
    paperPhase:{value:0},paperBlend:{value:0},paperReach:{value:0},paperContact:{value:.50},paperWidth:{value:.10},
    paperLegs:{value:new THREE.Vector4(.36,.62,.08,.40)},
    paperGround:{value:new THREE.Vector3(1,0,0)},paperUp:{value:new THREE.Vector3(0,1,0)},
    paperAnchor:{value:new THREE.Vector2(.5,.05)},paperPreviousAnchor:{value:new THREE.Vector2(.5,.05)},
    paperPreviousOffset:{value:new THREE.Vector2(0,.875)},paperMix:{value:1},
    paperPreviousMap:{value:null},paperPreviousScale:{value:1},paperFootLift:{value:.035},paperDash:{value:new THREE.Vector4()},paperRecoil:{value:0},paperStrike:{value:new THREE.Vector2()}
  };
}

export function attachPaperWalk(material,uniforms){
  material.userData.paperWalk=uniforms;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
varying vec2 vPaperUv;
uniform float paperPhase, paperBlend, paperReach, paperContact, paperWidth;
uniform float paperFootLift,paperRecoil;uniform vec4 paperDash;uniform vec2 paperStrike;
uniform vec4 paperLegs;
uniform vec3 paperGround, paperUp;
vec3 paperFoot(float footX, float cycle, vec2 point, vec2 surfaceScale) {
  float ankleY = paperLegs.z + 0.08;
  float amount = clamp((paperLegs.w - point.y) / max(0.02, paperLegs.w - ankleY), 0.0, 1.0);
  float hipX = (paperLegs.x + paperLegs.y) * 0.5;
  float centerX = mix(footX, hipX, (1.0 - amount) * 0.40);
  // Keep the boot rigid; blend mainly through calf and knee, not its toe.
  float mask = (1.0 - smoothstep(paperWidth * 0.96, paperWidth * 1.15, abs(point.x - centerX))) * amount * amount;
  float q = fract(cycle);
  float swing = clamp((q - paperContact) / (1.0 - paperContact), 0.0, 1.0);
  // Match stance velocity at both swing joins, localizing the tangents to
  // prevent long overshoots when sprinting with a short ground-contact time.
  float tangent = -2.0 * (1.0 - paperContact) / paperContact;
  float join = swing * (1.0 - swing);
  float airborneTravel = -1.0 + 2.0 * smoothstep(0.0, 1.0, swing)
    + tangent * join * (1.0 - 2.0 * swing) * exp(-12.0 * join);
  float travel = q < paperContact ? 1.0 - 2.0 * q / paperContact : airborneTravel;
  float lift = sin(swing * 3.14159265);
  lift = lift * lift * paperFootLift;
  float boot = 1.0 - smoothstep(ankleY - 0.01, ankleY + 0.02, point.y);
  float toeAngle = -paperGround.x * sin(swing * 6.2831853) * sin(swing * 3.14159265) * sin(swing * 3.14159265) * 0.12;
  vec2 toe = (point - vec2(footX, ankleY)) * surfaceScale;
  vec2 turnedToe = mat2(cos(toeAngle),sin(toeAngle),-sin(toeAngle),cos(toeAngle)) * toe;
  float relaxedStance = (hipX - footX) * surfaceScale.x * 0.12;
  return (paperGround * travel * paperReach + paperUp * lift + vec3((turnedToe - toe) * boot + vec2(relaxedStance,0.0),0.0)) * mask * paperBlend;
}`).replace('#include <uv_vertex>',`#include <uv_vertex>
vPaperUv = uv;`).replace('mvPosition.xy += rotatedPosition;',`mvPosition.xy += rotatedPosition;
mvPosition.xyz += paperFoot(paperLegs.x, paperPhase, uv, scale) + paperFoot(paperLegs.y, paperPhase + 0.5, uv, scale);
float upper=smoothstep(paperLegs.w,paperLegs.w+.35,uv.y);
mvPosition.xy+=vec2(paperDash.x*.075,-.065)*paperDash.z*paperDash.w*upper;
mvPosition.x-=paperGround.x*paperRecoil*upper;
vec2 torso=(uv-vec2(.5,paperLegs.w))*scale;
float twist=-paperStrike.x*paperStrike.y*.07;
mvPosition.xy+=(mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*torso-torso)*upper;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
varying vec2 vPaperUv;
uniform vec2 paperAnchor, paperPreviousAnchor, paperPreviousOffset;
uniform float paperMix, paperPreviousScale;
uniform sampler2D paperPreviousMap;
float paperEdgeAlpha(sampler2D source,vec2 point,vec2 origin){
 float inside=step(0.,point.x)*step(point.x,1.)*step(0.,point.y)*step(point.y,1.);
 float alpha=texture2D(source,origin+clamp(point,vec2(.001),vec2(.999))*vec2(.25,.125)).a;
 return smoothstep(.18,.4,alpha)*inside;
}
float paperEdgeNeighbors(sampler2D source,vec2 point,vec2 origin,vec2 d){
 float axial=max(max(paperEdgeAlpha(source,point+vec2(d.x,0.),origin),paperEdgeAlpha(source,point-vec2(d.x,0.),origin)),max(paperEdgeAlpha(source,point+vec2(0.,d.y),origin),paperEdgeAlpha(source,point-vec2(0.,d.y),origin)));
 vec2 diagonal=d*.707;
 return max(axial,max(max(paperEdgeAlpha(source,point+diagonal,origin),paperEdgeAlpha(source,point-diagonal,origin)),max(paperEdgeAlpha(source,point+vec2(diagonal.x,-diagonal.y),origin),paperEdgeAlpha(source,point+vec2(-diagonal.x,diagonal.y),origin))));
}`).replace('#include <map_fragment>',`
vec2 previousPoint = (vPaperUv - paperAnchor) * paperPreviousScale + paperPreviousAnchor;
float previousInside = step(0.0, previousPoint.x) * step(previousPoint.x, 1.0) * step(0.0, previousPoint.y) * step(previousPoint.y, 1.0);
vec4 previousPaint = texture2D(paperPreviousMap, previousPoint * vec2(.25,.125) + paperPreviousOffset) * previousInside;
vec4 currentPaint = texture2D(map, vMapUv);
vec4 mixedPaint = mix(previousPaint, currentPaint, paperMix);
vec2 outlineStep=clamp(fwidth(vMapUv)*1.25,vec2(.0003),vec2(.025))/vec2(.25,.125);
if(mixedPaint.a<.18){
 vec2 origin=floor(vMapUv/vec2(.25,.125))*vec2(.25,.125),d=outlineStep;
 float border=paperEdgeNeighbors(map,(vMapUv-origin)/vec2(.25,.125),origin,d);
 if(paperMix<.999)border=mix(paperEdgeNeighbors(paperPreviousMap,previousPoint,paperPreviousOffset,d),border,paperMix);
 float coverage=smoothstep(.22,.68,border);
 mixedPaint=vec4(vec3(.07,.035,.085)*coverage,coverage);
}
diffuseColor *= mixedPaint;
diffuseColor.rgb /= max(diffuseColor.a, 0.001);
`);
  };
  material.customProgramCacheKey=()=> 'painted-walk-dash-v7';
}
