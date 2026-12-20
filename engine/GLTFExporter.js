import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
// Bakes the already-blended pose (BoneBlender.bake) into an AnimationClip and
// exports character+clip (or a skeleton-only scene) as GLB/GLTF via three.js.
export async function exportCombinedGLB({rootObject, clip, filename='combined.glb', binary=true, includeCharacter=true, restPose=null}){
  const exporter=new GLTFExporter();
  let input;
  input=SkeletonUtils.clone(rootObject);
  if(restPose){ input.traverse(o=>{ if(o.isBone&&restPose.has(o.name)){ const r=restPose.get(o.name); o.position.copy(r.pos); o.quaternion.copy(r.quat); o.scale.copy(r.scale); } }); }
  if(!includeCharacter){ const meshes=[]; input.traverse(o=>{ if(o.isMesh||o.isSkinnedMesh) meshes.push(o); }); for(const m of meshes) m.parent?.remove(m); }
  // GLTFExporter options.animations embeds clips (needs them passed explicitly)
  const result=await exporter.parseAsync(input,{binary,animations:[clip],trsf:true,onlyVisible:false});
  const blob=binary?new Blob([result],{type:'model/gltf-binary'}):new Blob([JSON.stringify(result,null,2)],{type:'model/gltf+json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=filename; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000); return blob;
}
