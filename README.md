# Motion Studio — Plataforma Web de Animação 3D Modular

Editor 3D de animação (estilo Blender/Unreal/Mixamo) em PHP 8.2 + SQLite + Three.js.
Diferencial: **blending modular por ossos (bone masking real)** — cada camada controla apenas os ossos da sua máscara.

## Arquitetura

```
motion-studio/
  index.php            -> redireciona ao editor
  editor.php           -> layout (topbar, outliner, viewport, timeline, painéis)
  config.php           -> constantes, JSON APIs, limites de upload
  core/
    Database.php       -> PDO/SQLite (projects, custom_animations, bone_presets, exports, characters)
    ProjectManager.php / AnimationManager.php / BoneMaskManager.php / AnimationExporter.php
    SkeletonMapper.php / AnimationBlender.php  (contrato de prioridades documentado/testável)
  api/  projects.php animations.php characters.php export.php   (REST JSON)
  engine/ (Three.js, roda no navegador)
    ThreeEngine.js         cena, câmeras persp/ortho, TransformControls (gizmo), luzes, picking de ossos
    CharacterLoader.js     rig padrão (bones+malhas) e importador GLB/GLTF/FBX
    SkeletonInspector.js   hierarquia, regiões corporais, mapeamento Mixamo/Rigify/manual
    ProceduralAnimations.js 24 animações procedurais (estilo Mixamo: fases, follow-through, secondary motion)
    BoneMasking.js         Blend engine + bake/export clip: rest pose -> camadas por prioridade
                           (slerp de quat, lerp pos/escala, envelope blend-in/out, máscara+feather por osso)
    ManualAnimator.js      keyframes manuais (inserir/duplicar/copiar pose, linear/smooth)
    GLTFExporter.js        consolida (bake) e exporta GLB/GLTF (personagem ou só esqueleto+animação)
    Timeline.js / AnimationMixer.js  utilitários de timeline
  assets/css/style.css · assets/js/app.js (estado, UI, transporte, projetos)
  storage/characters|animations|projects|exports/   database/database.sqlite
```

## Fluxo de funcionamento
1. Importe um GLB/GLTF/FBX (ou use o rig padrão). O esqueleto é detectado e mapeado
   (Mixamo `mixamorig:`, Rigify, aliases comuns); corrija manualmente no painel Personagem se preciso.
2. Marque ossos na hierarquia ou use seleção rápida (pernas, tronco, braços, cabeça…).
3. Adicione animações da biblioteca: cada uma vira uma **camada** restrita à máscara marcada,
   com peso, velocidade, offset, loop, início/fim, blend-in/out e prioridade próprios.
4. A cada frame `BoneMasking.BoneBlender` parte da rest pose e aplica as camadas em ordem de
   prioridade com slerp/lerp ponderado **somente nos ossos mascarados** — ossos fora de todas
   as máscaras permanecem na rest pose. Conflitos: a camada de maior prioridade é slerpada por
   último com seu peso (peso 1 vence integralmente).
5. Edite manualmente (Modo Pose + gizmo G/R/S, auto-key, keyframes linear/smooth) ou o rig
   (Modo Editar Esqueleto recaptura a rest pose).
6. Timeline: play/pause/stop/loop, FPS, zoom, arrastar/redimensionar clipes por trilha.
7. Exporte: as camadas são **bakeadas por osso** num único `AnimationClip "Combined"` e
   exportadas em GLB/GLTF (com ou sem personagem) para Blender/Unity/Unreal.
8. Projetos e animações pessoais persistem em SQLite (API REST), com duplicar/renomear/excluir
   e exportar/importar projeto em JSON.

## Execução
Requer PHP 8.2+ com `pdo_sqlite`. No XAMPP: sirva a pasta `motion-studio` (ex.: `http://localhost/motion-studio`).
Dependências de front-end (Three.js, Lucide) via CDN com import-map.

## Modelo padrão e rigging manual
O modelo padrão é `storage/characters/Woman_01.fbx` (fallback: rig procedural se o arquivo
ausente/falhar). Se um personagem importado **não tiver ossos**, o Modo Rigging é ativado
automaticamente (estilo Mixamo): marcadores nomeados aparecem sobre o corpo — arraste-os às
articulações (gizmo de translação, com simetria L/R opcional) e clique em
**Criar esqueleto + skinning**. O sistema então cria a hierarquia de ossos e aplica pesos
por vértice (distância aos segmentos dos ossos, top-4 influências), rotacionando o rig para
a frente +Z. As posições dos marcadores são salvas em `storage/characters/<modelo>.rig.json`
(API `characters.php?action=saverig/getrig`) e reaplicadas automaticamente nos próximos
carregamentos. Botão manual: aba Personagem → “Criar esqueleto manualmente”.
Nota: o FBX de exemplo não inclui arquivos de textura; texturas ausentes são removidas e um
material fallback é aplicado para o modelo não ficar preto.

## Render
Botão de câmera na barra de ferramentas do viewport (ou paleta de comandos) abre
**Renderizar imagem**: PNG em resolução atual/1920/3840, fundo sólido do editor ou
transparente (alfa), capturando pose/câmera/iluminação atuais com antialias.

## Layout
Interface redesenhada a partir de `motion-studio-prototipo.html`: grade 260px/1fr/300px com
timeline inferior redimensionável (grip), painéis recolhíveis com abas (Ossos/Personagem e
Biblioteca/Camadas/Manual), floats do viewport (vistas, exibição, ferramentas com tooltips,
inspetor flutuante do osso), mapa do corpo clicável, faixas da timeline com M/S/✕ e clipes
coloridos por categoria, paleta de comandos `Ctrl+K`, undo/redo (`Ctrl+Z/Y`) e arrastar
animações da biblioteca para a timeline.

## Verificação realizada
Teste automatizado (Chrome headless + Puppeteer): 3 camadas demo ativas; `LeftUpLeg` oscilando
+27°→−28° pela caminhada enquanto `LeftHand` permanece em 0° (prova do masking); inserção de
keyframe manual; alternância Pose/Edit; exportação GLB gerando arquivo válido
(`glTF`, animação `Combined` com 66 canais = 22 ossos × pos/rotação/escala).
