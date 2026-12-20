<?php
declare(strict_types=1);
require_once __DIR__.'/../core/ProjectManager.php';
require_once __DIR__.'/../config.php';
$action = $_GET['action'] ?? 'list';
try {
  if ($_SERVER['REQUEST_METHOD']==='GET' && $action==='list') jsonOut(['ok'=>true,'projects'=>ProjectManager::all()]);
  if ($_SERVER['REQUEST_METHOD']==='GET' && $action==='get') { $p=ProjectManager::one((int)($_GET['id']??0)); $p?jsonOut(['ok'=>true,'project'=>$p]):jsonOut(['ok'=>false,'error'=>'Projeto não encontrado'],404); }
  if ($_SERVER['REQUEST_METHOD']==='POST' && $action==='save') { $b=bodyJson(); $name=trim($b['name']??''); if($name==='') jsonOut(['ok'=>false,'error'=>'Nome obrigatório'],422); $id=ProjectManager::save(isset($b['id'])&&$b['id']?(int)$b['id']:null,$name,(string)($b['character_name']??''),is_array($b['data']??null)?$b['data']:[]); jsonOut(['ok'=>true,'id'=>$id]); }
  if ($_SERVER['REQUEST_METHOD']==='POST' && $action==='duplicate') { $b=bodyJson(); $p=ProjectManager::one((int)($b['id']??0)); if(!$p) jsonOut(['ok'=>false,'error'=>'Não encontrado'],404); $id=ProjectManager::save(null,$p['name'].' (cópia)',$p['character_name'],$p['data']); jsonOut(['ok'=>true,'id'=>$id]); }
  if ($_SERVER['REQUEST_METHOD']==='POST' && $action==='delete') { $b=bodyJson(); $s=Database::pdo()->prepare("DELETE FROM projects WHERE id=?"); $s->execute([(int)($b['id']??0)]); jsonOut(['ok'=>true]); }
  jsonOut(['ok'=>false,'error'=>'Ação inválida'],400);
} catch(Throwable $e){ jsonOut(['ok'=>false,'error'=>$e->getMessage()],500); }
