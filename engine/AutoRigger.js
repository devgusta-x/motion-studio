// Manual/auto rigging for unrigged meshes (Mixamo-style marker placement).
// Joints are placed (by the user dragging markers, or estimated from the
// bounding box in T/A-pose), then a real THREE.Bone hierarchy is built and
// the original static meshes are re-skinned: per-vertex bone weights from
// distance to bone segments (top-4 influences, normalised).
import * as THREE from 'three';
export const BONE_DEFS=[ // [name,parent]
 ['Hips',null],['Spine','Hips'],['Spine1','Spine'],['Spine2','Spine1'],['Neck','Spine2'],['Head','Neck'],
 ['LeftShoulder','Spine2'],['LeftArm','LeftShoulder'],['LeftForeArm','LeftArm'],['LeftHand','LeftForeArm'],
 ['RightShoulder','Spine2'],['RightArm','RightShoulder'],['RightForeArm','RightArm'],['RightHand','RightForeArm'],
 ['LeftUpLeg','Hips'],['LeftLeg','LeftUpLeg'],['LeftFoot','LeftLeg'],['LeftToeBase','LeftFoot'],
 ['RightUpLeg','Hips'],['RightLeg','RightUpLeg'],['RightFoot','RightLeg'],['RightToeBase','RightFoot']];
export const EXTRA_JOINTS=['HeadTop'];
export const ALL_JOINTS=[...BONE_DEFS.map(d=>d[0]),...EXTRA_JOINTS];
// Estimate joint positions from a local bounding box. Detects the arm-span
// axis (T-pose across X or Z) and whether arms are horizontal (T) or lowered (A).
export function estimateJoints(box){
  const min=box.min, size=new THREE.Vector3(); box.getSize(size);
  const H=size.y||1.8, y0=min.y;
  const spanIsX=size.x>=size.z;
  const fwdAxis=spanIsX?'z':'x';            // facing direction axis
  const spanAxis=spanIsX?'x':'z';
  const fwd=new THREE.Vector3(); fwd[fwdAxis]=1;
  const left=new THREE.Vector3(0,1,0).cross(fwd).normalize(); // character's left
  const c=new THREE.Vector3(); box.getCenter(c);
  const P=(side,yFrac,fwdOff=0)=>{ const p=c.clone(); p.y=y0+yFrac*H; p.addScaledVector(left,side); p.addScaledVector(fwd,fwdOff); return p; };
  const hs=(spanIsX?size.x:size.z)/2;       // half span
  const tPose=hs>0.42*H;                    // arms roughly horizontal
  const J={};
  J.Hips=P(0,0.52); J.Spine=P(0,0.585); J.Spine1=P(0,0.645); J.Spine2=P(0,0.705); J.Neck=P(0,0.775); J.Head=P(0,0.85); J.HeadTop=P(0,0.975);
  for(const s of [1,-1]){ const sd=s>0?'Left':'Right';
    if(tPose){ const y=0.745; J[sd+'Shoulder']=P(s*0.26*hs,y); J[sd+'Arm']=P(s*0.55*hs,y); J[sd+'ForeArm']=P(s*0.80*hs,y); J[sd+'Hand']=P(s*0.97*hs,y); }
    else { J[sd+'Shoulder']=P(s*0.13*H,0.74); J[sd+'Arm']=P(s*0.17*H,0.52); J[sd+'ForeArm']=P(s*0.20*H,0.36); J[sd+'Hand']=P(s*0.21*H,0.24); }
    J[sd+'UpLeg']=P(s*0.055*H,0.52); J[sd+'Leg']=P(s*0.065*H,0.27); J[sd+'Foot']=P(s*0.07*H,0.045); J[sd+'ToeBase']=P(s*0.07*H,0.02,0.07*H);
  }
  return {joints:J, spanAxis, fwdAxis, centerSpan:c[spanAxis], height:H};
}
function segDist2(px,py,pz,ax,ay,az,bx,by,bz){
  const abx=bx-ax,aby=by-ay,abz=bz-az, acx=px-ax,acy=py-ay,acz=pz-az;
  const len2=abx*abx+aby*aby+abz*abz||1e-9; let t=(acx*abx+acy*aby+acz*abz)/len2; t=t<0?0:t>1?1:t;
  const dx=acx-abx*t, dy=acy-aby*t, dz=acz-abz*t; return dx*dx+dy*dy+dz*dz;
}
async function computeSkinWeights(positions,segments,onProgress){
  const n=positions.length/3;
  const sIdx=new Uint16Array(n*4), sW=new Float32Array(n*4);
  const CH=120000;
  for(let start=0;start<n;start+=CH){
    const end=Math.min(n,start+CH);
    for(let i=start;i<end;i++){
      const px=positions[i*3],py=positions[i*3+1],pz=positions[i*3+2];
      let b0=-1,b1=-1,b2=-1,b3=-1,d0=1e18,d1=1e18,d2=1e18,d3=1e18;
      for(let s=0;s<segments.length;s++){ const sg=segments[s]; const d=segDist2(px,py,pz,sg.ax,sg.ay,sg.az,sg.bx,sg.by,sg.bz);
        if(d<d0){ b3=b2;d3=d2; b2=b1;d2=d1; b1=b0;d1=d0; b0=sg.bone;d0=d; }
        else if(d<d1){ b3=b2;d3=d2; b2=b1;d2=d1; b1=sg.bone;d1=d; }
        else if(d<d2){ b3=b2;d3=d2; b2=sg.bone;d2=d; }
        else if(d<d3){ b3=sg.bone;d3=d; } }
      const w0=1/Math.pow(0.0015+d0,1.35),w1=1/Math.pow(0.0015+d1,1.35),w2=1/Math.pow(0.0015+d2,1.35),w3=1/Math.pow(0.0015+d3,1.35);
      const sum=w0+w1+w2+w3||1;
      sIdx[i*4]=Math.max(0,b0); sIdx[i*4+1]=Math.max(0,b1); sIdx[i*4+2]=Math.max(0,b2); sIdx[i*4+3]=Math.max(0,b3);
      sW[i*4]=w0/sum; sW[i*4+1]=w1/sum; sW[i*4+2]=w2/sum; sW[i*4+3]=w3/sum;
    }
    if(onProgress) onProgress(end/n);
    await new Promise(r=>setTimeout(r,0));
  }
  return {sIdx,sW};
}
export function fixBrokenMaterials(root){
  root.traverse(o=>{ if(!o.isMesh&&!o.isSkinnedMesh) return; const mats=Array.isArray(o.material)?o.material:[o.material];
    for(const m of mats){ if(!m) continue; let removedBrokenMap=false;
      if(m.map){ const img=m.map.image; if(!img||img.naturalWidth===0){ m.map=null; removedBrokenMap=true; } }
      if(m.color){ const hsl={}; m.color.getHSL(hsl); if(hsl.l<0.10||removedBrokenMap) m.color.set(0xa88a70); }
      m.needsUpdate=true; } });
}
// Build bones + skinned copies of every mesh in `sourceRoot`, in wrapper-local
// space. joints: {name:Vector3}. Returns rigGroup (child of wrapper).
export async function buildRig(sourceRoot,wrapper,joints,{onProgress,yaw=0}={}){
  wrapper.updateMatrixWorld(true);
  const invWrap=new THREE.Matrix4().copy(wrapper.matrixWorld).invert();
  const rigGroup=new THREE.Group(); rigGroup.name='RiggedCharacter'; rigGroup.rotation.y=yaw; wrapper.add(rigGroup);
  const boneByName={};
  for(const [name,parent] of BONE_DEFS){
    const b=new THREE.Bone(); b.name=name; const jp=joints[parent]||new THREE.Vector3();
    b.position.copy(joints[name]).sub(jp);
    if(parent) boneByName[parent].add(b); else rigGroup.add(b);
    boneByName[name]=b;
  }
  rigGroup.updateMatrixWorld(true);
  const bonesList=BONE_DEFS.map(d=>boneByName[d[0]]);
  const skeleton=new THREE.Skeleton(bonesList);
  // skinning segments (bone -> child joint / extension)
  const childOf={Hips:'Spine',Spine:'Spine1',Spine1:'Spine2',Spine2:'Neck',Neck:'Head',Head:'HeadTop',
    LeftShoulder:'LeftArm',LeftArm:'LeftForeArm',LeftForeArm:'LeftHand',RightShoulder:'RightArm',RightArm:'RightForeArm',RightForeArm:'RightHand',
    LeftUpLeg:'LeftLeg',LeftLeg:'LeftFoot',LeftFoot:'LeftToeBase',RightUpLeg:'RightLeg',RightLeg:'RightFoot',RightFoot:'RightToeBase'};
  const segments=[];
  BONE_DEFS.forEach(([name,parent],idx)=>{
    const a=joints[name]; let b=joints[childOf[name]];
    if(!b){ const pj=parent?joints[parent]:a; b=a.clone().add(a.clone().sub(pj).multiplyScalar(0.6)); }
    segments.push({bone:idx,ax:a.x,ay:a.y,az:a.z,bx:b.x,by:b.y,bz:b.z});
  });
  // collect source meshes
  const srcMeshes=[]; sourceRoot.traverse(o=>{ if((o.isMesh||o.isSkinnedMesh)&&o.geometry?.attributes?.position) srcMeshes.push(o); });
  for(const src of srcMeshes){
    const geo=src.geometry.clone();
    geo.applyMatrix4(src.matrixWorld); geo.applyMatrix4(invWrap);
    const skin=await computeSkinWeights(geo.attributes.position.array,segments,onProgress);
    geo.setAttribute('skinIndex',new THREE.BufferAttribute(skin.sIdx,4));
    geo.setAttribute('skinWeight',new THREE.BufferAttribute(skin.sW,4));
    const mats=Array.isArray(src.material)?src.material.map(m=>m.clone()):src.material;
    const sm=new THREE.SkinnedMesh(geo,mats);
    sm.name=src.name||'Mesh'; sm.frustumCulled=false; sm.castShadow=true;
    rigGroup.add(sm); rigGroup.updateMatrixWorld(true); sm.bind(skeleton);
  }
  sourceRoot.visible=false;
  return rigGroup;
}
