import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
export class ThreeEngine{
  constructor(container){
    this.container=container;
    this.scene=new THREE.Scene(); this.scene.background=null; this.scene.fog=new THREE.Fog(0x14151a,9,24);
    const w=container.clientWidth||800,h=container.clientHeight||500,asp=w/h;
    this.persp=new THREE.PerspectiveCamera(45,asp,0.05,100); this.persp.position.set(2.2,1.6,3.2);
    this.ortho=new THREE.OrthographicCamera(-1.6*asp,1.6*asp,1.6,-1.6,0.05,100); this.ortho.position.copy(this.persp.position); this.ortho.zoom=110;
    this.camera=this.persp; this.orthoMode=false;
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}); this.renderer.setClearColor(0x000000,0); this.renderer.setPixelRatio(Math.min(devicePixelRatio,2)); this.renderer.setSize(w,h);
    this.renderer.shadowMap.enabled=true; this.renderer.shadowMap.type=THREE.PCFSoftShadowMap; this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement); this.controls.target.set(0,0.95,0); this.controls.enableDamping=true; this.controls.maxPolarAngle=Math.PI*0.55; this.controls.minDistance=0.4; this.controls.maxDistance=12;
    const grid=new THREE.GridHelper(8,32,0x3d4356,0x262a36); grid.position.y=0; this.scene.add(grid); this.grid=grid;
    const axes=new THREE.AxesHelper(1.4); axes.position.y=0.01; this.scene.add(axes); this.axes=axes;
    const ground=new THREE.Mesh(new THREE.CircleGeometry(3,48),new THREE.ShadowMaterial({opacity:0.35})); ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; this.scene.add(ground);
    this.key=new THREE.DirectionalLight(0xffffff,2.2); this.key.position.set(2.5,4,2); this.key.castShadow=true; this.key.shadow.mapSize.set(2048,2048); this.scene.add(this.key);
    this.fill=new THREE.DirectionalLight(0x9db8ff,0.7); this.fill.position.set(-3,2,-2); this.scene.add(this.fill);
    this.amb=new THREE.AmbientLight(0xffffff,0.55); this.scene.add(this.amb);
    this.hemi=new THREE.HemisphereLight(0xdfe8ff,0x23232c,0.5); this.scene.add(this.hemi);
    this.transform=new TransformControls(this.camera,this.renderer.domElement); this.transform.setSize(0.65); this.scene.add(this.transform);
    this.transform.addEventListener('dragging-changed',e=>{this.controls.enabled=!e.value;});
    this.skeletonHelper=null; this.pickMeshes=[]; this.boneNamesByMesh=new Map();
    this.resizeObserver=new ResizeObserver(()=>this.resize()); this.resizeObserver.observe(container);
    this.clock=new THREE.Clock();
  }
  resize(){ const w=this.container.clientWidth||2,h=this.container.clientHeight||2; this.persp.aspect=w/h; this.persp.updateProjectionMatrix(); const asp=w/h; this.ortho.left=-1.6*asp; this.ortho.right=1.6*asp; this.ortho.updateProjectionMatrix(); this.renderer.setSize(w,h); }
  setOrtho(on){ this.orthoMode=on; const old=this.camera; this.camera=on?this.ortho:this.persp; this.camera.position.copy(old.position); this.camera.quaternion.copy(old.quaternion); this.controls.object=this.camera; this.transform.camera=this.camera; if(on)this.ortho.zoom=Math.max(40,this.container.clientHeight*0.35); this.camera.updateProjectionMatrix(); }
  setWireframe(on){ this.scene.traverse(o=>{ if(o.isMesh&&o.material&&'wireframe' in o.material){ if(o.userData._pick) return; o.material.wireframe=on; } }); }
  attachSkeleton(root){ if(this.skeletonHelper){this.scene.remove(this.skeletonHelper); this.skeletonHelper.dispose?.();}
    this.skeletonHelper=new THREE.SkeletonHelper(root); this.skeletonHelper.material.depthTest=false; this.skeletonHelper.visible=false; this.scene.add(this.skeletonHelper);
    // pick spheres at each bone
    for(const m of this.pickMeshes){ m.parent?.remove(m); } this.pickMeshes=[]; this.boneNamesByMesh.clear();
    root.traverse(o=>{ if(o.isBone){ const s=new THREE.Mesh(new THREE.SphereGeometry(0.035,10,8),new THREE.MeshBasicMaterial({transparent:true,opacity:0.0,depthTest:false})); s.userData._pick=true; s.userData.boneName=o.name; s.renderOrder=999; o.add(s); this.pickMeshes.push(s); this.boneNamesByMesh.set(s,o.name);} });
  }
  setBoneVisibility(on){ if(this.skeletonHelper) this.skeletonHelper.visible=on; for(const m of this.pickMeshes){ m.material.opacity=on?0.85:0.0; m.material.color.set(on?0x7c6cff:0x000000); m.scale.setScalar(on?1:0.001);} }
  highlightBone(boneObj,on){ for(const m of this.pickMeshes){ if(m.userData.boneName===boneObj?.name){ m.material.opacity=on||this.skeletonHelper?.visible?0.95:0; m.material.color.set(on?0xffb454:0x7c6cff); m.scale.setScalar(on?1.7:1);} } }
  pickBone(ev){ const r=this.renderer.domElement.getBoundingClientRect(); const mouse=new THREE.Vector2(((ev.clientX-r.left)/r.width)*2-1,-((ev.clientY-r.top)/r.height)*2+1);
    const rc=new THREE.Raycaster(); rc.params.Points.threshold=0.05; rc.setFromCamera(mouse,this.camera);
    const hits=rc.intersectObjects(this.pickMeshes.filter(m=>m.material.opacity>0.01),false); if(hits.length) return hits[0].object.userData.boneName;
    // fallback: intersect meshes, walk up to bone
    const mh=rc.intersectObjects(this.scene.children,true).filter(h=>!h.object.userData._pick&&h.object.isMesh);
    for(const h of mh){ let o=h.object; while(o){ if(o.isBone) return o.name; o=o.parent; } }
    return null; }
  render(){ this.controls.update(); this.transform.update?.(); this.renderer.render(this.scene,this.camera); }
}
