<?php require_once __DIR__.'/core/Database.php'; \Database::pdo(); ?>
<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Motion Studio — Animação 3D Modular</title><link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🦴</text></svg>">
<link rel="stylesheet" href="assets/css/style.css">
<script src="https://unpkg.com/lucide@latest/dist/umd/lucide.min.js"></script>
<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}</script>
</head><body>
<div id="app">
<header>
  <div class="logo"><i data-lucide="bone"></i></div>
  <input id="projName" value="Sem título" aria-label="Nome do projeto">
  <span id="savedStatus">Novo projeto</span>
  <span class="sep"></span>
  <button class="ghost icon" id="btnUndo" title="Desfazer (Ctrl+Z)" disabled><i data-lucide="undo-2"></i></button>
  <button class="ghost icon" id="btnRedo" title="Refazer (Ctrl+Y)" disabled><i data-lucide="redo-2"></i></button>
  <span class="sp"></span>
  <button id="btnPalette"><i data-lucide="search"></i><span class="lbl">Buscar ações e animações</span><kbd>Ctrl K</kbd></button>
  <span class="sp"></span>
  <button class="ghost" id="btnNew" title="Novo projeto"><i data-lucide="file-plus-2"></i><span class="lbl">Novo</span></button>
  <button class="ghost" id="btnOpen" title="Abrir projeto"><i data-lucide="folder-open"></i><span class="lbl">Abrir</span></button>
  <button class="ghost" id="btnSave" title="Salvar (Ctrl+S)"><i data-lucide="save"></i><span class="lbl">Salvar</span></button>
  <button id="btnImportChar"><i data-lucide="upload"></i><span class="lbl">Importar personagem</span></button>
  <button id="btnExport" class="primary"><i data-lucide="download"></i>Exportar</button>
  <button id="btnSettings" class="ghost icon" title="Iluminação e cena"><i data-lucide="settings"></i></button>
  <input type="file" id="charFile" accept=".glb,.gltf,.fbx" hidden>
  <input type="file" id="projectFile" accept=".json" hidden>
</header>

<aside id="leftPanel">
  <div class="tabs"><button class="on" data-ltab="p-bones">Ossos</button><button data-ltab="p-char">Personagem</button></div>
  <div class="pane" id="p-bones">
    <svg id="bodyMap" viewBox="0 0 200 190" aria-label="Mapa do corpo para seleção rápida">
      <g data-g="head"><circle cx="100" cy="20" r="14"/></g>
      <g data-g="torso"><rect x="80" y="38" width="40" height="55" rx="10"/></g>
      <g data-g="armR"><rect x="62" y="40" width="14" height="52" rx="7"/></g>
      <g data-g="armL"><rect x="124" y="40" width="14" height="52" rx="7"/></g>
      <g data-g="handR"><circle cx="69" cy="103" r="8"/></g>
      <g data-g="handL"><circle cx="131" cy="103" r="8"/></g>
      <g data-g="legR"><rect x="81" y="97" width="17" height="70" rx="8"/></g>
      <g data-g="legL"><rect x="102" y="97" width="17" height="70" rx="8"/></g>
      <g data-g="footR"><rect x="77" y="171" width="21" height="11" rx="5"/></g>
      <g data-g="footL"><rect x="102" y="171" width="21" height="11" rx="5"/></g>
      <text x="14" y="14">Direita</text><text x="158" y="14">Esquerda</text>
    </svg>
    <div class="mute">Clique numa parte do corpo. <kbd>Shift</kbd> soma à seleção.</div>
    <div class="row"><button class="grow" id="btnQAll">Tudo</button><button class="grow" id="btnQArms">Braços</button><button class="grow" id="btnQLegs">Pernas</button></div>
    <div class="chips" id="quickChips"></div>
    <div class="row"><span class="mute grow" id="selCount">0 ossos marcados</span><button class="ghost" id="btnSelInvert">Inverter</button><button class="ghost" id="btnSelNone">Limpar</button></div>
    <input id="boneSearch" placeholder="Buscar osso" aria-label="Buscar osso">
    <div id="boneTree"></div>
    <div class="row"><input id="presetName" placeholder="Nome do preset" class="grow"><button id="btnSavePreset"><i data-lucide="bookmark-plus"></i>Preset</button></div>
    <select id="presetList"><option value="">— presets salvos —</option></select>
  </div>
  <div class="pane" id="p-char" hidden>
    <div><b id="charNameTitle">Personagem padrão</b><div class="mute" id="charInfo">Rig procedural padrão carregado.</div></div>
    <label class="mute" style="display:block">Modelos no servidor<br><select id="serverChars" style="width:100%"><option value="">— modelos no servidor —</option></select></label>
    <div class="row"><button id="tgBones" class="active"><i data-lucide="bone"></i>Esqueleto</button><button id="tgWire"><i data-lucide="grid-3x3"></i>Wireframe</button><button id="tgOrtho"><i data-lucide="box"></i>Ortográfica</button><button id="btnResetCam"><i data-lucide="locate-fixed"></i>Recentrar</button></div>
    <label class="mute" style="display:block">Mapeamento de ossos<br>
      <span class="row" style="margin-top:4px"><select id="mapLogical" class="grow"></select><span>→</span><select id="mapActual" class="grow"></select></span></label>
    <button id="btnMapApply">Aplicar mapeamento</button>
    <div class="mute" id="mapStatus"></div>
    <div class="mute">Reconhece Mixamo, Rigify e rigs personalizados. Se a detecção automática falhar, mapeie manualmente aqui.</div>
    <button id="btnRigManual"><i data-lucide="bone"></i>Criar esqueleto manualmente (sem ossos)</button>
    <div class="mute">Se o modelo não tiver ossos, marcadores de articulação aparecem no corpo (estilo Mixamo): arraste-os para as juntas e clique em “Criar esqueleto”.</div>
  </div>
</aside>

<main id="viewportWrap">
  <div id="viewport"></div>
  <div class="float" id="lbtn"><button class="ghost icon" id="btnToggleL" title="Mostrar/ocultar painel esquerdo"><i data-lucide="panel-left"></i></button></div>
  <div class="float" id="views">
    <button class="ghost" data-v="front">Frente</button><button class="ghost" data-v="side">Lado</button><button class="ghost" data-v="top">Topo</button><button class="ghost" data-v="3q">3/4</button>
    <span class="sep" style="align-self:center"></span>
    <button class="ghost icon" id="btnRecenterV" title="Recentrar (F)"><i data-lucide="crosshair"></i></button>
  </div>
  <div class="float" id="disp"><button class="ghost" id="dispbtn"><i data-lucide="eye"></i>Exibição</button><button class="ghost icon" id="btnToggleR" title="Mostrar/ocultar biblioteca"><i data-lucide="panel-right"></i></button></div>
  <div class="float" id="dispmenu" hidden>
    <label><input type="checkbox" id="dispBones" checked>Esqueleto</label>
    <label><input type="checkbox" id="dispMesh" checked>Malha</label>
    <label><input type="checkbox" id="dispWire">Wireframe</label>
    <label><input type="checkbox" id="dispGrid" checked>Grade</label>
    <label><input type="checkbox" id="dispAxes" checked>Eixos</label>
    <label><input type="checkbox" id="dispOrtho">Projeção ortográfica</label>
    <span class="sep" style="width:auto;height:1px"></span>
    <span class="vp-mode" id="vpModeLabel" style="align-self:flex-start">MODO POSE</span>
  </div>
  <div class="float" id="tools">
    <button id="toolSelect" class="active" data-tip="Selecionar (Q)"><i data-lucide="mouse-pointer-2"></i></button>
    <button id="toolMove" data-tip="Mover osso (G)"><i data-lucide="move"></i></button>
    <button id="toolRotate" data-tip="Rotacionar osso (R)"><i data-lucide="rotate-3d"></i></button>
    <button id="toolScale" data-tip="Escalar osso (S)"><i data-lucide="scaling"></i></button>
    <span class="vp-sep"></span>
    <button id="btnArmMode" data-tip="Pose / Editar esqueleto"><i data-lucide="bone"></i></button>
    <button id="btnFrameBone" data-tip="Enquadrar osso (Home)"><i data-lucide="locate-fixed"></i></button>
    <button id="btnFrameAll" data-tip="Enquadrar personagem"><i data-lucide="frame"></i></button>
    <span class="vp-sep"></span>
    <button id="btnRender" data-tip="Renderizar imagem (PNG)"><i data-lucide="camera"></i></button>
  </div>
  <div class="float" id="rigPanel" hidden>
    <div class="row" style="margin-top:0"><b>Modo Rigging</b><span class="mute grow">arraste os marcadores às articulações</span></div>
    <div class="row"><select id="rigJointSel" class="grow" aria-label="Articulação"></select><label class="switch"><input type="checkbox" id="rigSym" checked><i></i></label><span class="mute">simetria</span></div>
    <div class="row"><button id="btnRigResetPos">Recolocar estimativa</button><button id="btnBuildRig" class="primary">Criar esqueleto + skinning</button><button id="btnRigExit" class="ghost">Sair</button></div>
    <div class="mute" id="rigProgress"></div>
  </div>
  <div class="float" id="insp" hidden>
    <div class="row" style="margin-top:0"><span id="vpSel" class="grow"><b>—</b></span><button class="ghost" id="btnMirrorBone" title="Espelhar pose para o lado oposto">Espelhar</button><button class="ghost" id="btnResetBone" title="Zerar osso (rest pose)">Zerar</button></div>
    <div id="boneProps" class="mute">Nenhum osso selecionado</div>
    <div id="boneInputs"></div>
    <div class="row"><label class="switch"><input type="checkbox" id="autoKey" checked><i></i></label><span class="mute">Auto-key ao transformar (modo Pose)</span></div>
  </div>
  <div class="float" id="hint"><span>Arraste para orbitar, role para zoom, botão direito para mover a câmera. Clique num marcador para selecionar o osso.</span><button class="ghost icon" id="btnCloseHint" aria-label="Fechar dica">✕</button></div>
</main>

<section id="timelineWrap">
  <div id="tlGrip" title="Arraste para redimensionar"></div>
  <div class="tl-bar">
    <button id="btnStop" class="icon" title="Parar e voltar ao início"><i data-lucide="square"></i></button>
    <button id="btnPlay" class="primary" title="Reproduzir ou pausar (Espaço)" style="width:48px"><i data-lucide="play"></i></button>
    <button id="btnPause" class="icon" title="Pausar"><i data-lucide="pause"></i></button>
    <button id="btnLoop" class="active icon" title="Repetir"><i data-lucide="repeat"></i></button>
    <span id="timeLabel">0.00s / 2.00s · 30fps</span>
    <span class="sp"></span>
    <button id="btnSplit" title="Dividir clipe selecionado no cursor">Dividir</button>
    <button id="btnDupClip" title="Duplicar clipe selecionado">Duplicar</button>
    <button id="btnDelClip" title="Excluir clipe selecionado">Excluir</button>
    <span class="sep"></span>
    <select id="playSpeed" aria-label="Velocidade"><option value="0.25">0,25×</option><option value="0.5">0,5×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
    <select id="fpsInput" aria-label="FPS"><option>24</option><option selected>30</option><option>60</option></select>
    <span class="mute lbl">Zoom</span><input type="range" id="tlZoom" min="50" max="320" value="130" style="width:90px" aria-label="Zoom da linha do tempo">
  </div>
  <div id="tlScroll"><div id="tlInner"><div class="tl-ruler" id="tlRuler"></div><div id="tlTracks"></div><div id="playhead"></div></div></div>
</section>

<aside id="rightPanel">
  <div class="tabs"><button class="on" data-rtab="paneLib">Biblioteca</button><button data-rtab="paneLayers">Camadas</button><button data-rtab="paneManual">Manual</button></div>
  <div class="pane" id="paneLib">
    <input id="animSearch" placeholder="Buscar animação" aria-label="Buscar animação">
    <div class="chips" id="catChips"></div>
    <div id="animList"></div>
    <div class="mute">Passe o mouse no ▶ para pré-visualizar. Arraste até a linha do tempo ou use + para inserir no cursor, com os ossos marcados.</div>
  </div>
  <div class="pane" id="paneLayers" hidden>
    <div id="layersList"></div>
    <div class="mute">Marque ossos à esquerda → clique em <b>+</b> numa animação para aplicá-la só àqueles ossos. Prioridade maior vence conflitos; <b>S</b> = solo, <b>M</b> = silenciar.</div>
    <div class="row"><button id="btnAddManualLayer"><i data-lucide="pen-tool"></i>Camada da animação manual</button></div>
  </div>
  <div class="pane" id="paneManual" hidden>
    <div class="row"><label>Modo manual</label><label class="switch"><input type="checkbox" id="manualMode"><i></i></label><span class="mute">gizmo no osso selecionado</span></div>
    <div class="row"><label>Gizmo</label><button data-gizmo="rotate" class="gizmo-btn active"><i data-lucide="rotate-3d"></i>Rotação</button><button data-gizmo="translate" class="gizmo-btn"><i data-lucide="move"></i>Posição</button><button data-gizmo="scale" class="gizmo-btn"><i data-lucide="scaling"></i>Escala</button></div>
    <div class="row"><label>Interpolação</label><select id="manualInterp"><option value="smooth">Smooth</option><option value="linear">Linear</option></select><label style="width:auto">Duração</label><input type="number" id="manualDur" value="2" min="0.2" max="30" step="0.2" style="width:64px"></div>
    <div class="row">
      <button id="btnKey"><i data-lucide="key-round"></i>Inserir key</button><button id="btnKeyDel"><i data-lucide="key-square"></i>Remover</button><button id="btnKeyDup"><i data-lucide="copy"></i>Duplicar</button>
      <button id="btnPoseCopy"><i data-lucide="clipboard-copy"></i>Copiar pose</button><button id="btnPosePaste"><i data-lucide="clipboard-paste"></i>Colar</button><button id="btnKeyClear"><i data-lucide="trash-2"></i>Limpar</button>
    </div>
    <div class="row"><label class="switch"><input type="checkbox" id="manualSolo" checked><i></i></label><span class="mute">Reproduzir só a animação manual</span></div>
    <div id="kfList" class="kf-list"></div>
    <div class="row"><input id="manualName" placeholder="Nome da animação" class="grow"><button id="btnSaveManual" class="primary"><i data-lucide="save"></i>Salvar</button></div>
    <div class="mute">Atalhos: <b>Espaço</b> play/pause · <b>G/R/S</b> gizmo · <b>Home</b> enquadrar · <b>Del</b> remove key do osso</div>
  </div>
</aside>
</div>

<dialog id="projectDialog"><div class="dlg-body"><h3>Projetos salvos</h3><div class="modal-list" id="projectList"></div>
<div class="row" style="margin-top:12px"><button id="btnExportProject"><i data-lucide="file-json"></i>Exportar projeto (JSON)</button><button id="btnImportProject"><i data-lucide="upload"></i>Importar projeto</button><span class="sp"></span><button data-close>Fechar</button></div></div></dialog>

<dialog id="exportDialog"><div class="dlg-body"><h3>Exportar animação combinada</h3>
<dl class="kv"><dt>Camadas ativas</dt><dd id="expLayers">0</dd><dt>Duração</dt><dd id="expDurInfo"></dd></dl>
<div class="row"><label>Arquivo</label><input id="expName" value="animacao-combinada.glb" class="grow"></div>
<div class="row"><label>Formato</label><select id="expFormat"><option value="glb">GLB (binário)</option><option value="gltf">GLTF (JSON)</option></select></div>
<div class="row"><label>Incluir personagem</label><label class="switch"><input type="checkbox" id="expChar" checked><i></i></label><span class="mute">desmarque para exportar só o esqueleto+animação</span></div>
<div class="row"><label>FPS</label><input type="number" id="expFps" value="30" min="12" max="120" style="width:80px"><label style="width:auto">Duração (s)</label><input type="number" id="expDur" value="2" min="0.2" step="0.2" style="width:80px"></div>
<div class="row"><label>Intervalo</label><input type="number" id="expStart" value="0" min="0" step="0.1" style="width:70px"><span>→</span><input type="number" id="expEnd" value="2" min="0.1" step="0.1" style="width:70px"></div>
<div class="mute" style="margin:8px 0">As camadas são consolidadas (bake por osso, com máscaras e pesos) num único AnimationClip exportável para Blender/Unity/Unreal.</div>
<div class="row"><span class="sp"></span><button data-close>Cancelar</button><button id="btnDoExport" class="primary"><i data-lucide="download"></i>Exportar</button></div></div></dialog>

<dialog id="settingsDialog"><div class="dlg-body"><h3>Iluminação e cena</h3>
<div class="row"><label>Luz principal</label><input type="range" id="lightKey" min="0" max="5" step="0.1" value="2.2" class="grow"></div>
<div class="row"><label>Ambiente</label><input type="range" id="lightAmb" min="0" max="2" step="0.05" value="0.55" class="grow"></div>
<div class="row"><label>Preenchimento</label><input type="range" id="lightFill" min="0" max="3" step="0.1" value="0.7" class="grow"></div>
<div class="row"><span class="sp"></span><button data-close>Fechar</button></div></div></dialog>

<dialog id="cmdDialog"><div class="dlg-body" style="padding:12px"><input id="cmdq" placeholder="Digite uma ação ou animação" aria-label="Comando"><div id="cmdl"></div></div></dialog>

<dialog id="renderDialog"><div class="dlg-body"><h3>Renderizar imagem</h3>
<div class="row"><label>Resolução</label><select id="renderRes"><option value="0">Atual</option><option value="1920">1920px (Full HD)</option><option value="3840">3840px (4K)</option></select></div>
<div class="row"><label>Fundo transparente</label><label class="switch"><input type="checkbox" id="renderTransparent"><i></i></label><span class="mute">PNG com alfa (sem fundo do editor)</span></div>
<div class="row"><label>Arquivo</label><input id="renderName" value="render.png" class="grow"></div>
<div class="mute" style="margin:8px 0">Renderiza o viewport atual (pose, câmera, luzes e exibição) em alta resolução com antialias.</div>
<div class="row"><span class="sp"></span><button data-close>Cancelar</button><button id="btnDoRender" class="primary"><i data-lucide="camera"></i>Renderizar PNG</button></div></div></dialog>

<div id="toast"></div>
<script>window.__icons=()=>window.lucide&&lucide.createIcons();document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());</script>
<script type="module" src="assets/js/app.js"></script>
</body></html>
