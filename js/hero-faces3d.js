import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// New cartoon features, attached to the existing animated head pivot. Merge
// disconnected details by pigment so eyelashes/strands do not each cost a draw.
export function createIllustratedFace(root,kind){
  let head;root.traverse(o=>{if(o.userData.rigPart==='Head')head=o;});
  const originals=[];
  head.traverse(o=>{
    if(o.isMesh&&/piel|rasgos|sombra|ojo|iris|cabello|trenza|cicatri|calavera/i.test((Array.isArray(o.material)?o.material:[o.material]).map(m=>m.name).join(' ')))originals.push({mesh:o,visible:o.visible});
  });
  const group=new THREE.Group();group.name='Rostro ilustrado / '+kind;group.visible=false;head.add(group);
  if(kind==='axe')group.scale.setScalar(.93);
  const buckets=new Map();
  function pigment(name,color){const m=new THREE.MeshStandardMaterial({name,color,roughness:.9});m.userData.keepIllustratedColor=true;return m;}
  const skin=pigment('Rostro pintado',kind==='necro'?'#aeb49a':kind==='staff'?'#c39267':'#c78e56');
  const light=pigment('Luz del rostro',kind==='necro'?'#cdd0b3':'#dfa96c');
  const shadow=pigment('Rasgos dibujados',kind==='necro'?'#555b4d':'#67422d');
  const ink=pigment('Contorno de ojos','#23242b'),white=pigment('Ojos marfil','#eee4c8');
  const hair=pigment('Cabello ilustrado',kind==='axe'?'#954823':kind==='staff'?'#d6c9aa':kind==='bow'?'#503421':'#242c2a');
  const hairLight=pigment('Mechones pintados',kind==='axe'?'#cc7635':kind==='staff'?'#f4e5bc':kind==='bow'?'#84603a':'#49544a');
  function piece(geometry,material,pos=[0,0,0],scale=[1,1,1]){
    if(geometry.index){const flat=geometry.toNonIndexed();geometry.dispose();geometry=flat;}
    const transform=new THREE.Matrix4().compose(new THREE.Vector3(...pos),new THREE.Quaternion(),new THREE.Vector3(...scale));
    geometry.applyMatrix4(transform);
    // Every primitive uses only position/normal so merges need no UV seams.
    geometry.deleteAttribute('uv');
    if(!buckets.has(material))buckets.set(material,[]);buckets.get(material).push(geometry);
  }
  function oval(material,pos,scale,segments=12){piece(new THREE.SphereGeometry(1,segments,8),material,pos,scale);}
  function shape(points,material,z,depth=0,rounded=false){
    const s=new THREE.Shape();
    if(rounded){
      const previous=points.at(-1);s.moveTo((previous[0]+points[0][0])/2,(previous[1]+points[0][1])/2);
      for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];s.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2);}
    }else{s.moveTo(...points[0]);for(const p of points.slice(1))s.lineTo(...p);}
    s.closePath();
    const geometry=depth?new THREE.ExtrudeGeometry(s,{depth,curveSegments:4,bevelEnabled:true,bevelSize:.006,bevelThickness:.005,bevelSegments:1,steps:1}):new THREE.ShapeGeometry(s,4);
    piece(geometry,material,[0,0,z]);
  }
  oval(skin,[0,-.015,.038],[.216,.252,.188],20);
  oval(skin,[0,-.153,.085],[.163,.106,.137],16);
  for(const side of [-1,1]){
    oval(skin,[side*.215,.005,.014],[.046,.078,.034]);
    oval(shadow,[side*.232,.007,.037],[.017,.041,.009]);
    const x=side*.086,y=.040;
    // Tapered almond sockets, not separate large white spheres.
    shape([[x-.052,y],[x-.035,y+.027],[x+.024,y+.025],[x+.053,y+.005],[x+.033,y-.021],[x-.025,y-.023]],ink,.218);
    shape([[x-.043,y+.002],[x-.026,y+.017],[x+.022,y+.015],[x+.040,y+.005],[x+.022,y-.010],[x-.022,y-.012]],white,.220);
    oval(ink,[x,y+.001,.226],[.013,.017,.004],10);
    oval(white,[x-.004,y+.007,.231],[.004,.004,.002],8);
    const browY=kind==='staff'?.108:.093;
    shape([[x-side*.053,browY-.016],[x-side*.045,browY+.003],[x+side*.054,browY+.024],[x+side*.063,browY+.006]],hair,.210);
    // A small cheek highlight reads as brushwork at normal gameplay scale.
    shape([[side*.10,-.027],[side*.16,-.042],[side*.14,-.055],[side*.11,-.047]],light,.205);
  }
  oval(skin,[0,-.010,.222],[.027,.062,.041]);
  oval(light,[0,-.041,.251],[.034,.024,.025]);
  shape([[-.023,-.057],[-.008,-.062],[.022,-.055],[.011,-.067],[-.015,-.067]],shadow,.268);
  shape([[-.058,-.107],[.018,-.112],[.060,-.101],[.028,-.121],[-.038,-.122]],shadow,.218);
  if(kind==='axe'||kind==='staff'){
    const length=kind==='staff'?.43:.34;
    shape([[-.166,-.087],[-.124,-.153],[-.070,-.163],[0,-.147],[.070,-.163],[.124,-.153],[.166,-.087],[.156,-.230],[.090,-length+.025],[0,-length],[-.090,-length+.025],[-.156,-.230]],hair,.250,.035,true);
    for(const side of [-1,1]){
      shape([[0,-.079],[side*.055,-.072],[side*.139,-.118],[side*.160,-.151],[side*.081,-.128],[side*.020,-.105]],hairLight,.231,.010,true);
      shape([[side*.035,-.178],[side*.083,-.163],[side*.099,-.235],[side*.034,-length+.040],[side*.050,-.252]],hairLight,.292);
      shape([[side*.119,-.187],[side*.145,-.165],[side*.127,-.268],[side*.098,-.303]],shadow,.291);
    }
  }else if(kind==='bow'){
    for(const side of [-1,1])shape([[side*.147,.176],[side*.193,.174],[side*.210,-.102],[side*.169,-.058],[side*.162,.084]],hair,.135,.012);
    shape([[-.148,.166],[-.073,.212],[.093,.185],[.139,.119],[.045,.159],[-.025,.120],[-.046,.174]],hair,.175,.012);
  }else{
    for(const side of [-1,1])shape([[side*.158,.184],[side*.194,.146],[side*.199,-.185],[side*.155,-.144],[side*.151,.071]],hair,.151,.014);
    // Bone cheeks and teeth, with a readable human upper face.
    for(const side of [-1,1]){
      shape([[side*.156,-.048],[side*.177,-.109],[side*.118,-.180],[side*.073,-.173],[side*.115,-.107]],white,.200,.012);
      for(let i=0;i<3;i++)shape([[side*(.020+i*.028),-.116],[side*(.038+i*.028),-.114],[side*(.038+i*.028),-.172],[side*(.020+i*.028),-.178]],white,.222,.008);
    }
  }
  for(const [material,geometries] of buckets){
    const geometry=mergeGeometries(geometries,false),mesh=new THREE.Mesh(geometry,material);
    geometries.forEach(g=>g.dispose());mesh.name='Rasgo ilustrado / '+material.name;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  }
  return {setEnabled(enabled){group.visible=enabled;for(const original of originals)original.mesh.visible=enabled?false:original.visible;}};
}
