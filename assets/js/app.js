import * as THREE from 'three';
import { ThreeEngine } from '../../engine/ThreeEngine.js';
import { buildDefaultCharacter, loadCharacterFile } from '../../engine/CharacterLoader.js';
import { SkeletonInspector, LOGICAL_BONES, normalizeBoneName } from '../../engine/SkeletonInspector.js';
import { PROCEDURAL, CATEGORIES } from '../../engine/ProceduralAnimations.js';
import { captureRest, ProceduralSource, ClipSource, ManualSource, BoneBlender } from '../../engine/BoneMasking.js';
import { ManualAnimator } from '../../engine/ManualAnimator.js';
import { exportCombinedGLB } from '../../engine/GLTFExporter.js';
import { estimateJoints, buildRig, fixBrokenMaterials, ALL_JOINTS } from '../../engine/AutoRigger.js';
import { rulerTicks } from '../../engine/Timeline.js';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const icons=()=>window.__icons&&window.__icons();
function toast(m){ const t=$('#toast'); t.textContent=m; t.classList.add('show'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),2600); }
async function api(url,opts={}){ const r=await fetch(url,{headers:{'Content-Type':'application/json'},...opts}); return r.json(); }
const uid=()=>Math.random().toString(36).slice(2,9);
const GUTTER=150;
const COLCAT={'Idle':'#5b63a8','Locomoção':'#6f5cf0','Corpo':'#2f8f9d','Braços':'#b0639e','Combate':'#c0564f','Pernas':'#a8792f','Interações':'#3f9e6e','Movimentos especiais':'#37b6c9','Importada':'#4a8cf0','Personalizadas':'#d19a2f','Manual':'#7a7f92'};
let hist=[], redoStack=[];
function setProjName(n){ projectName=n; const el=$('#projName'); if(el) el.value=n; }
function setSaved(t){ const el=$('#savedStatus'); if(el) el.textContent=t; }
function updateHistBtns(){ const u=$('#btnUndo'),r=$('#btnRedo'); if(u)u.disabled=!hist.length; if(r)r.disabled=!redoStack.length; }
function pushHistory(){ try{ hist.push(JSON.stringify(serializeState())); if(hist.length>60)hist.shift(); redoStack=[]; updateHistBtns(); }catch(e){} }
async function applySnap(json){ await loadState(JSON.parse(json)); }
function undoHist(){ if(!hist.length)return; redoStack.push(JSON.stringify(serializeState())); const s=hist.pop(); applySnap(s).then(updateHistBtns); }
function redoHist(){ if(!redoStack.length)return; hist.push(JSON.stringify(serializeState())); const s=redoStack.pop(); applySnap(s).then(updateHistBtns); }
function syncPlayBtn(){ const b=$('#btnPlay'); if(!b)return; b.innerHTML=`<i data-lucide="${playing?'pause':'play'}"></i>`; icons(); }
function togglePlay(){ playing=!playing; if(playing&&currentTime>=timelineDuration()) currentTime=0; syncPlayBtn(); }

// ---------- state ----------
const engine=new ThreeEngine($('#viewport'));
let characterRoot=null, charWrapper=null, charName='Personagem padrão', charUrl='';
let inspector=null, bones=new Map(), rest=null, blender=null;
let layers=[], selectedLayerId=null, selectedBone=null;
let checkedBones=new Set();
let currentTime=0, playing=true, playSpeed=1, loop=true, fpsUI=30;
let importedClips=[]; // {name, clip}
let customAnims=[]; // api rows
let audition=null;
let projectId=null, projectName='Sem título';
let manual=new ManualAnimator();
let manualSource=new ManualSource(manual.data, manual.duration);
let categoryFilter='Todas', animQuery='';
let gizmoTool='select', editRest=false;
let sourceRoot=null, builtRigGroup=null;
let rigMode=false, rigGroupEl=null, rigMarkers=new Map(), rigMeta=null, rigSelJoint=null;
const expanded=new Set();

const timelineDuration=()=>{ let d=2; for(const l of layers) d=Math.max(d,l.end||0); if($('#manualSolo')?.checked&&manual.data.bones&&Object.keys(manual.data.bones).length) d=Math.max(d,manual.duration); return d; };
const pps=()=>+$('#tlZoom').value;

// ---------- character ----------
function remapManualKeys(oldInspector,newInspector){
  if(!oldInspector||!newInspector) return;
  const bones2={};
  for(const [actual,bd] of Object.entries(manual.data.bones||{})){ const logical=oldInspector.actualToLogical[actual]; const target=logical?(newInspector.logicalToActual[logical]||actual):actual; bones2[target]=bd; }
  manual.data.bones=bones2; manualSource.data=manual.data;
}
async function setCharacter(loaded,label,url=''){
  const oldInspector=inspector;
  exitRigMode();
  if(charWrapper){ engine.scene.remove(charWrapper); }
  characterRoot=loaded.scene; sourceRoot=loaded.scene; builtRigGroup=null; charName=label; charUrl=url;
  fixBrokenMaterials(characterRoot);
  charWrapper=new THREE.Group(); charWrapper.add(characterRoot);
  // normalize height to ~1.8m
  try{ const box=new THREE.Box3().setFromObject(characterRoot); const size=new THREE.Vector3(); box.getSize(size); const h=size.y||1.8; const s=1.8/h; if(s>0.01&&Math.abs(s-1)>0.03){ charWrapper.scale.setScalar(s); } charWrapper.position.y=-box.min.y*s; }catch(e){}
  engine.scene.add(charWrapper);
  inspector=new SkeletonInspector(characterRoot);
  for(const n of inspector.bones.keys()) expanded.add(n);
  remapManualKeys(oldInspector,inspector);
  bones=inspector.bones; rest=captureRest(bones); blender=new BoneBlender(bones,rest);
  engine.attachSkeleton(characterRoot);
  if($('#tgBones').classList.contains('active')) engine.setBoneVisibility(true);
  importedClips=(loaded.animations||[]).map((c,i)=>({name:c.name||`Clip ${i+1}`,clip:c}));
  // rebuild layer sources against new rig/rest
  for(const l of layers){ l.source=buildSource(l); l.sourceDuration=l.source?.duration||l.sourceDuration; }
  const mapped=Object.keys(inspector.logicalToActual).length;
  $('#charInfo').textContent=`${label} · ${bones.size} ossos · ${importedClips.length} animações embutidas`;
  const ct=$('#charNameTitle'); if(ct) ct.textContent=label;
  $('#mapStatus').innerHTML=bones.size?`Mapeados <b>${mapped}/${LOGICAL_BONES.length}</b> ossos lógicos (Mixamo/Rigify/custom). ${mapped<8?'Use o mapeamento manual abaixo se a detecção automática falhou.':''}`:`<span style="color:#ffb454">Nenhum osso (Bone) encontrado — verifique se o modelo possui rig/esqueleto.</span>`;
  buildMappingSelects(); renderQuickChips(); renderHierarchy(); renderAnimLibrary(); refreshCheckedUI();
  applyPose(currentTime);
  if(!bones.size){ $('#mapStatus').innerHTML='<span style="color:#ffb454">Modelo sem esqueleto — modo Rigging ativado: arraste os marcadores às articulações e clique em “Criar esqueleto + skinning”.</span>'; try{ await maybeAutoRig(); }catch(e){ console.error('Rigging automático falhou',e); } }
}
function buildSource(l){
  const resolve=n=>bones.has(n)?n:(inspector.logicalToActual[normalizeBoneName(n)]||null);
  if(l.sourceType==='procedural'){ const def=PROCEDURAL.find(d=>d.id===l.sourceId); return def?new ProceduralSource(def,inspector.logicalToActual,rest):null; }
  if(l.sourceType==='clip'){ const ic=importedClips.find(c=>c.name===l.sourceId); return ic?new ClipSource(ic.clip,resolve,rest):null; }
  if(l.sourceType==='custom'){ return new ManualSource({...l.customData,bones:JSON.parse(JSON.stringify(l.customData?.bones||{}))},l.customData?.duration||2); }
  if(l.sourceType==='manual'){ manualSource.data=manual.data; manualSource.duration=manual.duration; return manualSource; }
  return null;
}
function buildMappingSelects(){
  const ml=$('#mapLogical'), ma=$('#mapActual');
  ml.innerHTML=LOGICAL_BONES.map(b=>`<option ${inspector.logicalToActual[b]?'':'disabled="disabled"'}>${b}</option>`).join('');
  ml.innerHTML=LOGICAL_BONES.map(b=>`<option value="${b}">${b}${inspector.logicalToActual[b]?' → '+inspector.logicalToActual[b]:''}</option>`).join('');
  ma.innerHTML=[...bones.keys()].map(b=>`<option>${b}</option>`).join('');
}

// ---------- rigging manual (modelo sem ossos, estilo Mixamo) ----------
function makeLabelSprite(text){
  const cv=document.createElement('canvas'); cv.width=256; cv.height=56; const g=cv.getContext('2d');
  g.fillStyle='rgba(20,20,26,0.85)'; g.beginPath(); g.roundRect(28,6,200,44,10); g.fill();
  g.fillStyle='#e9e9f1'; g.font='600 24px system-ui'; g.textAlign='center'; g.textBaseline='middle'; g.fillText(text,128,29);
  const tx=new THREE.CanvasTexture(cv); const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tx,depthTest:false,transparent:true}));
  sp.scale.set(0.34,0.075,1); sp.renderOrder=1001; return sp;
}
function exitRigMode(){
  if(rigGroupEl){ rigGroupEl.parent?.remove(rigGroupEl); rigGroupEl=null; }
  rigMarkers.clear(); rigMode=false; rigSelJoint=null;
  const p=$('#rigPanel'); if(p) p.hidden=true;
  if(engine.transform.object?.userData?.joint!==undefined && engine.transform.object?.userData?.isRigMarker) engine.transform.detach();
}
function selectRigJoint(n){
  rigSelJoint=n; const g=rigMarkers.get(n); if(!g) return;
  engine.transform.setMode('translate'); engine.transform.attach(g);
  const sel=$('#rigJointSel'); if(sel) sel.value=n;
  for(const [jn,gr] of rigMarkers){ const sph=gr.children[0]; if(sph?.material) sph.material.color.set(jn===n?0xffc65c:0x7c6cff); }
}
function enterRigMode(saved){
  if(!charWrapper||!sourceRoot) return;
  exitRigMode();
  charWrapper.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(sourceRoot); box.applyMatrix4(new THREE.Matrix4().copy(charWrapper.matrixWorld).invert());
  const est=estimateJoints(box); rigMeta=est;
  rigGroupEl=new THREE.Group(); rigGroupEl.name='RigMarkers'; charWrapper.add(rigGroupEl);
  const R=Math.max(0.02,est.height*0.02);
  for(const n of ALL_JOINTS){
    const p=(saved&&saved[n])?new THREE.Vector3(...saved[n]):est.joints[n].clone();
    const grp=new THREE.Group(); grp.position.copy(p); grp.userData={joint:n,isRigMarker:true};
    const sph=new THREE.Mesh(new THREE.SphereGeometry(R,14,10),new THREE.MeshBasicMaterial({color:0x7c6cff,depthTest:false,transparent:true,opacity:0.92}));
    sph.renderOrder=1000; sph.userData={joint:n,isRigMarker:true}; grp.add(sph);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(R*1.55,R*0.22,8,20),new THREE.MeshBasicMaterial({color:0xffffff,depthTest:false,transparent:true,opacity:0.55}));
    ring.renderOrder=999; ring.userData={joint:n,isRigMarker:true}; grp.add(ring);
    const lab=makeLabelSprite(n); lab.position.y=R*3.1; grp.add(lab);
    rigGroupEl.add(grp); rigMarkers.set(n,grp);
  }
  rigMode=true; playing=false; syncPlayBtn();
  const panel=$('#rigPanel'); if(panel) panel.hidden=false;
  const sel=$('#rigJointSel'); if(sel){ sel.innerHTML=ALL_JOINTS.map(n=>`<option>${n}</option>`).join(''); sel.onchange=()=>selectRigJoint(sel.value); }
  $('#rigProgress').textContent=saved?'Posições salvas carregadas — ajuste se necessário e crie o esqueleto.':'Arraste cada marcador até a articulação correspondente no modelo.';
  selectRigJoint('Hips');
  toast('Modo Rigging: arraste os marcadores roxos para as articulações.');
}
function rigJointsFromMarkers(){ const J={}; for(const [n,g] of rigMarkers) J[n]=g.position.clone(); return J; }
async function buildRigFromMarkers(){
  if(!rigMode) return;
  const joints=rigJointsFromMarkers();
  const arr={}; for(const [n,v] of Object.entries(joints)) arr[n]=v.toArray().map(x=>+x.toFixed(4));
  $('#rigProgress').textContent='Gerando esqueleto e pesos de skinning (pode levar alguns segundos em modelos densos)…';
  $('#btnBuildRig').disabled=true;
  try{
    if(builtRigGroup){ builtRigGroup.parent?.remove(builtRigGroup); builtRigGroup=null; }
    sourceRoot.visible=true;
    const toeMid=joints.LeftToeBase.clone().add(joints.RightToeBase).multiplyScalar(0.5), ankMid=joints.LeftFoot.clone().add(joints.RightFoot).multiplyScalar(0.5);
    const fwd=toeMid.sub(ankMid); const yaw=fwd.lengthSq()>1e-8?-Math.atan2(fwd.x,fwd.z):0;
    const rigGroup=await buildRig(sourceRoot,charWrapper,joints,{yaw,onProgress:f=>{ $('#rigProgress').textContent=`Calculando pesos por vértice… ${Math.round(f*100)}%`; }});
    builtRigGroup=rigGroup; characterRoot=rigGroup;
    exitRigMode();
    refreshAfterRig(rigGroup);
    // persist rig positions (server file + localStorage) for next loads
    try{ await api('api/characters.php?action=saverig',{method:'POST',body:JSON.stringify({name:charName,joints:arr})}); }catch(e){}
    try{ localStorage.setItem('ms-rig:'+charName,JSON.stringify(arr)); }catch(e){}
    toast('Esqueleto criado e mesh com skinning aplicado.');
  }catch(err){ console.error(err); toast('Erro ao criar esqueleto: '+err.message); }
  $('#btnBuildRig').disabled=false;
}
function refreshAfterRig(rigGroup){
  inspector=new SkeletonInspector(rigGroup); bones=inspector.bones; rest=captureRest(bones); blender=new BoneBlender(bones,rest);
  engine.attachSkeleton(rigGroup);
  for(const l of layers){ l.source=buildSource(l); l.sourceDuration=l.source?.duration||l.sourceDuration; }
  $('#mapStatus').innerHTML=`Esqueleto criado manualmente: <b>${bones.size} ossos</b> com skinning por proximidade aos segmentos.`;
  const ci=$('#charInfo'); if(ci) ci.textContent=`${charName} · ${bones.size} ossos (rig manual) · ${importedClips.length} animações embutidas`;
  for(const n of bones.keys()) expanded.add(n);
  buildMappingSelects(); renderQuickChips(); renderHierarchy(); renderAnimLibrary(); refreshCheckedUI();
  if(window.__applyDisp) window.__applyDisp();
  if(!layers.length) demoLayers();
  applyPose(currentTime);
}
async function maybeAutoRig(){
  const base=(charName||'model').replace(/\.[^.]+$/,'');
  let saved=null;
  try{ const j=await api(`api/characters.php?action=getrig&name=${encodeURIComponent(base)}`); saved=j.joints; }catch(e){}
  if(!saved){ try{ saved=JSON.parse(localStorage.getItem('ms-rig:'+charName)||'null'); }catch(e){} }
  enterRigMode(saved);
  if(saved){ await buildRigFromMarkers(); }
}
function pickRigMarker(ev){
  if(!rigMode||!rigGroupEl) return null;
  const r=engine.renderer.domElement.getBoundingClientRect();
  const mouse=new THREE.Vector2(((ev.clientX-r.left)/r.width)*2-1,-((ev.clientY-r.top)/r.height)*2+1);
  const rc=new THREE.Raycaster(); rc.setFromCamera(mouse,engine.camera);
  const hits=rc.intersectObjects(rigGroupEl.children,true);
  for(const h of hits){ let o=h.object; while(o){ if(o.userData?.joint) return o.userData.joint; o=o.parent; } }
  return null;
}
// ---------- render PNG ----------
function doRenderPNG(){
  const resW=+$('#renderRes').value||0, transparent=$('#renderTransparent').checked;
  const cw=engine.container.clientWidth||800, ch=engine.container.clientHeight||600, aspect=cw/ch;
  const tw=resW||Math.round(cw*devicePixelRatio), th=Math.max(1,Math.round(tw/aspect));
  const prevPR=engine.renderer.getPixelRatio(), prevBg=engine.scene.background;
  engine.renderer.setPixelRatio(1); engine.renderer.setSize(tw,th,false);
  engine.persp.aspect=aspect; engine.persp.updateProjectionMatrix();
  const asp=aspect; engine.ortho.left=-1.6*asp; engine.ortho.right=1.6*asp; engine.ortho.updateProjectionMatrix();
  engine.scene.background=transparent?null:new THREE.Color(0x14151a);
  engine.render();
  engine.renderer.domElement.toBlob(blob=>{
    engine.scene.background=prevBg; engine.renderer.setPixelRatio(prevPR); engine.resize();
    if(!blob) return toast('Falha ao gerar a imagem.');
    let name=($('#renderName').value||'render.png').trim(); if(!/\.png$/i.test(name)) name+='.png';
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    toast(`Render ${tw}×${th} exportado: ${name}`);
  },'image/png');
}

// ---------- pose ----------
function activeLayers(){
  if(audition) return [audition];
  let ls=layers;
  if(layers.some(l=>l.solo)) ls=layers.filter(l=>l.solo);
  if($('#manualMode').checked && $('#manualSolo').checked){
    const ml=layers.filter(l=>l.sourceType==='manual');
    if(ml.length) ls=ml; else if(Object.keys(manual.data.bones).length){ manualSource.data=manual.data; manualSource.duration=manual.duration; return [{id:'manual-eph',name:'Manual',sourceType:'manual',source:manualSource,sourceDuration:manual.duration,bones:[],weight:1,speed:1,offset:0,loop:true,start:0,end:Math.max(manual.duration,0.1),blendIn:0,blendOut:0,priority:999,enabled:true}]; }
  }
  return ls;
}
function applyPose(time){
  if(!blender||engine.transform.dragging||editRest) return;
  const selObj=selectedBone?bones.get(selectedBone):null;
  const frozen=($('#manualMode').checked&&selObj&&!playing)?{pos:selObj.position.clone(),quat:selObj.quaternion.clone(),scale:selObj.scale.clone()}:null;
  blender.apply(activeLayers(),time);
  if(frozen){ selObj.position.copy(frozen.pos); selObj.quaternion.copy(frozen.quat); selObj.scale.copy(frozen.scale); }
}

// ---------- hierarchy ----------
function renderQuickChips(){
  const regions=inspector.quickRegions();
  $('#quickChips').innerHTML=Object.keys(regions).map(n=>`<button class="chip" data-region="${n}">${n}</button>`).join('');
  $$('#quickChips .chip').forEach(c=>c.onclick=()=>{ checkedBones=new Set(inspector.quickRegions()[c.dataset.region]||[]); refreshCheckedUI(); toast(`Selecionados: ${checkedBones.size} ossos`); });
}
function refreshCheckedUI(){
  $('#selCount').textContent=`${checkedBones.size} ossos marcados`;
  $$('#bodyMap g').forEach(gr=>{ const bs=groupBones(gr.dataset.g); gr.classList.toggle('sel',bs.length>0&&bs.every(b=>checkedBones.has(b))); });
  $$('#boneTree .trow').forEach(row=>{ const n=row.dataset.bone; row.classList.toggle('checked',checkedBones.has(n)); const cb=row.querySelector('input[type=checkbox]'); if(cb) cb.checked=checkedBones.has(n); });
}
function renderHierarchy(){
  const tree=$('#boneTree'); tree.innerHTML=''; const q=($('#boneSearch').value||'').toLowerCase();
  const make=(name,depth)=>{
    const wrap=document.createElement('div'); wrap.className='tnode';
    const kids=inspector.children.get(name)||[];
    const row=document.createElement('div'); row.className='trow'+(selectedBone===name?' sel':''); row.dataset.bone=name; row.style.paddingLeft=(6+depth*16)+'px';
    row.innerHTML=`<span class="tw">${kids.length?(expanded.has(name)?'▾':'▸'):''}</span><input type="checkbox" ${checkedBones.has(name)?'checked':''}><span>${name}</span>${inspector.actualToLogical[name]?`<span class="cnt">${inspector.actualToLogical[name]}</span>`:''}`;
    if(q && !name.toLowerCase().includes(q)) row.style.opacity=.35;
    row.querySelector('input').onclick=e=>{ e.stopPropagation(); e.target.checked?checkedBones.add(name):checkedBones.delete(name); refreshCheckedUI(); };
    row.querySelector('.tw').onclick=e=>{ e.stopPropagation(); expanded.has(name)?expanded.delete(name):expanded.add(name); renderHierarchy(); };
    row.onclick=()=>selectBone(name,true);
    wrap.appendChild(row);
    const kc=document.createElement('div'); if(!expanded.has(name)&&!q) kc.style.display='none';
    for(const k of kids) kc.appendChild(make(k,depth+1));
    wrap.appendChild(kc); return wrap;
  };
  for(const r of inspector.roots){ expanded.add(r); tree.appendChild(make(r,0)); }
  refreshCheckedUI();
}
function selectBone(name,attachGizmo=false){
  if(selectedBone&&bones.get(selectedBone)) engine.highlightBone(bones.get(selectedBone),false);
  selectedBone=name; icons();
  const b=bones.get(name); if(!b) return;
  engine.highlightBone(b,true);
  if(gizmoTool!=='select'||editRest) engine.transform.attach(b); else engine.transform.detach();
  const logical=inspector.actualToLogical[name]||'—';
  const insp=$('#insp'); if(insp) insp.hidden=false;
  $('#vpSel').innerHTML=`<b>${name}</b> <span class="mute">${logical}</span><div class="hint" id="vpBoneTr"></div>`;
  updateBoneProps(); renderHierarchySelection();
}
function renderHierarchySelection(){ $$('#boneTree .trow').forEach(r=>r.classList.toggle('sel',r.dataset.bone===selectedBone)); }
function updateBoneProps(){
  if(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#boneInputs')) return;
  const el=$('#boneProps'); if(!selectedBone||!bones.get(selectedBone)){ el.textContent='Clique num osso no viewport ou na hierarquia.'; $('#boneInputs').innerHTML=''; const i2=$('#insp'); if(i2)i2.hidden=true; return; }
  const b=bones.get(selectedBone); const e=new THREE.Euler().setFromQuaternion(b.quaternion,'XYZ');
  const deg=r=>(r*180/Math.PI).toFixed(1)+'°';
  el.innerHTML=`<dl class="kv"><dt>Osso</dt><dd>${b.name}</dd><dt>Lógico</dt><dd>${inspector.actualToLogical[b.name]||'—'}</dd><dt>Pai</dt><dd>${inspector.parent.get(b.name)||'—'}</dd><dt>Modo</dt><dd>${editRest?'Editar esqueleto (rest)':'Pose'}</dd></dl>`;
  const tr=$('#vpBoneTr'); if(tr) tr.textContent=`${deg(e.x)} · ${deg(e.y)} · ${deg(e.z)}`;
  const ed=r=>(r*180/Math.PI).toFixed(1), f3=v=>v.toFixed(3);
  $('#boneInputs').innerHTML=`
   <div class="bone-in"><label>Posição</label>${['x','y','z'].map(a=>`<input data-tr="pos" data-ax="${a}" type="number" step="0.01" value="${f3(b.position[a])}">`).join('')}</div>
   <div class="bone-in"><label>Rotação°</label>${['x','y','z'].map(a=>`<input data-tr="rot" data-ax="${a}" type="number" step="1" value="${ed(e[a])}">`).join('')}</div>
   <div class="bone-in"><label>Escala</label>${['x','y','z'].map(a=>`<input data-tr="scl" data-ax="${a}" type="number" step="0.05" value="${f3(b.scale[a])}">`).join('')}</div>`;
  $('#boneInputs').querySelectorAll('input').forEach(inp=>{
    inp.onchange=()=>{
      const ax=inp.dataset.ax, v=parseFloat(inp.value); if(!isFinite(v)) return;
      if(inp.dataset.tr==='pos') b.position[ax]=v;
      if(inp.dataset.tr==='scl') b.scale[ax]=Math.max(0.001,v);
      if(inp.dataset.tr==='rot'){ const cur=new THREE.Euler().setFromQuaternion(b.quaternion,'XYZ'); cur[ax]=v*Math.PI/180; b.quaternion.setFromEuler(cur); }
      afterBoneTransform();
    };
  });
}
function afterBoneTransform(){
  const b=bones.get(selectedBone); if(!b) return;
  if(editRest){ /* rest recaptured on mode exit / drag end */ return; }
  if($('#autoKey')?.checked&&$('#manualMode').checked){ manual.captureBone(b,currentTime); manualSource.data=manual.data; ensureManualLayer(); renderKfList(); }
  updateBoneProps();
}
// ---------- viewport editor (ferramentas estilo Blender/Unreal) ----------
function setGizmoTool(tool){
  gizmoTool=tool;
  for(const [id,t] of [['#toolSelect','select'],['#toolMove','translate'],['#toolRotate','rotate'],['#toolScale','scale']]) $(id)?.classList.toggle('active',t===tool);
  $$('.gizmo-btn').forEach(b=>b.classList.toggle('active',b.dataset.gizmo===tool));
  if(tool==='select'){ engine.transform.detach(); }
  else{
    engine.transform.setMode(tool);
    $('#manualMode').checked=true; ensureManualLayer();
    if(selectedBone&&bones.get(selectedBone)) engine.transform.attach(bones.get(selectedBone));
    if(!editRest) applyPose(currentTime);
  }
}
function setArmMode(edit){
  editRest=edit; playing=false;
  const lbl=$('#vpModeLabel'); lbl.textContent=edit?'EDITAR ESQUELETO':'MODO POSE'; lbl.classList.toggle('edit',edit);
  $('#btnArmMode').classList.toggle('active',edit);
  engine.setBoneVisibility(true); $('#tgBones').classList.add('active');
  if(edit){ engine.transform.setMode('translate'); if(selectedBone&&bones.get(selectedBone)) engine.transform.attach(bones.get(selectedBone)); toast('Modo Editar Esqueleto: mova os ossos para alterar o rig (rest pose).'); }
  else{
    rest=captureRest(bones); blender=new BoneBlender(bones,rest);
    for(const l of layers) if(l.sourceType==='procedural') l.source=buildSource(l);
    if(gizmoTool!=='select'&&gizmoTool!=='translate') engine.transform.setMode(gizmoTool);
    applyPose(currentTime); toast('Rest pose recapturada. Voltando ao Modo Pose.');
  }
  updateBoneProps();
}
const _worldPos=new THREE.Vector3();
function frameTarget(obj3d){
  obj3d.getWorldPosition(_worldPos); const t=_worldPos.clone();
  engine.controls.target.copy(t);
  const dir=engine.camera.position.clone().sub(engine.controls.target).normalize();
  engine.camera.position.copy(t).add(dir.multiplyScalar(1.4));
  engine.controls.update();
}
function frameAll(){ const box=new THREE.Box3().setFromObject(charWrapper); const c=box.getCenter(new THREE.Vector3()); engine.controls.target.copy(c); engine.camera.position.set(c.x+2.0,c.y+0.6,c.z+2.6); engine.controls.update(); }
function setCamView(v){
  const t=new THREE.Vector3(0,0.95,0); const d=engine.orthoMode?4:3.4;
  const pos={front:[0,0.95,d],back:[0,0.95,-d],left:[-d,0.95,0],right:[d,0.95,0],top:[0.001,d+0.95,0.001],persp:[2.2,1.6,3.2]}[v]||[2.2,1.6,3.2];
  engine.camera.position.set(...pos); engine.controls.target.copy(t); engine.controls.update();
}
function setShading(mode){
  engine.setWireframe(mode==='wire');
  $('#tgWire').classList.toggle('active',mode==='wire');
  charWrapper?.traverse(o=>{ if(o.isMesh&&o.material&&!o.userData._pick){ if(o.userData._origOpacity===undefined) o.userData._origOpacity=Array.isArray(o.material)?1:(o.material.opacity??1); const mats=Array.isArray(o.material)?o.material:[o.material]; for(const m of mats){ if(mode==='xray'){ m.transparent=true; m.opacity=0.35; m.depthWrite=false; } else { m.transparent=false; m.opacity=o.userData._origOpacity??1; m.depthWrite=true; } m.needsUpdate=true; } } });
}

// ---------- animation library ----------
function allAnims(){
  const list=[];
  for(const d of PROCEDURAL) list.push({kind:'procedural',id:d.id,name:d.name,category:d.category,duration:d.duration,fps:d.fps,icon:d.icon||'person-standing'});
  for(const c of importedClips) list.push({kind:'clip',id:c.name,name:c.name,category:'Importada',duration:c.clip.duration||0,fps:30,icon:'file-video'});
  for(const c of customAnims) list.push({kind:'custom',id:c.id,name:c.name,category:c.category||'Personalizadas',duration:c.duration,fps:c.fps,icon:'pen-tool',data:c.data});
  return list;
}
function makeSourceForAnim(a){
  const tmp={sourceType:a.kind,sourceId:a.kind==='custom'?undefined:a.id,customData:a.data};
  if(a.kind==='custom'){ /* handled below */ }
  return tmp;
}
function renderAnimLibrary(){
  const cats=['Todas',...new Set(allAnims().map(a=>a.category))];
  $('#catChips').innerHTML=cats.map(c=>`<button class="chip ${categoryFilter===c?'active':''}" data-cat="${c}">${c}</button>`).join('');
  $$('#catChips .chip').forEach(ch=>ch.onclick=()=>{categoryFilter=ch.dataset.cat; renderAnimLibrary();});
  const list=allAnims().filter(a=>(categoryFilter==='Todas'||a.category===categoryFilter)&&a.name.toLowerCase().includes(animQuery));
  $('#animList').innerHTML=list.length?list.map(a=>`
   <div class="anim" draggable="true" data-key="${a.kind}:${a.id}" style="--c:${COLCAT[a.category]||'#7c6cff'}">
    <em></em><div><b>${a.name}</b><span class="mute">${a.category}, ${(+a.duration).toFixed(1).replace('.',',')}s</span></div>
    <button class="ghost" data-preview="${a.kind}:${a.id}" title="Prévia (corpo inteiro)"><i data-lucide="play"></i></button>
    <button data-add="${a.kind}:${a.id}" title="Inserir no cursor com ossos marcados">+</button></div>`).join(''):'<div class="mute" style="padding:12px">Nenhuma animação encontrada.</div>';
  icons();
  $$('#animList [data-add]').forEach(b=>b.onclick=()=>addLayerFromKey(b.dataset.add));
  $$('#animList [data-preview]').forEach(b=>{
    b.onclick=()=>togglePreview(b.dataset.preview);
    b.onpointerenter=()=>{ if(!audition) togglePreview(b.dataset.preview); };
    b.onpointerleave=()=>{ if(audition) togglePreview(b.dataset.preview); };
  });
  $$('#animList .anim').forEach(el=>{
    el.ondblclick=()=>addLayerFromKey(el.dataset.key);
    el.ondragstart=ev=>{ ev.dataTransfer.setData('text/plain',el.dataset.key); ev.dataTransfer.effectAllowed='copy'; };
  });
}
function sourceFromKey(key){
  const [kind,...parts]=key.split(':'); const id=parts.join(':');
  if(kind==='procedural'){ const def=PROCEDURAL.find(d=>d.id===id); return {sourceType:'procedural',sourceId:id,cat:def.category,source:new ProceduralSource(def,inspector.logicalToActual,rest),sourceDuration:def.duration,name:def.name}; }
  if(kind==='clip'){ const ic=importedClips.find(c=>c.name===id); const resolve=n=>bones.has(n)?n:(inspector.logicalToActual[normalizeBoneName(n)]||null); return {sourceType:'clip',sourceId:id,cat:'Importada',source:new ClipSource(ic.clip,resolve,rest),sourceDuration:ic.clip.duration,name:ic.name}; }
  const c=customAnims.find(x=>String(x.id)===id); return {sourceType:'custom',sourceId:c?.id,cat:c?.category||'Personalizadas',customData:c?.data||{},source:new ManualSource(c?.data||{bones:{}},c?.data?.duration||c?.duration||2),sourceDuration:c?.data?.duration||c?.duration||2,name:c?.name||'Personalizada'};
}
function togglePreview(key){
  if(audition){ audition=null; toast('Prévia encerrada'); }
  else{ const s=sourceFromKey(key); audition={id:'aud',name:s.name,source:s.source,sourceDuration:s.sourceDuration,bones:[],weight:1,speed:1,offset:0,loop:true,start:0,end:s.sourceDuration||2,blendIn:0,blendOut:0,priority:999,enabled:true}; toast(`Prévia: ${s.name} (corpo inteiro)`); currentTime=0; }
  renderAnimLibrary();
}
function addLayerFromKey(key,preset={}){
  if(!preset.noHist) pushHistory();
  const s=sourceFromKey(key);
  const useBones=preset.bones||(checkedBones.size?[...checkedBones]:[...bones.keys()]);
  const start=preset.start??currentTime, dur=s.sourceDuration||2;
  const layer={id:uid(),name:preset.name||s.name,sourceType:s.sourceType,sourceId:s.sourceId,customData:s.customData,category:preset.category||s.cat,color:preset.color||COLCAT[preset.category||s.cat]||'#7c6cff',source:s.source,sourceDuration:dur,
    bones:[...useBones],boneWeights:preset.boneWeights||{},weight:preset.weight??1,speed:preset.speed||1,offset:preset.offset||0,loop:preset.loop!==false,solo:false,
    start,end:preset.end??(start+dur),blendIn:preset.blendIn||0,blendOut:preset.blendOut||0,priority:preset.priority??layers.length,enabled:true};
  layers.push(layer); selectedLayerId=layer.id;
  renderLayers(); renderTimeline(); toast(`Camada “${layer.name}” aplicada a ${layer.bones.length} ossos`);
  return layer;
}

// ---------- layers ----------
function renderLayers(){
  const wrap=$('#layersList');
  if(!layers.length){ wrap.innerHTML='<div class="hint" style="margin-bottom:8px">Nenhuma camada. Adicione pela biblioteca (+).</div>'; icons(); return; }
  wrap.innerHTML=layers.map((l,i)=>`
  <div class="layer ${l.id===selectedLayerId?'sel':''}" data-layer="${l.id}">
    <div class="layer-head"><label class="switch"><input type="checkbox" data-f="enabled" ${l.enabled!==false?'checked':''}><i></i></label>
    <input type="text" data-f="name" value="${String(l.name).replace(/"/g,'&quot;')}"><span class="hint">#${i+1}</span>
    <button class="icon" data-act="dup" title="Duplicar"><i data-lucide="copy"></i></button><button class="icon" data-act="del" title="Remover"><i data-lucide="trash-2"></i></button></div>
    <div class="hint" style="margin-top:4px">${l.sourceType} · ${l.bones.length} ossos · duração ${(l.sourceDuration||0).toFixed(1)}s</div>
    ${sliderRow(l,'weight','Influência',0,1,0.01,'%')}${sliderRow(l,'speed','Velocidade',0.1,2.5,0.05,'×')}
    ${numRow(l,'offset','Offset (s)',0.05)}${numRow(l,'start','Início (s)',0.05)}${numRow(l,'end','Fim (s)',0.05)}
    ${numRow(l,'blendIn','Blend In (s)',0.05)}${numRow(l,'blendOut','Blend Out (s)',0.05)}
    <div class="row"><label>Prioridade</label><input type="number" data-f="priority" value="${l.priority}" style="width:64px">
      <label style="width:auto">Loop</label><label class="switch"><input type="checkbox" data-f="loop" ${l.loop!==false?'checked':''}><i></i></label></div>
    <div class="row"><label>Região</label><select data-region style="flex:1"><option value="">— aplicar região —</option>${Object.keys(inspector.quickRegions()).map(r=>`<option>${r}</option>`).join('')}</select></div>
    <div class="row"><button data-act="selbones"><i data-lucide="scan"></i>Usar ossos marcados (${checkedBones.size})</button></div>
    ${selectedBone&&l.bones.includes(selectedBone)?`<div class="row"><label>Peso do osso</label><input type="range" data-boneweight min="0" max="1" step="0.05" value="${l.boneWeights?.[selectedBone]??1}" style="flex:1"><span class="val">${Math.round(((l.boneWeights?.[selectedBone]??1)*100))}%</span></div>`:''}
  </div>`).join('');
  icons();
  wrap.querySelectorAll('.layer').forEach(card=>{
    const l=layers.find(x=>x.id===card.dataset.layer); if(!l) return;
    card.addEventListener('click',e=>{ if(e.target.closest('button,input,select'))return; selectedLayerId=l.id; renderLayers(); renderTimeline(); });
    card.querySelectorAll('[data-f]').forEach(inp=>{
      inp.onchange=()=>{ const f=inp.dataset.f;
        if(f==='enabled'||f==='loop') l[f]=inp.checked; else if(f==='name') l[f]=inp.value; else if(f==='priority') l[f]=+inp.value; else l[f]=+inp.value;
        if(f==='start') l.start=Math.max(0,Math.min(l.start,l.end-0.1)); if(f==='end') l.end=Math.max(l.start+0.1,+inp.value);
        renderTimeline(); };
      if(inp.type==='range') inp.oninput=()=>{ l[inp.dataset.f]=+inp.value; const v=card.querySelector(`[data-val="${inp.dataset.f}"]`); if(v) v.textContent=inp.dataset.f==='weight'?Math.round(inp.value*100)+'%':(+inp.value).toFixed(2)+'×'; renderTimeline(); };
    });
    const bw=card.querySelector('[data-boneweight]'); if(bw) bw.oninput=()=>{ l.boneWeights=l.boneWeights||{}; l.boneWeights[selectedBone]=+bw.value; bw.nextElementSibling.textContent=Math.round(bw.value*100)+'%'; };
    const reg=card.querySelector('[data-region]'); if(reg) reg.onchange=()=>{ if(reg.value){ pushHistory(); l.bones=inspector.quickRegions()[reg.value]||[]; renderLayers(); renderTimeline(); toast(`Região ${reg.value}: ${l.bones.length} ossos`);} };
    card.querySelector('[data-act="selbones"]').onclick=()=>{ if(checkedBones.size){ pushHistory(); l.bones=[...checkedBones]; renderLayers(); renderTimeline(); toast(`${l.bones.length} ossos aplicados à camada`);} else toast('Marque ossos na hierarquia primeiro.'); };
    card.querySelector('[data-act="dup"]').onclick=()=>{ pushHistory(); const c={...l,id:uid(),name:l.name+' cópia',bones:[...l.bones],boneWeights:{...(l.boneWeights||{})},start:l.start+0.5,end:l.end+0.5,priority:(l.priority||0)+1}; layers.push(c); selectedLayerId=c.id; renderLayers(); renderTimeline(); };
    card.querySelector('[data-act="del"]').onclick=()=>{ pushHistory(); layers=layers.filter(x=>x.id!==l.id); if(selectedLayerId===l.id)selectedLayerId=null; renderLayers(); renderTimeline(); };
  });
}
function sliderRow(l,f,label,min,max,step,unit){ const v=f==='weight'?Math.round((l[f]??1)*100)+'%':((l[f]??1).toFixed(2)+'×'); return `<div class="row"><label>${label}</label><input type="range" data-f="${f}" min="${min}" max="${max}" step="${step}" value="${l[f]??1}" style="flex:1"><span class="val" data-val="${f}">${v}</span></div>`; }
function numRow(l,f,label,step){ return `<div class="row"><label>${label}</label><input type="number" data-f="${f}" value="${l[f]??0}" step="${step}" min="0" style="flex:1"></div>`; }

// ---------- timeline ----------
function renderTimeline(){
  const dur=timelineDuration(), laneW=Math.max(dur*pps()+80,($('#tlScroll').clientWidth||900)-GUTTER), w=laneW+GUTTER;
  const inner=$('#tlInner'); inner.style.width=w+'px';
  const ruler=$('#tlRuler'); ruler.innerHTML='';
  const {ticks}=rulerTicks(dur,laneW);
  for(const t of ticks){ const s=document.createElement('span'); s.style.left=(t*pps())+'px'; s.textContent=t.toFixed(1).replace('.',',')+'s'; ruler.appendChild(s); }
  const tracks=$('#tlTracks'); tracks.innerHTML='';
  if(!layers.length){ tracks.innerHTML='<div class="mute" style="padding:22px;text-align:center;margin-left:150px">Linha do tempo vazia. Arraste uma animação da biblioteca para cá ou clique em +.</div>'; }
  for(const l of layers){
    const tr=document.createElement('div'); tr.className='tl-track'; tr.dataset.layer=l.id;
    const th=document.createElement('div'); th.className='th';
    th.innerHTML=`<span title="${String(l.name).replace(/"/g,'&quot;')}">${l.name}</span><button class="${l.enabled===false?'on':''}" data-th="mute" title="Silenciar faixa">M</button><button class="${l.solo?'on':''}" data-th="solo" title="Solo">S</button><button class="ghost" data-th="del" title="Excluir faixa">✕</button>`;
    th.querySelector('[data-th="mute"]').onclick=e=>{ e.stopPropagation(); l.enabled=l.enabled===false?true:false; renderTimeline(); renderLayers(); applyPose(currentTime); };
    th.querySelector('[data-th="solo"]').onclick=e=>{ e.stopPropagation(); l.solo=!l.solo; renderTimeline(); applyPose(currentTime); };
    th.querySelector('[data-th="del"]').onclick=e=>{ e.stopPropagation(); pushHistory(); layers=layers.filter(x=>x.id!==l.id); if(selectedLayerId===l.id)selectedLayerId=null; renderLayers(); renderTimeline(); applyPose(currentTime); };
    th.onclick=()=>{ selectedLayerId=l.id; renderLayers(); renderTimeline(); };
    tr.appendChild(th);
    const lane=document.createElement('div'); lane.className='tl-lane';
    const clip=document.createElement('div'); clip.className='tl-clip'+(l.id===selectedLayerId?' sel':'')+(l.enabled===false?' disabled':''); clip.dataset.layer=l.id;
    clip.style.left=(l.start*pps())+'px'; clip.style.width=Math.max(18,(l.end-l.start)*pps())+'px'; clip.style.setProperty('--c',l.color||COLCAT[l.category]||'#7c6cff');
    clip.innerHTML=`<span class="h hl"></span>${l.name}<span class="h hr"></span>`;
    lane.appendChild(clip); tr.appendChild(lane);
    tracks.appendChild(tr);
  }
  bindClipDrag(); updatePlayhead(); updateClipBtns();
}
function updateClipBtns(){ const has=layers.some(l=>l.id===selectedLayerId); for(const id of ['#btnSplit','#btnDupClip','#btnDelClip']){ const el=$(id); if(el) el.disabled=!has; } }
function updatePlayhead(){ const ph=$('#playhead'); ph.style.left=(GUTTER+currentTime*pps())+'px'; }
function bindClipDrag(){
  $$('#tlTracks .tl-clip').forEach(clip=>{
    clip.onpointerdown=e=>{
      const l=layers.find(x=>x.id===clip.dataset.layer); if(!l) return;
      selectedLayerId=l.id; e.preventDefault(); clip.setPointerCapture(e.pointerId);
      const mode=e.target.classList.contains('hl')?'left':e.target.classList.contains('hr')?'right':'move';
      const x0=e.clientX, s0=l.start, e0=l.end, snapBefore=JSON.stringify(serializeState()); let moved=false;
      const move=ev=>{ const dt=(ev.clientX-x0)/pps(); if(Math.abs(ev.clientX-x0)>2)moved=true;
        if(mode==='move'){ const len=e0-s0; l.start=Math.max(0,s0+dt); l.end=l.start+len; }
        if(mode==='left'){ l.start=Math.max(0,Math.min(e0-0.1,s0+dt)); }
        if(mode==='right'){ l.end=Math.max(l.start+0.1,e0+dt); }
        clip.style.left=(l.start*pps())+'px'; clip.style.width=Math.max(18,(l.end-l.start)*pps())+'px'; updatePlayhead(); };
      const up=()=>{ clip.removeEventListener('pointermove',move); clip.removeEventListener('pointerup',up); if(moved){ hist.push(snapBefore); if(hist.length>60)hist.shift(); redoStack=[]; updateHistBtns(); } renderLayers(); renderTimeline(); };
      clip.addEventListener('pointermove',move); clip.addEventListener('pointerup',up);
    };
  });
}
$('#tlRuler').addEventListener('pointerdown',e=>{ const rEl=e.currentTarget; const seek=ev=>{ const r=rEl.getBoundingClientRect(); currentTime=Math.max(0,Math.min(timelineDuration(),(ev.clientX-r.left)/pps())); updatePlayhead(); applyPose(currentTime); }; seek(e); const up=()=>{removeEventListener('pointermove',seek);removeEventListener('pointerup',up);}; addEventListener('pointermove',seek); addEventListener('pointerup',up); });

// ---------- manual ----------
function renderKfList(){
  const el=$('#kfList'); const keys=manual.allKeys();
  el.innerHTML=keys.length?keys.map(k=>`<div class="kf-item"><i data-lucide="key-round"></i><span style="flex:1">${k.bone}</span><span>${k.t.toFixed(2)}s</span><button class="icon" data-seek="${k.t}"><i data-lucide="play"></i></button><button class="icon" data-delkf="${k.bone}" data-t="${k.t}"><i data-lucide="x"></i></button></div>`).join(''):'<div class="hint" style="padding:4px">Sem keyframes. Selecione um osso, mova com o gizmo e clique em “Inserir key”.</div>';
  icons();
  el.querySelectorAll('[data-seek]').forEach(b=>b.onclick=()=>{ currentTime=+b.dataset.seek; applyPose(currentTime); updatePlayhead(); });
  el.querySelectorAll('[data-delkf]').forEach(b=>b.onclick=()=>{ manual.deleteKeyAt(b.dataset.delkf,+b.dataset.t); manualSource.data=manual.data; renderKfList(); applyPose(currentTime); });
}
function ensureManualLayer(){
  let l=layers.find(x=>x.sourceType==='manual');
  if(!l){ l={id:uid(),name:'Animação manual',sourceType:'manual',sourceId:'manual',source:manualSource,sourceDuration:manual.duration,bones:[...bones.keys()],boneWeights:{},weight:1,speed:1,offset:0,loop:true,start:0,end:manual.duration,blendIn:0,blendOut:0,priority:999,enabled:true}; layers.push(l); }
  l.source=manualSource; l.sourceDuration=manual.duration; if(l.end<manual.duration) l.end=manual.duration;
  return l;
}

// ---------- transport / loop ----------
const clock=new THREE.Clock();
function tick(){
  requestAnimationFrame(tick);
  const dt=Math.min(clock.getDelta(),0.05);
  if(playing&&!engine.transform.dragging){ currentTime+=dt*playSpeed;
    const dur=timelineDuration();
    if(currentTime>=dur){ if(loop) currentTime=0; else { currentTime=dur; playing=false; } } }
  applyPose(currentTime);
  { const s=`${currentTime.toFixed(2)} <span class="mute">/ ${timelineDuration().toFixed(2)}s · q${Math.floor(currentTime*fpsUI)}</span>`; const el=$('#timeLabel'); if(el&&el._s!==s){ el.innerHTML=s; el._s=s; } }
  updatePlayhead();
  if(selectedBone&&(performance.now()%4<1)) updateBoneProps();
  engine.render();
}

// ---------- project serialize ----------
function serializeState(){
  return {name:projectName,character:charName,characterUrl:charUrl,
    layers:layers.map(l=>({id:l.id,name:l.name,sourceType:l.sourceType,sourceId:l.sourceId,category:l.category,color:l.color,solo:!!l.solo,customData:l.sourceType==='custom'?l.customData:undefined,bones:l.bones,boneWeights:l.boneWeights,weight:l.weight,speed:l.speed,offset:l.offset,loop:l.loop,start:l.start,end:l.end,blendIn:l.blendIn,blendOut:l.blendOut,priority:l.priority,enabled:l.enabled,sourceDuration:l.sourceDuration})),
    manual:manual.toJSON(),checkedBones:[...checkedBones],fps:fpsUI,logicalMap:inspector?.logicalToActual||{},time:currentTime};
}
async function loadState(st){
  if(!st) return;
  setProjName(st.name||'Sem título'); setSaved('Projeto carregado');
  manual.fromJSON(st.manual); manualSource.data=manual.data; manualSource.duration=manual.duration; $('#manualDur').value=manual.duration; $('#manualInterp').value=manual.interp;
  fpsUI=st.fps||30; $('#fpsInput').value=fpsUI;
  if(st.characterUrl&&st.characterUrl!==charUrl){ try{ const loaded=await loadCharacterFile(st.characterUrl,false); await setCharacter(loaded,st.character,st.characterUrl);}catch(e){ toast('Personagem salvo não pôde ser recarregado (arquivo local). Rig padrão usado.'); } }
  else if(st.logicalMap){ for(const [k,v] of Object.entries(st.logicalMap)){ inspector.logicalToActual[k]=v; inspector.actualToLogical[v]=k; } }
  layers=[];
  for(const sl of (st.layers||[])){
    let src=null;
    if(sl.sourceType==='procedural'){ const def=PROCEDURAL.find(d=>d.id===sl.sourceId); src=def?new ProceduralSource(def,inspector.logicalToActual,rest):null; }
    else if(sl.sourceType==='clip'){ const ic=importedClips.find(c=>c.name===sl.sourceId); if(ic){ const resolve=n=>bones.has(n)?n:(inspector.logicalToActual[normalizeBoneName(n)]||null); src=new ClipSource(ic.clip,resolve,rest);} }
    else if(sl.sourceType==='custom'){ src=new ManualSource(sl.customData||{bones:{}},sl.customData?.duration||2); }
    else if(sl.sourceType==='manual'){ src=manualSource; }
    if(src) layers.push({...sl,source:src,sourceDuration:src.duration||sl.sourceDuration});
    else toast(`Camada ${sl.name} ignorada (fonte indisponível neste rig).`);
  }
  checkedBones=new Set((st.checkedBones||[]).filter(b=>bones.has(b)));
  currentTime=st.time||0; selectedLayerId=layers[0]?.id||null;
  buildMappingSelects(); renderHierarchy(); renderLayers(); renderTimeline(); renderKfList(); refreshCheckedUI();
}

// ---------- clipes da timeline (transport) ----------
function selLayer(){ return layers.find(l=>l.id===selectedLayerId); }
function splitClip(){ const l=selLayer(); if(!l) return toast('Selecione um clipe na timeline.'); if(currentTime<=l.start+0.05||currentTime>=l.end-0.05) return toast('Posicione o cursor dentro do clipe selecionado.'); pushHistory(); const t=+currentTime.toFixed(2); const second={...l,id:uid(),name:l.name+' (2)',bones:[...l.bones],boneWeights:{...(l.boneWeights||{})},start:t,offset:(l.offset||0)+(t-l.start)*(l.speed||1)}; l.end=t; layers.push(second); selectedLayerId=second.id; renderLayers(); renderTimeline(); applyPose(currentTime); toast('Clipe dividido no cursor.'); }
function dupClip(){ const l=selLayer(); if(!l) return toast('Selecione um clipe na timeline.'); pushHistory(); const c={...l,id:uid(),name:l.name+' cópia',bones:[...l.bones],boneWeights:{...(l.boneWeights||{})},start:l.end,end:l.end+(l.end-l.start),priority:(l.priority||0)+1}; layers.push(c); selectedLayerId=c.id; renderLayers(); renderTimeline(); }
function delClip(){ const l=selLayer(); if(!l) return toast('Selecione um clipe na timeline.'); pushHistory(); layers=layers.filter(x=>x.id!==l.id); selectedLayerId=layers[0]?.id||null; renderLayers(); renderTimeline(); applyPose(currentTime); }
// ---------- mapa do corpo ----------
function groupBones(g){ if(!inspector) return []; const R=inspector.quickRegions(), E=n=>inspector.exact(n);
  return {head:E(['Neck','Head']),torso:E(['Hips','Spine','Spine1','Spine2']),armL:R['Braço esquerdo'],armR:R['Braço direito'],handL:E(['LeftHand']),handR:E(['RightHand']),legL:R['Perna esquerda'],legR:R['Perna direita'],footL:E(['LeftFoot','LeftToeBase']),footR:E(['RightFoot','RightToeBase'])}[g]||[]; }
// ---------- paleta de comandos (Ctrl+K) ----------
function paletteCmds(){
  const acts=[['Reproduzir ou pausar',()=>togglePlay(),'Espaço'],['Parar e voltar ao início',()=>$('#btnStop').click(),''],['Salvar projeto',()=>$('#btnSave').click(),'Ctrl S'],['Exportar GLB/GLTF',()=>$('#btnExport').click(),''],['Importar personagem',()=>$('#btnImportChar').click(),''],['Vista de frente',()=>setCamView('front'),''],['Vista de lado',()=>setCamView('left'),''],['Vista de topo',()=>setCamView('top'),''],['Enquadrar personagem',()=>frameAll(),'F'],['Selecionar corpo inteiro',()=>{checkedBones=new Set(bones.keys()); refreshCheckedUI();},''],['Modo Pose / Editar esqueleto',()=>setArmMode(!editRest),''],['Inserir keyframe manual',()=>$('#btnKey').click(),'']];
  return [...acts,...allAnims().map(a=>[`Inserir animação: ${a.name}`,()=>addLayerFromKey(a.kind+':'+a.id),''] )];
}
function renderCmdList(){ const q=($('#cmdq').value||'').toLowerCase(), box=$('#cmdl'); box.innerHTML=''; paletteCmds().filter(c=>c[0].toLowerCase().includes(q)).slice(0,40).forEach(([n,f,k])=>{ const b=document.createElement('button'); b.className='ghost'; b.innerHTML=`<span>${n}</span>${k?`<kbd>${k}</kbd>`:''}`; b.onclick=()=>{ $('#cmdDialog').close(); f(); }; box.appendChild(b); }); }
function openPalette(){ $('#cmdq').value=''; renderCmdList(); $('#cmdDialog').showModal(); setTimeout(()=>$('#cmdq').focus(),30); }

// ---------- events ----------
function bind(){
  $('#btnPlay').onclick=()=>togglePlay();
  $('#btnPause').onclick=()=>{playing=false; syncPlayBtn();};
  $('#btnStop').onclick=()=>{playing=false; currentTime=0; syncPlayBtn(); applyPose(0);};
  $('#btnLoop').onclick=e=>{loop=!loop; e.currentTarget.classList.toggle('active',loop);};
  $('#playSpeed').onchange=e=>playSpeed=+e.target.value;
  $('#fpsInput').onchange=e=>{fpsUI=+e.target.value||30;};
  $('#tlZoom').oninput=()=>renderTimeline();
  $('#btnSplit').onclick=splitClip; $('#btnDupClip').onclick=dupClip; $('#btnDelClip').onclick=delClip;
  $('#btnUndo').onclick=undoHist; $('#btnRedo').onclick=redoHist;
  $('#projName').onchange=e=>{ projectName=e.target.value||'Sem título'; setSaved('Nome alterado — salve o projeto'); };
  // viewport floats (protótipo): painéis, vistas, exibição
  $('#btnToggleL').onclick=()=>$('#app').classList.toggle('noL');
  $('#btnToggleR').onclick=()=>$('#app').classList.toggle('noR');
  $('#btnCloseHint').onclick=()=>$('#hint').remove();
  $$('#views [data-v]').forEach(b=>b.onclick=()=>{ const m={front:'front',side:'left',top:'top','3q':'persp'}[b.dataset.v]; setCamView(m); $$('#views [data-v]').forEach(x=>x.classList.toggle('on',x===b)); });
  $('#btnRecenterV').onclick=()=>frameAll();
  $('#dispbtn').onclick=e=>{ e.stopPropagation(); $('#dispmenu').hidden=!$('#dispmenu').hidden; };
  document.addEventListener('pointerdown',e=>{ if(!e.target.closest('#dispmenu,#dispbtn')){ const d=$('#dispmenu'); if(d) d.hidden=true; } });
  function applyDisp(){
    const bonesOn=$('#dispBones')?.checked!==false;
    engine.setBoneVisibility(bonesOn); $('#tgBones')?.classList.toggle('active',bonesOn);
    const meshOn=$('#dispMesh')?.checked!==false;
    charWrapper?.traverse(o=>{ if(o.isMesh&&!o.userData._pick) o.visible=meshOn; });
    const wire=$('#dispWire')?.checked; engine.setWireframe(!!wire); $('#tgWire')?.classList.toggle('active',!!wire);
    if(engine.grid) engine.grid.visible=$('#dispGrid')?.checked!==false;
    if(engine.axes) engine.axes.visible=$('#dispAxes')?.checked!==false;
    const ortho=$('#dispOrtho')?.checked; engine.setOrtho(!!ortho); $('#tgOrtho')?.classList.toggle('active',!!ortho);
  }
  window.__applyDisp=applyDisp;
  for(const id of ['#dispBones','#dispMesh','#dispWire','#dispGrid','#dispAxes','#dispOrtho']) $(id).onchange=applyDisp;
  $('#tgBones').onclick=()=>{ const c=$('#dispBones'); c.checked=!c.checked; applyDisp(); };
  $('#tgWire').onclick=()=>{ const c=$('#dispWire'); c.checked=!c.checked; applyDisp(); };
  $('#tgOrtho').onclick=()=>{ const c=$('#dispOrtho'); c.checked=!c.checked; applyDisp(); };
  $('#btnResetCam').onclick=()=>frameAll();
  // viewport editor tools
  $('#toolSelect').onclick=()=>setGizmoTool('select');
  $('#toolMove').onclick=()=>setGizmoTool('translate');
  $('#toolRotate').onclick=()=>setGizmoTool('rotate');
  $('#toolScale').onclick=()=>setGizmoTool('scale');
  $('#btnArmMode').onclick=()=>setArmMode(!editRest);
  $('#btnFrameBone').onclick=()=>selectedBone&&bones.get(selectedBone)&&frameTarget(bones.get(selectedBone));
  $('#btnFrameAll').onclick=()=>frameAll();
  // grip da timeline
  $('#tlGrip').onpointerdown=e=>{ const h=$('#timelineWrap').offsetHeight, y0=e.clientY; const mv=ev=>{ const v=Math.max(120,Math.min(innerHeight*0.6,h+(y0-ev.clientY))); document.documentElement.style.setProperty('--tl',v+'px'); }; const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up); renderTimeline();}; addEventListener('pointermove',mv); addEventListener('pointerup',up); };
  // abas dos painéis
  $$('[data-ltab]').forEach(b=>b.onclick=()=>{ $$('[data-ltab]').forEach(x=>x.classList.toggle('on',x===b)); $('#p-bones').hidden=b.dataset.ltab!=='p-bones'; $('#p-char').hidden=b.dataset.ltab!=='p-char'; });
  $$('[data-rtab]').forEach(b=>b.onclick=()=>{ $$('[data-rtab]').forEach(x=>x.classList.toggle('on',x===b)); for(const id of ['paneLib','paneLayers','paneManual']) $('#'+id).hidden=id!==b.dataset.rtab; });
  // arrastar animação -> timeline
  const tlS=$('#tlScroll');
  tlS.ondragover=e=>e.preventDefault();
  tlS.ondrop=e=>{ e.preventDefault(); const key=e.dataTransfer.getData('text/plain'); if(!key||!allAnims().some(a=>a.kind+':'+a.id===key)) return; const r=$('#tlRuler').getBoundingClientRect(); const t=Math.max(0,(e.clientX-r.left)/pps()); addLayerFromKey(key,{start:+t.toFixed(2)}); currentTime=t; applyPose(currentTime); };
  engine.transform.addEventListener('dragging-changed',e=>{
    if(rigMode) return;
    if(e.value) return;
    if(editRest){ rest=captureRest(bones); updateBoneProps(); return; }
    if($('#autoKey').checked&&$('#manualMode').checked&&selectedBone&&bones.get(selectedBone)){ manual.captureBone(bones.get(selectedBone),currentTime); manualSource.data=manual.data; ensureManualLayer(); renderKfList(); updateBoneProps(); renderTimeline(); }
  });
  window.addEventListener('keydown',e=>{
    const mod=e.ctrlKey||e.metaKey, k=(e.key||'').toLowerCase();
    if(mod&&k==='k'){ e.preventDefault(); const d=$('#cmdDialog'); d.open?d.close():openPalette(); return; }
    const tag=(e.target.tagName||'').toLowerCase(); if(tag==='input'||tag==='select'||tag==='textarea') return;
    if(mod){ if(k==='z'&&!e.shiftKey){ e.preventDefault(); undoHist(); } else if((k==='z'&&e.shiftKey)||k==='y'){ e.preventDefault(); redoHist(); } else if(k==='s'){ e.preventDefault(); $('#btnSave').click(); } return; }
    if(e.code==='Space'){ e.preventDefault(); togglePlay(); }
    else if(k==='g') setGizmoTool('translate');
    else if(k==='r') setGizmoTool('rotate');
    else if(k==='s') setGizmoTool('scale');
    else if(k==='q') setGizmoTool('select');
    else if(k==='f') frameAll();
    else if(k==='l') $('#btnLoop').click();
    else if(e.key==='Home'){ e.preventDefault(); selectedBone&&bones.get(selectedBone)?frameTarget(bones.get(selectedBone)):frameAll(); }
    else if((e.key==='Delete'||e.key==='Backspace')&&selectedBone){ pushHistory(); manual.deleteKeyAt(selectedBone,currentTime); renderKfList(); applyPose(currentTime); }
  });
  engine.renderer.domElement.addEventListener('click',e=>{ if(engine.transform.dragging) return; if(rigMode){ const j=pickRigMarker(e); if(j) selectRigJoint(j); return; } const n=engine.pickBone(e); if(n) selectBone(n); });
  // rigging + render (bind tardio, seguro)
  $('#btnRender').onclick=()=>$('#renderDialog').showModal();
  $('#btnDoRender').onclick=()=>{ $('#renderDialog').close(); doRenderPNG(); };
  $('#btnBuildRig').onclick=()=>buildRigFromMarkers();
  $('#btnRigExit').onclick=()=>{ exitRigMode(); if(selectedBone&&bones.get(selectedBone)&&gizmoTool!=='select') engine.transform.attach(bones.get(selectedBone)); };
  $('#btnRigResetPos').onclick=()=>{ enterRigMode(null); toast('Marcadores recolocados na estimativa automática.'); };
  $('#btnRigManual').onclick=()=>{ if(bones.size&&builtRigGroup){ if(!confirm('Substituir o esqueleto atual por um novo rig manual?')) return; builtRigGroup.parent?.remove(builtRigGroup); builtRigGroup=null; characterRoot=sourceRoot; sourceRoot.visible=true; } else if(bones.size&&!confirm('Este modelo já tem esqueleto. Criar rig manual por cima das meshes originais?')) return; enterRigMode(null); };
  engine.transform.addEventListener('objectChange',()=>{
    if(!rigMode||!$('#rigSym')?.checked||!rigSelJoint||!rigMeta) return;
    const opp=rigSelJoint.startsWith('Left')?'Right'+rigSelJoint.slice(4):rigSelJoint.startsWith('Right')?'Left'+rigSelJoint.slice(5):null;
    if(!opp||!rigMarkers.has(opp)) return;
    const src=rigMarkers.get(rigSelJoint), dst=rigMarkers.get(opp), ax=rigMeta.spanAxis;
    dst.position[ax]=2*rigMeta.centerSpan-src.position[ax];
  });
  // quick selection
  $('#btnSelNone').onclick=()=>{checkedBones.clear(); refreshCheckedUI();};
  $('#btnQAll').onclick=()=>{checkedBones=new Set((inspector.quickRegions()['Corpo inteiro']||[])); refreshCheckedUI();};
  $('#btnQArms').onclick=()=>{checkedBones=new Set(inspector.quickRegions()['Ambos os braços']); refreshCheckedUI();};
  $('#btnQLegs').onclick=()=>{checkedBones=new Set(inspector.quickRegions()['Ambas as pernas']); refreshCheckedUI();};
  $$('#bodyMap g').forEach(gr=>gr.onclick=e=>{ const bs=groupBones(gr.dataset.g); if(e.shiftKey) bs.forEach(b=>checkedBones.add(b)); else checkedBones=new Set(bs); refreshCheckedUI(); const first=bs[0]&&bones.get(bs[0]); if(first) selectBone(first.name); });
  // paleta de comandos
  $('#btnPalette').onclick=openPalette;
  $('#cmdq').oninput=renderCmdList;
  $('#cmdq').onkeydown=e=>{ if(e.key==='Enter'){ const b=$('#cmdl button'); b&&b.click(); } };
  $('#cmdDialog').onclick=e=>{ if(e.target.id==='cmdDialog') e.target.close(); };
  // inspetor flutuante: espelhar / zerar osso
  $('#btnMirrorBone').onclick=()=>{ const b=bones.get(selectedBone); if(!b) return; const logical=inspector.actualToLogical[b.name]; const opp=logical==='Left'+logical.slice(4)?'Right'+logical.slice(4):logical?.startsWith('Right')?'Left'+logical.slice(5):null; const target=opp&&inspector.logicalToActual[opp]&&bones.get(inspector.logicalToActual[opp]); if(!target) return toast('Sem osso oposto para espelhar.'); pushHistory(); const e=new THREE.Euler().setFromQuaternion(b.quaternion,'XYZ'); target.quaternion.setFromEuler(new THREE.Euler(e.x,-e.y,-e.z,'XYZ')); if($('#manualMode').checked&&$('#autoKey').checked){ manual.captureBone(target,currentTime); manualSource.data=manual.data; ensureManualLayer(); renderKfList(); } selectBone(target.name); toast('Pose espelhada em '+target.name); };
  $('#btnResetBone').onclick=()=>{ const b=bones.get(selectedBone); const r=rest?.get(selectedBone); if(!b||!r) return; pushHistory(); b.position.copy(r.pos); b.quaternion.copy(r.quat); b.scale.copy(r.scale); if($('#manualMode').checked&&$('#autoKey').checked){ manual.captureBone(b,currentTime); manualSource.data=manual.data; ensureManualLayer(); renderKfList(); } updateBoneProps(); applyPose(currentTime); };
  $('#btnSelInvert').onclick=()=>{ checkedBones=new Set([...bones.keys()].filter(b=>!checkedBones.has(b))); refreshCheckedUI(); };
  $('#boneSearch').oninput=()=>renderHierarchy();
  $('#animSearch').oninput=e=>{animQuery=e.target.value.toLowerCase(); renderAnimLibrary();};
  // import character
  $('#btnImportChar').onclick=()=>$('#charFile').click();
  $('#charFile').onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
    try{ const loaded=await loadCharacterFile(f,true); await setCharacter(loaded,f.name);
      toast(`Personagem importado: ${f.name}. ${bones.size} ossos detectados.`);
      const fd=new FormData(); fd.append('file',f); fetch('api/characters.php?action=upload',{method:'POST',body:fd}).then(r=>r.json()).then(j=>{ if(j.ok){ refreshServerChars(); toast('Modelo também salvo no servidor.'); } }).catch(()=>{});
    }catch(err){ console.error(err); toast('Erro ao importar: formato não suportado ou arquivo inválido.'); } e.target.value=''; };
  $('#serverChars').onchange=async e=>{ if(!e.target.value) return; try{ const loaded=await loadCharacterFile(e.target.value,false); await setCharacter(loaded,e.target.value,e.target.value);}catch(err){ toast('Erro ao carregar modelo do servidor.'); } };
  $('#btnMapApply').onclick=()=>{ const l=$('#mapLogical').value,a=$('#mapActual').value; if(!l||!a) return; inspector.logicalToActual[l]=a; inspector.actualToLogical[a]=l;
    for(const ly of layers) if(ly.sourceType==='procedural') ly.source=buildSource(ly); buildMappingSelects(); renderHierarchy(); applyPose(currentTime); toast(`Mapeado ${l} → ${a}`); };
  // presets
  $('#btnSavePreset').onclick=async()=>{ const n=$('#presetName').value.trim()||`Preset ${new Date().toLocaleTimeString()}`; const j=await api('api/animations.php?action=preset',{method:'POST',body:JSON.stringify({name:n,bones:[...checkedBones]})}); if(j.ok){ await loadPresets(); toast('Preset salvo.'); } };
  $('#presetList').onchange=e=>{ const p=window._presets?.find(x=>String(x.id)===e.target.value); if(p){ checkedBones=new Set(p.bones.filter(b=>bones.has(b))); refreshCheckedUI(); } };
  // manual
  $('#manualMode').onchange=e=>{ if(e.target.checked){ if(gizmoTool==='select') gizmoTool='rotate'; engine.transform.setMode(gizmoTool==='select'?'rotate':gizmoTool); $$('.gizmo-btn').forEach(x=>x.classList.toggle('active',x.dataset.gizmo===engine.transform.mode)); $('#toolRotate').classList.toggle('active',engine.transform.mode==='rotate'); $('#toolSelect').classList.toggle('active',false); if(selectedBone&&bones.get(selectedBone)) engine.transform.attach(bones.get(selectedBone)); ensureManualLayer(); renderLayers(); renderTimeline(); } else engine.transform.detach(); applyPose(currentTime); };
  $$('.gizmo-btn').forEach(b=>b.onclick=()=>setGizmoTool(b.dataset.gizmo));
  $('#manualInterp').onchange=e=>{ manual.interp=e.target.value; };
  $('#manualDur').onchange=e=>{ manual.duration=Math.max(0.2,+e.target.value||2); manualSource.duration=manual.duration; ensureManualLayer(); renderTimeline(); };
  $('#btnKey').onclick=()=>{ if(!selectedBone) return toast('Selecione um osso.'); pushHistory(); manual.captureBone(bones.get(selectedBone),currentTime); manualSource.data=manual.data; ensureManualLayer(); renderKfList(); renderLayers(); renderTimeline(); toast(`Key inserida: ${selectedBone} @ ${currentTime.toFixed(2)}s`); };
  $('#btnKeyDel').onclick=()=>{ if(!selectedBone) return; pushHistory(); manual.deleteKeyAt(selectedBone,currentTime); renderKfList(); applyPose(currentTime); };
  $('#btnKeyDup').onclick=()=>{ if(!selectedBone) return; manual.duplicateKey(selectedBone,currentTime,0.2); renderKfList(); };
  $('#btnPoseCopy').onclick=()=>{ manual.copyPoseAt(currentTime); toast('Pose copiada.'); };
  $('#btnPosePaste').onclick=()=>{ pushHistory(); manual.pastePoseAt(currentTime); renderKfList(); applyPose(currentTime); toast('Pose colada neste tempo.'); };
  $('#btnKeyClear').onclick=()=>{ pushHistory(); if(selectedBone) manual.clear(selectedBone); else manual.clear(); manualSource.data=manual.data; renderKfList(); applyPose(currentTime); };
  $('#btnAddManualLayer').onclick=()=>{ const l=ensureManualLayer(); l.bones=checkedBones.size?[...checkedBones]:[...bones.keys()]; selectedLayerId=l.id; renderLayers(); renderTimeline(); toast('Camada manual criada/atualizada.'); };
  $('#btnSaveManual').onclick=async()=>{ const n=$('#manualName').value.trim()||prompt('Nome da animação manual:','Minha animação'); if(!n) return;
    const j=await api('api/animations.php?action=save',{method:'POST',body:JSON.stringify({name:n,category:'Personalizadas',duration:manual.duration,fps:manual.fps,data:manual.toJSON()})});
    if(j.ok){ await loadCustomAnims(); toast('Animação salva na biblioteca.'); } else toast('Erro ao salvar: '+(j.error||'')); };
  // projects
  $('#btnNew').onclick=()=>{ if(!confirm('Novo projeto? Alterações não salvas serão perdidas.')) return; projectId=null; setProjName('Sem título'); setSaved('Novo projeto'); hist=[]; redoStack=[]; updateHistBtns(); layers=[]; manual.clear(); manualSource.data=manual.data; checkedBones.clear(); currentTime=0; renderLayers(); renderTimeline(); renderHierarchy(); renderKfList(); demoLayers(); hist=[]; updateHistBtns(); };
  $('#btnSave').onclick=async()=>{ const n=prompt('Nome do projeto:',projectName); if(n===null) return; setProjName(n||projectName); setSaved('Salvando…');
    const j=await api('api/projects.php?action=save',{method:'POST',body:JSON.stringify({id:projectId,name:projectName,character_name:charName,data:serializeState()})});
    if(j.ok){ projectId=j.id; setSaved('Salvo no servidor'); toast('Projeto salvo.'); } else { setSaved('Erro ao salvar'); toast('Erro ao salvar.'); } };
  $('#btnOpen').onclick=async()=>{ await renderProjectList(); $('#projectDialog').showModal(); };
  $('#btnExportProject').onclick=()=>{ const blob=new Blob([JSON.stringify({motionStudioProject:1,state:serializeState()},null,2)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=(projectName||'projeto')+'.motion.json'; a.click(); };
  $('#btnImportProject').onclick=()=>$('#projectFile').click();
  $('#projectFile').onchange=async e=>{ const f=e.target.files[0]; if(!f) return; try{ const j=JSON.parse(await f.text()); await loadState(j.state||j); toast('Projeto importado.'); }catch(err){ toast('JSON de projeto inválido.'); } e.target.value=''; };
  // settings / export
  $('#btnSettings').onclick=()=>$('#settingsDialog').showModal();
  $('#lightKey').oninput=e=>engine.key.intensity=+e.target.value;
  $('#lightAmb').oninput=e=>engine.amb.intensity=+e.target.value;
  $('#lightFill').oninput=e=>engine.fill.intensity=+e.target.value;
  $('#btnExport').onclick=()=>{ $('#expLayers').textContent=layers.filter(l=>l.enabled!==false).length+' camadas'; const d=timelineDuration(); $('#expDur').value=d.toFixed(1); $('#expEnd').value=d.toFixed(1); $('#expDurInfo').textContent=d.toFixed(2)+'s'; $('#exportDialog').showModal(); };
  $('#btnDoExport').onclick=doExport;
}
async function doExport(){
  const enabled=layers.filter(l=>l.enabled!==false);
  if(!enabled.length) return toast('Adicione ao menos uma camada ativa para exportar.');
  const fmt=$('#expFormat').value, binary=fmt==='glb';
  let name=$('#expName').value.trim()||'animacao'; name=name.replace(/\.(glb|gltf)$/i,'')+'.'+fmt;
  const fps=+$('#expFps').value||30, dur=Math.max(0.1,+$('#expDur').value||2), start=Math.max(0,+$('#expStart').value||0);
  $('#exportDialog').close(); toast('Consolidando camadas e exportando…');
  try{
    const clip=blender.bake(enabled,{duration:dur,fps,timeOffset:start});
    await exportCombinedGLB({rootObject:characterRoot,clip,filename:name,binary,includeCharacter:$('#expChar').checked,restPose:rest});
    await api('api/export.php?action=log',{method:'POST',body:JSON.stringify({file_name:name,format:fmt,project:projectName})}).catch(()=>{});
    toast('Exportação concluída: '+name);
  }catch(err){ console.error(err); toast('Erro na exportação: '+err.message); }
}
async function renderProjectList(){
  const j=await api('api/projects.php?action=list'); const el=$('#projectList');
  el.innerHTML=(j.projects||[]).length?j.projects.map(p=>`<div style="display:flex;gap:6px;align-items:center"><button style="flex:1;justify-content:flex-start" data-open="${p.id}"><i data-lucide="folder"></i>${p.name} <span class="hint">${p.character_name||''} · ${p.updated_at||''}</span></button><button class="icon" data-dup="${p.id}" title="Duplicar"><i data-lucide="copy"></i></button><button class="icon" data-ren="${p.id}" title="Renomear"><i data-lucide="pen-line"></i></button><button class="icon" data-delp="${p.id}" title="Excluir"><i data-lucide="trash-2"></i></button></div>`).join(''):'<div class="hint">Nenhum projeto salvo.</div>';
  icons();
  el.querySelectorAll('[data-open]').forEach(b=>b.onclick=async()=>{ const d=await api(`api/projects.php?action=get&id=${b.dataset.open}`); if(d.ok){ projectId=+b.dataset.open; await loadState(d.project.data); $('#projectDialog').close(); toast('Projeto aberto.'); } });
  el.querySelectorAll('[data-dup]').forEach(b=>b.onclick=async()=>{ await api('api/projects.php?action=duplicate',{method:'POST',body:JSON.stringify({id:+b.dataset.dup})}); renderProjectList(); });
  el.querySelectorAll('[data-delp]').forEach(b=>b.onclick=async()=>{ if(confirm('Excluir projeto?')){ await api('api/projects.php?action=delete',{method:'POST',body:JSON.stringify({id:+b.dataset.delp})}); renderProjectList(); } });
  el.querySelectorAll('[data-ren]').forEach(b=>b.onclick=async()=>{ const d=await api(`api/projects.php?action=get&id=${b.dataset.ren}`); if(!d.ok) return; const n=prompt('Novo nome:',d.project.name); if(n){ await api('api/projects.php?action=save',{method:'POST',body:JSON.stringify({id:+b.dataset.ren,name:n,character_name:d.project.character_name,data:d.project.data})}); renderProjectList(); } });
}
async function loadCustomAnims(){ try{ const j=await api('api/animations.php?action=list'); customAnims=j.animations||[]; window._presets=j.presets||[]; $('#presetList').innerHTML='<option value="">— presets salvos —</option>'+window._presets.map(p=>`<option value="${p.id}">${p.name} (${(p.bones||[]).length})</option>`).join(''); renderAnimLibrary(); }catch(e){} }
async function refreshServerChars(){ try{ const j=await api('api/characters.php?action=list'); $('#serverChars').innerHTML='<option value="">— modelos no servidor —</option>'+(j.characters||[]).map(c=>`<option value="${c.url}">${c.file_name}</option>`).join(''); }catch(e){} }

function demoLayers(){
  if(layers.length||!bones.size) return;
  const legs=inspector.quickRegions()['Ambas as pernas'], trunk=inspector.quickRegions()['Tronco'], head=inspector.quickRegions()['Cabeça'];
  addLayerFromKey('procedural:walk',{bones:legs,name:'Caminhada (pernas)',weight:1,noHist:true,start:0});
  addLayerFromKey('procedural:breathing',{bones:trunk,name:'Respiração (tronco)',weight:0.7,noHist:true,start:0});
  addLayerFromKey('procedural:looking-around',{bones:head,name:'Olhando ao redor (cabeça)',weight:0.8,noHist:true,start:0});
  // loop breathing/look durations differ; stretch timeline to 4s for demo
  for(const l of layers){ l.end=Math.max(l.end,4); }
  renderLayers(); renderTimeline();
}

window.__ms={getRoot:()=>characterRoot,getWrapper:()=>charWrapper,getBones:()=>bones,getLayers:()=>layers,THREE,enterRigMode,buildRigFromMarkers,doRenderPNG,isRigging:()=>rigMode,getMarkers:()=>rigMarkers};
// ---------- init ----------
(async function init(){
  bind(); icons();
  let loaded=null, defLabel='Personagem padrão (rig procedural)', defUrl='';
  try{ const ci=$('#charInfo'); if(ci) ci.textContent='Carregando Woman_01.fbx (modelo padrão)…';
    loaded=await loadCharacterFile('storage/characters/Woman_01.fbx',false); defLabel='Woman_01.fbx'; defUrl='storage/characters/Woman_01.fbx';
  }catch(e){ console.warn('Woman_01.fbx indisponível, usando rig procedural.',e); loaded=buildDefaultCharacter(); }
  await setCharacter(loaded,defLabel,defUrl);
  expanded.clear(); for(const n of bones.keys()) expanded.add(n); renderHierarchy();
  demoLayers(); hist=[]; redoStack=[]; applyPose(0);
  await loadCustomAnims(); await refreshServerChars();
  $('#tgBones').classList.add('active'); engine.setBoneVisibility(true);
  if(window.__applyDisp) window.__applyDisp();
  selectBone('Hips');
  syncPlayBtn(); updateHistBtns(); updateClipBtns();
  tick();
})();
