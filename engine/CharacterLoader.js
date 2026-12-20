import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Default cartoon character (referência: homem estilizado — cabelo castanho
// varrido para o lado, expressão preocupada, camisa clara de manga longa com
// gola, calça escura com cinto marrom e sapatos marrons).
// Same Mixamo-like bone hierarchy as before, so all animations keep working.
function bone(name,x,y,z,parent){ const b=new THREE.Bone(); b.name=name; b.position.set(x,y,z); if(parent)parent.add(b); return b; }
const MATS={
  skin:new THREE.MeshStandardMaterial({color:0xf0aa7e,roughness:0.6,metalness:0.0}),
  skinDark:new THREE.MeshStandardMaterial({color:0xe29a68,roughness:0.65}),
  hair:new THREE.MeshStandardMaterial({color:0x4a3226,roughness:0.75}),
  shirt:new THREE.MeshStandardMaterial({color:0xdbd8d0,roughness:0.85}),
  shirtDark:new THREE.MeshStandardMaterial({color:0xcac6bc,roughness:0.85}),
  pants:new THREE.MeshStandardMaterial({color:0x40463f,roughness:0.8}),
  pantsLight:new THREE.MeshStandardMaterial({color:0x4c524b,roughness:0.8}),
  belt:new THREE.MeshStandardMaterial({color:0x6b4a33,roughness:0.6}),
  buckle:new THREE.MeshStandardMaterial({color:0xc9a45c,roughness:0.35,metalness:0.6}),
  shoe:new THREE.MeshStandardMaterial({color:0x7a5238,roughness:0.55}),
  sole:new THREE.MeshStandardMaterial({color:0x4c3826,roughness:0.7}),
  dark:new THREE.MeshStandardMaterial({color:0x2b2119,roughness:0.5}),
  mouth:new THREE.MeshStandardMaterial({color:0x8a5a44,roughness:0.6}),
};
function mesh(parent,geo,mat,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){
  const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.scale.set(sx,sy,sz); m.rotation.set(rx,ry,rz); m.castShadow=true; parent.add(m); return m;
}
function limb(parent,len,r,mat){ const g=new THREE.CapsuleGeometry(r,Math.max(0.02,len-r*1.3),4,12); return mesh(parent,g,mat,0,-len/2,0); }
export function buildDefaultCharacter(){
  const root=new THREE.Group(); root.name='Character';
  const hips=bone('Hips',0,0.98,0,root);
  // pelvis (calça) + cinto marrom com fivela
  mesh(hips,new THREE.CapsuleGeometry(0.135,0.09,4,14),MATS.pants,0,0.01,0,1.12,1,0.92,0,0,Math.PI/2);
  mesh(hips,new THREE.CylinderGeometry(0.148,0.152,0.045,20),MATS.belt,0,0.095,0,1.08,1,0.95);
  mesh(hips,new THREE.BoxGeometry(0.034,0.021,0.010),MATS.buckle,0,0.095,0.144);
  // tronco (camisa)
  const spine=bone('Spine',0,0.10,0,hips), spine1=bone('Spine1',0,0.12,0,spine), spine2=bone('Spine2',0,0.12,0,spine1);
  limb(spine,0.13,0.125,MATS.shirt); limb(spine1,0.13,0.14,MATS.shirt); limb(spine2,0.17,0.155,MATS.shirt);
  // barra da camisa sobre o cinto
  mesh(spine,new THREE.CylinderGeometry(0.145,0.155,0.07,20),MATS.shirt,0,0.01,0,1.05,1,0.92);
  // ombros da camisa
  const neck=bone('Neck',0,0.17,0,spine2), head=bone('Head',0,0.08,0,neck);
  limb(neck,0.09,0.052,MATS.skin);
  // ponte do pescoço (acompanha a cabeça) + peito/ombros altos da camisa + gola
  mesh(head,new THREE.CylinderGeometry(0.05,0.055,0.13,14),MATS.skin,0,-0.055,0);
  mesh(neck,new THREE.SphereGeometry(0.125,20,14),MATS.shirt,0,-0.075,0,1.28,0.78,1.0);
  mesh(neck,new THREE.TorusGeometry(0.07,0.014,10,20),MATS.shirtDark,0,-0.045,0.005,1,1,1,Math.PI/2-0.15,0,0);
  // cabeça
  mesh(head,new THREE.SphereGeometry(0.13,28,22),MATS.skin,0,0.13,0,0.92,1.08,0.98);
  // orelhas
  mesh(head,new THREE.SphereGeometry(0.038,12,10),MATS.skin,0.12,0.122,0.008,0.55,0.9,0.8);
  mesh(head,new THREE.SphereGeometry(0.038,12,10),MATS.skin,-0.12,0.122,0.008,0.55,0.9,0.8);
  // cabelo castanho varrido para o lado (calota inclinada: frente alta, nuca baixa)
  mesh(head,new THREE.SphereGeometry(0.139,28,20,0,Math.PI*2,0,Math.PI*0.44),MATS.hair,0,0.148,-0.012,0.97,1.04,1.0,-0.38,0,0.08);
  // olhos (pontos escuros), sobrancelhas preocupadas (inner elevado), nariz, boca triste
  mesh(head,new THREE.SphereGeometry(0.0145,10,8),MATS.dark,0.048,0.142,0.112,0.8,1.3,0.5);
  mesh(head,new THREE.SphereGeometry(0.0145,10,8),MATS.dark,-0.048,0.142,0.112,0.8,1.3,0.5);
  mesh(head,new THREE.BoxGeometry(0.052,0.009,0.008),MATS.hair,0.052,0.178,0.110,1,1,1,0,0.15,-0.38);
  mesh(head,new THREE.BoxGeometry(0.052,0.009,0.008),MATS.hair,-0.052,0.178,0.110,1,1,1,0,-0.15,0.38);
  mesh(head,new THREE.SphereGeometry(0.018,12,10),MATS.skinDark,0,0.105,0.116,0.75,0.95,0.7);
  mesh(head,new THREE.TorusGeometry(0.028,0.005,8,20,Math.PI),MATS.mouth,0,0.056,0.106,1,1,1,-0.22,0,0);
  function arm(side){
    const sgn=side==='Left'?1:-1;
    const sh=bone(`${side}Shoulder`,sgn*0.09,0.135,0,spine2);
    mesh(sh,new THREE.SphereGeometry(0.066,16,12),MATS.shirt,sgn*0.012,0.0,0,1,0.95,1);
    const armB=bone(`${side}Arm`,sgn*0.075,-0.02,0,sh); limb(armB,0.28,0.054,MATS.shirt);
    const fore=bone(`${side}ForeArm`,0,-0.28,0,armB); limb(fore,0.245,0.047,MATS.shirt);
    // punho da camisa
    mesh(fore,new THREE.CylinderGeometry(0.052,0.055,0.055,14),MATS.shirtDark,0,-0.235,0);
    const hand=bone(`${side}Hand`,0,-0.26,0,fore);
    // mão de pele (palma + polegar para frente)
    mesh(hand,new THREE.SphereGeometry(0.055,16,12),MATS.skin,0,-0.055,0,0.82,1.35,0.58);
    mesh(hand,new THREE.CapsuleGeometry(0.016,0.045,3,8),MATS.skin,-sgn*0.038,-0.045,0.028,1,1,1,0.9,0,sgn*0.5);
    return {sh,armB,fore,hand};
  }
  function leg(side){
    const sgn=side==='Left'?1:-1;
    const up=bone(`${side}UpLeg`,sgn*0.10,-0.04,0,hips); limb(up,0.42,0.078,MATS.pants);
    const low=bone(`${side}Leg`,0,-0.42,0,up); limb(low,0.40,0.064,MATS.pants);
    // barra dobrada da calça
    mesh(low,new THREE.CylinderGeometry(0.066,0.076,0.085,16),MATS.pantsLight,0,-0.385,0);
    const foot=bone(`${side}Foot`,0,-0.42,0,low);
    // sapato marrom: sola + cabedal arredondado + biqueira
    mesh(foot,new THREE.BoxGeometry(0.09,0.026,0.24),MATS.sole,0,-0.055,0.045);
    mesh(foot,new THREE.CapsuleGeometry(0.046,0.11,4,12),MATS.shoe,0,-0.028,0.04,0.95,0.85,1,Math.PI/2,0,0);
    mesh(foot,new THREE.SphereGeometry(0.047,14,10),MATS.shoe,0,-0.03,0.135,0.95,0.8,1);
    const toe=bone(`${side}ToeBase`,0,-0.03,0.11,foot);
    return {up,low,foot,toe};
  }
  arm('Left'); arm('Right'); leg('Left'); leg('Right');
  root.traverse(o=>{o.castShadow=true;});
  return {scene:root, animations:[], name:'Personagem padrão (rig procedural)', cloned:false};
}
const gltf=new GLTFLoader();
export async function loadCharacterFile(fileOrUrl, isFile=true){
  const url=isFile?URL.createObjectURL(fileOrUrl):fileOrUrl;
  const ext=(isFile?fileOrUrl.name:fileOrUrl).toLowerCase();
  try{
    if(ext.endsWith('.fbx')){ const fbx=new FBXLoader(); const obj=await fbx.loadAsync(url); return {scene:obj,animations:obj.animations||[],name:(isFile?fileOrUrl.name:'FBX'),cloned:false}; }
    const g=await gltf.loadAsync(url); return {scene:g.scene,animations:g.animations||[],name:(isFile?fileOrUrl.name:'Modelo'),cloned:false};
  } finally { if(isFile) setTimeout(()=>URL.revokeObjectURL(url),4000); }
}
export { SkeletonUtils };
