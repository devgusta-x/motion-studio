import * as THREE from 'three';
export const LOGICAL_BONES=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase'];
const KEYS=['lefttoebase','righttoebase','leftupleg','rightupleg','leftforearm','rightforearm','leftshoulder','rightshoulder','leftarm','rightarm','leftleg','rightleg','leftfoot','rightfoot','lefthand','righthand','spine2','spine1','spine','neck','head','hips'];
const canonMap={lefttoebase:'LeftToeBase',righttoebase:'RightToeBase',leftupleg:'LeftUpLeg',rightupleg:'RightUpLeg',leftforearm:'LeftForeArm',rightforearm:'RightForeArm',leftshoulder:'LeftShoulder',rightshoulder:'RightShoulder',leftarm:'LeftArm',rightarm:'RightArm',leftleg:'LeftLeg',rightleg:'RightLeg',leftfoot:'LeftFoot',rightfoot:'RightFoot',lefthand:'LeftHand',righthand:'RightHand',spine2:'Spine2',spine1:'Spine1',spine:'Spine',neck:'Neck',head:'Head',hips:'Hips'};
export function normalizeBoneName(name){
  let n=String(name||'').replace(/^mixamorig[:_]/i,'');
  n=n.toLowerCase().replace(/[^a-z0-9]/g,'');
  // rigify style: thigh.L -> contains thigh; map common aliases
  const alias={thighl:'leftupleg',thighr:'rightupleg',shinl:'leftleg',shinr:'rightleg',footl:'leftfoot',footr:'rightfoot',armupperl:'leftarm',armupperr:'rightarm',forearml:'leftforearm',forearmr:'rightforearm',handl:'lefthand',handr:'righthand',upperarml:'leftarm',upperarmr:'rightarm',lowerarml:'leftforearm',lowerarmr:'rightforearm',pelvis:'hips',torso:'spine',chest:'spine2',headtop:'head'};
  if(alias[n]) n=alias[n];
  for(const k of KEYS){ if(n===k||n.endsWith(k)||n.includes(k)) return canonMap[k]; }
  return null;
}
export class SkeletonInspector{
  constructor(root){ this.root=root; this.bones=new Map(); this.order=[]; this.parent=new Map(); this.children=new Map();
    root.traverse(o=>{ if(o.isBone){ this.bones.set(o.name,o); this.order.push(o.name); } });
    for(const [n,b] of this.bones){ let p=b.parent, pn=null; while(p&&p!==root){ if(p.isBone){pn=p.name;break;} p=p.parent; } this.parent.set(n,pn); if(!this.children.has(n)) this.children.set(n,[]); if(pn){ if(!this.children.has(pn)) this.children.set(pn,[]); this.children.get(pn).push(n);} }
    this.roots=[...this.bones.keys()].filter(n=>!this.parent.get(n));
    this.logicalToActual={}; this.actualToLogical={};
    for(const [name] of this.bones){ const l=normalizeBoneName(name); if(l&&!this.logicalToActual[l]){ this.logicalToActual[l]=name; this.actualToLogical[name]=l; } // first wins
      if(l&&this.logicalToActual[l]===name){} }
  }
  descendants(name,set=new Set()){ set.add(name); for(const c of this.children.get(name)||[]) this.descendants(c,set); return set; }
  region(logicalNames){
    const out=new Set();
    for(const l of logicalNames){ const a=this.logicalToActual[l]; if(a) this.descendants(a,out); else { // fallback: actual bones whose logical matches
      for(const n of this.bones.keys()) if(this.actualToLogical[n]===l) this.descendants(n,out); } }
    return [...out];
  }
  exact(logicalNames){ const out=[]; for(const l of logicalNames){ const a=this.logicalToActual[l]; if(a) out.push(a); else for(const n of this.bones.keys()) if(this.actualToLogical[n]===l) out.push(n); } return [...new Set(out)]; }
  quickRegions(){
    return {
      'Corpo inteiro':[...this.bones.keys()],
      'Cabeça':this.exact(['Head','Neck']),
      'Tronco':this.exact(['Hips','Spine','Spine1','Spine2','Neck']),
      'Braço esquerdo':this.region(['LeftShoulder','LeftArm','LeftForeArm','LeftHand']),
      'Braço direito':this.region(['RightShoulder','RightArm','RightForeArm','RightHand']),
      'Ambos os braços':this.region(['LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand']),
      'Perna esquerda':this.region(['LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase']),
      'Perna direita':this.region(['RightUpLeg','RightLeg','RightFoot','RightToeBase']),
      'Ambas as pernas':this.region(['LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase']),
      'Mãos':this.region(['LeftHand','RightHand']),
      'Pés':this.region(['LeftFoot','RightFoot','LeftToeBase','RightToeBase']),
    };
  }
}
