import * as THREE from 'three';
export class ManualAnimator{
  constructor(){ this.duration=2; this.fps=30; this.interp='smooth'; this.data={bones:{}}; this.clipboard=null; }
  ensure(bone){ if(!this.data.bones[bone]) this.data.bones[bone]={interp:this.interp,keys:[]}; return this.data.bones[bone]; }
  captureBone(boneObj,t){ const bd=this.ensure(boneObj.name); bd.interp=this.interp;
    const key={t:+t.toFixed(3),pos:boneObj.position.toArray(),quat:boneObj.quaternion.toArray(),scale:boneObj.scale.toArray()};
    const i=bd.keys.findIndex(k=>Math.abs(k.t-t)<0.001); if(i>=0) bd.keys[i]=key; else bd.keys.push(key);
    bd.keys.sort((a,b)=>a.t-b.t); return key; }
  captureAll(bonesMap,t){ for(const b of bonesMap.values()) this.captureBone(b,t); }
  deleteKeyAt(bone,t){ const bd=this.data.bones[bone]; if(!bd) return; bd.keys=bd.keys.filter(k=>Math.abs(k.t-t)>0.001); }
  duplicateKey(bone,t,dt=0.2){ const bd=this.data.bones[bone]; if(!bd) return; const k=bd.keys.find(k=>Math.abs(k.t-t)<0.02); if(k){ bd.keys.push({...k,t:+(k.t+dt).toFixed(3)}); bd.keys.sort((a,b)=>a.t-b.t);} }
  copyPoseAt(t){ this.clipboard={}; for(const [n,bd] of Object.entries(this.data.bones)){ const k=[...bd.keys].sort((a,b)=>Math.abs(a.t-t)-Math.abs(b.t-t))[0]; if(k) this.clipboard[n]={...k}; } return this.clipboard; }
  pastePoseAt(t){ if(!this.clipboard) return; for(const [n,k] of Object.entries(this.clipboard)){ const bd=this.ensure(n); bd.keys.push({...k,t:+t.toFixed(3)}); bd.keys.sort((a,b)=>a.t-b.t);} }
  clear(bone){ if(bone) delete this.data.bones[bone]; else this.data={bones:{}}; }
  allKeys(){ const out=[]; for(const [n,bd] of Object.entries(this.data.bones)) for(const k of bd.keys) out.push({bone:n,t:k.t}); return out.sort((a,b)=>a.t-b.t); }
  toJSON(){ return {duration:this.duration,fps:this.fps,interp:this.interp,bones:this.data.bones}; }
  fromJSON(j){ if(!j) return; this.duration=j.duration||2; this.fps=j.fps||30; this.interp=j.interp||'smooth'; this.data={bones:j.bones||{}}; }
}
