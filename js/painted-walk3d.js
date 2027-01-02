import * as THREE from 'three';

export function walkCadence(speed){return Math.min(2.4,1.1+.85*Math.sqrt(Math.max(0,speed)/150));}

export function paperWalkUniforms(){
  return {
    paperNecroPalette:{value:0},paperLife:{value:new THREE.Vector4()},paperPhase:{value:0},paperBlend:{value:0},paperReach:{value:0},paperContact:{value:.50},paperWidth:{value:.10},
    paperLegs:{value:new THREE.Vector4(.36,.62,.08,.40)},
    paperGround:{value:new THREE.Vector3(1,0,0)},paperUp:{value:new THREE.Vector3(0,1,0)},
    paperAnchor:{value:new THREE.Vector2(.5,.05)},paperPreviousAnchor:{value:new THREE.Vector2(.5,.05)},
    paperPreviousOffset:{value:new THREE.Vector2(0,.875)},paperMix:{value:1},
    paperPreviousMap:{value:null},paperPreviousScale:{value:1},paperFootLift:{value:.013},paperDash:{value:new THREE.Vector4()},paperRecoil:{value:new THREE.Vector2()},paperStrike:{value:new THREE.Vector2()},
    paperUpperOnly:{value:0},paperCastLift:{value:0},paperCurrentAnchor:{value:new THREE.Vector2(.5,.05)},paperCurrentOffset:{value:new THREE.Vector2()},
    paperIdleOffset:{value:new THREE.Vector2()},paperPreviousIdleOffset:{value:new THREE.Vector2()},paperPreviousIdleAnchor:{value:new THREE.Vector2(.5,.05)}
  };
}

export function attachPaperWalk(material,uniforms){
  material.userData.paperWalk=uniforms;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
varying vec2 vPaperUv;
uniform float paperPhase, paperBlend, paperReach, paperContact, paperWidth;
uniform float paperFootLift,paperCastLift;uniform vec4 paperLife,paperDash;uniform vec2 paperStrike,paperRecoil;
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
  float toeAngle = -paperGround.x * sin(swing * 6.2831853) * sin(swing * 3.14159265) * sin(swing * 3.14159265) * 0.045;
  vec2 toe = (point - vec2(footX, ankleY)) * surfaceScale;
  vec2 turnedToe = mat2(cos(toeAngle),sin(toeAngle),-sin(toeAngle),cos(toeAngle)) * toe;
  float relaxedStance = (hipX - footX) * surfaceScale.x * 0.12;
  return (paperGround * travel * paperReach + paperUp * lift + vec3((turnedToe - toe) * boot + vec2(relaxedStance,0.0),0.0)) * mask * paperBlend;
}`).replace('#include <uv_vertex>',`#include <uv_vertex>
vPaperUv = uv;`).replace('mvPosition.xy += rotatedPosition;',`mvPosition.xy += rotatedPosition;
mvPosition.xyz += paperFoot(paperLegs.x, paperPhase, uv, scale) + paperFoot(paperLegs.y, paperPhase + 0.5, uv, scale);
float upper=smoothstep(paperLegs.w,paperLegs.w+.35,uv.y);
// Respiration and weight transfer above the hips; planted boots never bob.
mvPosition.y+=sin(paperLife.x*1.9)*scale.y*.0025*paperLife.y*upper;
mvPosition.x+=sin(paperPhase*6.2831853)*scale.x*.0025*paperBlend*upper;
mvPosition.xy+=vec2(paperDash.x*.075,-.065)*paperDash.z*paperDash.w*upper;
mvPosition.xy-=paperRecoil*upper;
mvPosition.y+=paperCastLift*upper;
vec2 torso=(uv-vec2(.5,paperLegs.w))*scale;
float twist=-paperStrike.x*paperStrike.y*.07;
mvPosition.xy+=(mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*torso-torso)*upper;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
varying vec2 vPaperUv;
uniform vec2 paperAnchor, paperPreviousAnchor, paperPreviousOffset;
uniform vec2 paperCurrentAnchor,paperCurrentOffset,paperIdleOffset,paperPreviousIdleAnchor,paperPreviousIdleOffset;
uniform float paperUpperOnly,paperNecroPalette;uniform vec4 paperLegs;
vec3 paperNecroColor(vec3 paint,vec2 point){
 float luminance=dot(paint,vec3(.2126,.7152,.0722));
 float brightest=max(max(paint.r,paint.g),paint.b);
 float green=(paint.g-max(paint.r,paint.b))/max(paint.g,.001);
 // Only dark green cloth becomes charcoal: luminous green magic stays green.
 float cloth=smoothstep(.045,.20,green)*(1.-smoothstep(.16,.32,brightest));
 vec3 result=mix(paint,vec3(.82,.84,.88)*luminance*.88,cloth);
 float gold=smoothstep(.10,.27,(paint.r-paint.g)/max(paint.r,.001))*smoothstep(.25,.60,(paint.g-paint.b)/max(paint.g,.001));
 float robe=smoothstep(.18,.32,point.x)*(1.-smoothstep(.75,.88,point.x))*(1.-smoothstep(.72,.86,point.y));
 return mix(result,min(vec3(1.),vec3(1.04,1.,.88)*luminance*1.32),gold*robe);
}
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
}
vec4 paperCell(sampler2D source,vec2 point,vec2 origin){
 float inside=step(0.,point.x)*step(point.x,1.)*step(0.,point.y)*step(point.y,1.);
 return texture2D(source,origin+clamp(point,vec2(.001),vec2(.999))*vec2(.25,.125))*inside;
}
// Blend above the knees so the idle glove cannot remain below the shooting arm.
float paperUpperWeight(vec2 point){return smoothstep(paperLegs.w-.12,paperLegs.w-.05,point.y);}
float paperComposedAlpha(sampler2D source,vec2 point){
 vec2 oldPoint=(point-paperAnchor)*paperPreviousScale+paperPreviousAnchor;
 vec2 oldIdle=(point-paperAnchor)*paperPreviousScale+paperPreviousIdleAnchor;
 float top=paperEdgeAlpha(source,point-paperAnchor+paperCurrentAnchor,paperCurrentOffset),legs=paperEdgeAlpha(source,point,paperIdleOffset);
 if(paperMix<.999){top=mix(paperEdgeAlpha(paperPreviousMap,oldPoint,paperPreviousOffset),top,paperMix);legs=mix(paperEdgeAlpha(paperPreviousMap,oldIdle,paperPreviousIdleOffset),legs,paperMix);}
 return mix(legs,top,paperUpperWeight(point));
}`).replace('#include <map_fragment>',`
vec2 previousPoint = (vPaperUv - paperAnchor) * paperPreviousScale + paperPreviousAnchor;
float previousInside = step(0.0, previousPoint.x) * step(previousPoint.x, 1.0) * step(0.0, previousPoint.y) * step(previousPoint.y, 1.0);
vec4 previousPaint = texture2D(paperPreviousMap, previousPoint * vec2(.25,.125) + paperPreviousOffset) * previousInside;
vec4 currentPaint;
if(paperUpperOnly>.5)currentPaint=paperCell(map,vPaperUv-paperAnchor+paperCurrentAnchor,paperCurrentOffset);else currentPaint=texture2D(map,vMapUv);
vec4 mixedPaint = mix(previousPaint, currentPaint, paperMix);
if(paperUpperOnly>.5){
 vec2 oldIdle=(vPaperUv-paperAnchor)*paperPreviousScale+paperPreviousIdleAnchor;
 vec4 idlePaint=paperCell(map,vPaperUv,paperIdleOffset);
 if(paperMix<.999)idlePaint=mix(paperCell(paperPreviousMap,oldIdle,paperPreviousIdleOffset),idlePaint,paperMix);
 mixedPaint=mix(idlePaint,mixedPaint,paperUpperWeight(vPaperUv));
}
if(paperNecroPalette>.5&&mixedPaint.a>.001){
 vec3 paint=mixedPaint.rgb/max(mixedPaint.a,.001);
 mixedPaint.rgb=paperNecroColor(paint,vPaperUv)*mixedPaint.a;
}
vec2 outlineStep=clamp(fwidth(vMapUv)*1.25,vec2(.0003),vec2(.025))/vec2(.25,.125);
if(mixedPaint.a<.18){
 vec2 origin=floor(vMapUv/vec2(.25,.125))*vec2(.25,.125),d=outlineStep;
 float border=0.;
 if(paperUpperOnly>.5){
   border=0.;
   for(int i=0;i<8;i++){float a=float(i)*.785398163;vec2 delta=vec2(cos(a),sin(a))*d;border=max(border,paperComposedAlpha(map,vPaperUv+delta));}
 }else{
   border=paperEdgeNeighbors(map,(vMapUv-origin)/vec2(.25,.125),origin,d);
   if(paperMix<.999)border=mix(paperEdgeNeighbors(paperPreviousMap,previousPoint,paperPreviousOffset,d),border,paperMix);
 }
 float coverage=smoothstep(.22,.68,border);
 mixedPaint=vec4(vec3(.07,.035,.085)*coverage,coverage);
}
diffuseColor *= mixedPaint;
diffuseColor.rgb /= max(diffuseColor.a, 0.001);
`);
  };
  material.customProgramCacheKey=()=> 'painted-walk-class-actions-v11';
}
