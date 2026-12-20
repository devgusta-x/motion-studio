<?php
declare(strict_types=1);
require_once __DIR__.'/../core/AnimationManager.php';
require_once __DIR__.'/../core/BoneMaskManager.php';
require_once __DIR__.'/../config.php';
$action=$_GET['action']??'list';
try{
 if($action==='list') jsonOut(['ok'=>true,'animations'=>AnimationManager::all(),'presets'=>BoneMaskManager::presets()]);
 if($action==='save' && $_SERVER['REQUEST_METHOD']==='POST'){ $b=bodyJson(); if(trim($b['name']??'')==='') jsonOut(['ok'=>false,'error'=>'Nome obrigatório'],422); $id=AnimationManager::save($b['name'],$b['category']??'Personalizadas',(float)($b['duration']??2),(int)($b['fps']??30),is_array($b['data']??null)?$b['data']:[],isset($b['id'])&&$b['id']?(int)$b['id']:null); jsonOut(['ok'=>true,'id'=>$id]); }
 if($action==='preset' && $_SERVER['REQUEST_METHOD']==='POST'){ $b=bodyJson(); $id=BoneMaskManager::save($b['name']??'Preset',is_array($b['bones']??null)?$b['bones']:[]); jsonOut(['ok'=>true,'id'=>$id]); }
 if($action==='delete' && $_SERVER['REQUEST_METHOD']==='POST'){ $b=bodyJson(); $s=Database::pdo()->prepare("DELETE FROM custom_animations WHERE id=?"); $s->execute([(int)($b['id']??0)]); jsonOut(['ok'=>true]); }
 jsonOut(['ok'=>false,'error'=>'Ação inválida'],400);
}catch(Throwable $e){ jsonOut(['ok'=>false,'error'=>$e->getMessage()],500); }
