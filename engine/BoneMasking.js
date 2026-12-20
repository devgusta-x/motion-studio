// REAL bone-masked blending engine.
// Each frame: start from rest pose; for layers in ascending priority, sample
// the layer source (procedural delta / GLB clip track / manual keys) into
// ABSOLUTE local transforms, then slerp/lerp each masked bone toward it with
// w = layerWeight * envelope * perBoneFeather. Bones in no mask keep rest.
import * as THREE from 'three';
import { sampleProcedural } from './ProceduralAnimations.js';

export function captureRest(bones){ // bones: Map name->Bone
  const m=new Map();
  for(const [n,b] of bones) m.set(n,{pos:b.position.clone(),quat:b.quaternion.clone(),scale:b.scale.clone()});
  return m;
}
function deltaPose(rest, d){ // d: {e:[rx,ry,rz],p:[],s:[]} delta vs rest
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(d.e[0],d.e[1],d.e[2],'XYZ'));
  return {}; // unused placeholder
}
export class ProceduralSource{
  constructor(def, logicalToActual, rest){
    this.def=def; this.duration=def.duration; this.rest=rest; this.map=logicalToActual;
    // pre-sample at fps for stable interpolation
    this.fps=def.fps||30; this.frames=[];
    const steps=Math.max(2,Math.round(def.duration*this.fps));
    for(let i=0;i<=steps;i++){ const t=i/this.fps; const raw=sampleProcedural(def,t); const abs=new Map();
      for(const [logical,d] of Object.entries(raw)){ const actual=logicalToActual[logical]; if(!actual||!rest.has(actual)) continue; const r=rest.get(actual);
        const dq=new THREE.Quaternion().setFromEuler(new THREE.Euler(d.e[0],d.e[1],d.e[2],'XYZ'));
        abs.set(actual,{pos:r.pos.clone().add(new THREE.Vector3(d.p[0],d.p[1],d.p[2])),quat:r.quat.clone().multiply(dq),scale:new THREE.Vector3(r.scale.x*d.s[0],r.scale.y*d.s[1],r.scale.z*d.s[2])}); }
      this.frames.push(abs); }
  }
  sample(t,out){ const tt=((t%this.duration)+this.duration)%this.duration; const f=tt*this.fps; const i=Math.floor(f), j=Math.min(this.frames.length-1,i+1), a=f-i;
    const A=this.frames[i], B=this.frames[j];
    for(const [bone,pa] of A){ const pb=B.get(bone)||pa; out.set(bone,{pos:pa.pos.clone().lerp(pb.pos,a),quat:pa.quat.clone().slerp(pb.quat,a),scale:pa.scale.clone().lerp(pb.scale,a)}); }
    return out; }
}
// Source from a THREE.AnimationClip (imported GLB/FBX) — absolute local tracks.
export class ClipSource{
  constructor(clip, resolveBoneName, rest){
    this.duration=clip.duration||0.001; this.rest=rest; this.tracks=[];
    for(const tr of clip.tracks){ const boneName=tr.name.split('.')[0]; const actual=resolveBoneName(boneName); if(!actual) continue;
      this.tracks.push({bone:actual,kind:tr.name.includes('.quaternion')?'q':tr.name.includes('.scale')?'s':'p',times:tr.times,values:tr.values}); }
  }
  sample(t,out){ const tt=this.duration?(((t%this.duration)+this.duration)%this.duration):0;
    for(const tr of this.tracks){ const times=tr.times,vals=tr.values; if(!times.length) continue;
      let i=0; while(i<times.length-1 && times[i+1]<tt) i++; const a=times[i],b=times[Math.min(i+1,times.length-1)],f=b>a?THREE.MathUtils.clamp((tt-a)/(b-a),0,1):0;
      const stride=tr.kind==='q'?4:3, o0=i*stride,o1=Math.min(i+1,times.length-1)*stride;
      let e=out.get(tr.bone)||{pos:this.rest.get(tr.bone)?.pos.clone(),quat:this.rest.get(tr.bone)?.quat.clone(),scale:this.rest.get(tr.bone)?.scale.clone()};
      if(tr.kind==='q'){ const q0=new THREE.Quaternion(vals[o0],vals[o0+1],vals[o0+2],vals[o0+3]),q1=new THREE.Quaternion(vals[o1],vals[o1+1],vals[o1+2],vals[o1+3]); e.quat=q0.slerp(q1,f); }
      if(tr.kind==='p'){ e.pos=new THREE.Vector3(THREE.MathUtils.lerp(vals[o0],vals[o1],f),THREE.MathUtils.lerp(vals[o0+1],vals[o1+1],f),THREE.MathUtils.lerp(vals[o0+2],vals[o1+2],f)); }
      if(tr.kind==='s'){ e.scale=new THREE.Vector3(THREE.MathUtils.lerp(vals[o0],vals[o1],f),THREE.MathUtils.lerp(vals[o0+1],vals[o1+1],f),THREE.MathUtils.lerp(vals[o0+2],vals[o1+2],f)); }
      out.set(tr.bone,e); }
    return out; }
}
// Source from manual/custom keyframe data: {bones:{actual:{keys:[{t,pos,quat,scale}]}}}
export class ManualSource{
  constructor(data, duration){
    this.duration=duration||2; this.data=data||{bones:{}};
  }
  sample(t,out,T){ const tt=T!==undefined?T:(((t%this.duration)+this.duration)%this.duration);
    for(const [bone,bd] of Object.entries(this.data.bones)){ const keys=[...(bd.keys||[])].sort((a,b)=>a.t-b.t); if(!keys.length) continue;
      let a=keys[0],b=keys[keys.length-1];
      if(tt<=a.t){} else if(tt>=b.t){a=b;} else { for(let i=0;i<keys.length-1;i++){ if(tt>=keys[i].t&&tt<=keys[i+1].t){a=keys[i];b=keys[i+1];break;} } }
      let f=0; if(b.t>a.t) f=THREE.MathUtils.clamp((tt-a.t)/(b.t-a.t),0,1);
      if(bd.interp==='smooth') f=f*f*(3-2*f);
      const pos=a.pos&&b.pos?new THREE.Vector3(...a.pos).lerp(new THREE.Vector3(...b.pos),f):undefined;
      const sc=a.scale&&b.scale?new THREE.Vector3(...a.scale).lerp(new THREE.Vector3(...b.scale),f):undefined;
      let q; if(a.quat&&b.quat){ q=new THREE.Quaternion(...a.quat).slerp(new THREE.Quaternion(...b.quat),f); }
      const prev=out.get(bone)||{}; out.set(bone,{pos:pos||prev.pos,quat:q||prev.quat,scale:sc||prev.scale}); }
    return out; }
}
export function layerClipTime(layer, time){
  // timeline segment: [start,end) in timeline seconds; offset into clip; speed; loop
  const segLen=Math.max(0.01,(layer.end??1e9)-(layer.start??0));
  if(time<(layer.start??0) || time>=(layer.end??1e9)) return null;
  let local=(time-(layer.start??0))*(layer.speed||1)+(layer.offset||0);
  const dur=layer.sourceDuration||layer.clipDuration||0;
  if(dur>0){ if(layer.loop!==false){ local=((local%dur)+dur)%dur; } else { if(local>dur) return null; } }
  return local;
}
export function layerEnvelope(layer,time){
  let e=1; const bi=layer.blendIn||0, bo=layer.blendOut||0;
  if(bi>0) e=Math.min(e,THREE.MathUtils.clamp((time-(layer.start??0))/bi,0,1));
  if(bo>0) e=Math.min(e,THREE.MathUtils.clamp(((layer.end??1e9)-time)/bo,0,1));
  return e;
}
export class BoneBlender{
  constructor(bones, rest){ this.bones=bones; this.rest=rest; }
  evaluate(layers, time, targetMap=new Map()){
    for(const [n,r] of this.rest){ targetMap.set(n,{pos:r.pos.clone(),quat:r.quat.clone(),scale:r.scale.clone()}); }
    const sorted=[...layers].filter(l=>l.enabled!==false&&l.source).sort((a,b)=>(a.priority||0)-(b.priority||0));
    const samp=new Map();
    for(const layer of sorted){
      const ct=layerClipTime({...layer,sourceDuration:layer.source.duration},time); if(ct===null) continue;
      samp.clear(); layer.source.sample(ct,samp);
      const env=layerEnvelope(layer,time), baseW=THREE.MathUtils.clamp(layer.weight??1,0,1)*env;
      if(baseW<=0.0001) continue;
      const mask=layer.bones&&layer.bones.length?layer.bones:null;
      for(const [bone,pose] of samp){
        if(!this.bones.has(bone)) continue;
        if(mask && !mask.includes(bone)) continue;
        const feather=layer.boneWeights?.[bone]??1; const w=THREE.MathUtils.clamp(baseW*feather,0,1); if(w<=0.0001) continue;
        const cur=targetMap.get(bone);
        if(pose.quat) cur.quat.slerp(pose.quat,w);
        if(pose.pos) cur.pos.lerp(pose.pos,w);
        if(pose.scale) cur.scale.lerp(pose.scale,w);
      }
    }
    return targetMap;
  }
  apply(layers,time){
    const m=this.evaluate(layers,time);
    for(const [n,pose] of m){ const b=this.bones.get(n); if(!b) continue; if(pose.pos)b.position.copy(pose.pos); if(pose.quat)b.quaternion.copy(pose.quat); if(pose.scale)b.scale.copy(pose.scale); }
    return m;
  }
  // Bake blended result to a new absolute AnimationClip (export / save).
  bake(layers,{duration=2,fps=30,timeOffset=0}={}){
    const times=[],pos={},quat={},scl={};
    for(const n of this.bones.keys()){ pos[n]=[]; quat[n]=[]; scl[n]=[]; }
    const frames=Math.max(1,Math.round(duration*fps));
    for(let i=0;i<=frames;i++){ const t=i/fps; times.push(t); const m=this.evaluate(layers,t+timeOffset);
      for(const [n,p] of m){ pos[n].push(p.pos.x,p.pos.y,p.pos.z); quat[n].push(p.quat.x,p.quat.y,p.quat.z,p.quat.w); scl[n].push(p.scale.x,p.scale.y,p.scale.z); } }
    const tracks=[];
    for(const n of this.bones.keys()){ tracks.push(new THREE.QuaternionKeyframeTrack(`${n}.quaternion`,times,quat[n])); tracks.push(new THREE.VectorKeyframeTrack(`${n}.position`,times,pos[n])); tracks.push(new THREE.VectorKeyframeTrack(`${n}.scale`,times,scl[n])); }
    const clip=new THREE.AnimationClip('Combined',duration,tracks); return clip;
  }
}
