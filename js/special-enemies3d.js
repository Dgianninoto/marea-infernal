import * as THREE from 'three';

// Original silhouettes: a hooded sorcerer and a stocky vessel carrier.
export function createSpecialEnemy(kind){
  const root=new THREE.Group();root.name=kind==='caster'?'Mago encapuchado':'Portador de area';
  const cloth=new THREE.MeshStandardMaterial({color:kind==='caster'?'#302659':'#6b3020',roughness:.85});
  const dark=new THREE.MeshStandardMaterial({color:'#10121b',roughness:.75});
  const metal=new THREE.MeshStandardMaterial({color:kind==='caster'?'#a6b7ca':'#976333',metalness:.65,roughness:.4});
  const skin=new THREE.MeshStandardMaterial({color:'#6d5553',roughness:.9});
  const glow=new THREE.MeshBasicMaterial({color:kind==='caster'?'#82e4ff':'#ff962e',toneMapped:false});
  const mesh=(name,geo,mat,x,y,z,sx=1,sy=1,sz=1)=>{const o=new THREE.Mesh(geo,mat);o.name=name;o.position.set(x,y,z);o.scale.set(sx,sy,sz);root.add(o);return o;};
  const box=new THREE.BoxGeometry(1,1,1),sphere=new THREE.IcosahedronGeometry(1,1);
  for(const side of [-1,1]){
    mesh('Muslo '+side,box,dark,side*.19,.49,0,.22,.38,.24);
    mesh('Corvejon '+side,box,cloth,side*.23,.27,-.04,.23,.25,.24);
    mesh('Pezuna '+side,box,dark,side*.23,.10,.07,.28,.18,.38);
  }
  if(kind==='caster'){
    mesh('Tunica',new THREE.CylinderGeometry(.27,.46,.91,8),cloth,0,.79,0);
    mesh('Cinturon',new THREE.CylinderGeometry(.34,.36,.09,8),metal,0,.86,0);
    mesh('Capucha',new THREE.ConeGeometry(.40,.85,7),cloth,0,1.49,-.03);
    mesh('Cabeza sombra',sphere,dark,0,1.41,.24,.24,.29,.13);
    for(const side of [-1,1])mesh('Ojo '+side,sphere,glow,side*.095,1.47,.36,.045,.025,.025);
    mesh('Brazo izquierdo',box,cloth,-.37,1.02,.14,.22,.45,.27);
    mesh('Brazo derecho',box,cloth,.36,1.06,.19,.23,.40,.28);
    mesh('Baculo',new THREE.CylinderGeometry(.035,.05,1.65,6),metal,.57,.95,.23);
    mesh('Baculo cristal',new THREE.OctahedronGeometry(.18,0),glow,.57,1.87,.23,.8,1.5,.8);
    const crown=mesh('Baculo aro',new THREE.TorusGeometry(.23,.028,5,12),metal,.57,1.87,.23);crown.rotation.y=.3;
    mesh('Sello del pecho',new THREE.OctahedronGeometry(.11),glow,0,1.08,.34);
  }else{
    mesh('Coraza',sphere,cloth,0,.96,0,.57,.55,.40);
    mesh('Carga incandescente',sphere,glow,0,1.10,.34,.28,.30,.16);
    for(const side of [-1,1]){
      mesh('Brazo '+side,box,skin,side*.53,.92,.06,.26,.48,.30);
      mesh('Hombrera '+side,new THREE.ConeGeometry(.24,.42,5),metal,side*.49,1.25,0);
    }
    mesh('Cabeza mascara',sphere,dark,0,1.52,.04,.27,.28,.25);
    for(const side of [-1,1])mesh('Ojo '+side,sphere,glow,side*.09,1.55,.27,.05,.04,.04);
    mesh('Recipiente de espalda',new THREE.CylinderGeometry(.33,.30,.7,8),metal,0,1.02,-.42);
    mesh('Mecha',new THREE.ConeGeometry(.13,.38,5),glow,0,1.56,-.40);
    for(const x of [-.17,0,.17])mesh('Reja del nucleo',box,metal,x,1.10,.49,.045,.56,.04);
  }
  return root;
}
