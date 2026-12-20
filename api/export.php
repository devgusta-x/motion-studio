<?php
declare(strict_types=1);
require_once __DIR__.'/../config.php';
require_once __DIR__.'/../core/AnimationExporter.php';
$action=$_GET['action']??'log';
try{
 if($action==='log' && $_SERVER['REQUEST_METHOD']==='POST'){ $b=bodyJson(); $id=AnimationExporter::log((string)($b['file_name']??'export.glb'),(string)($b['format']??'glb'),(string)($b['project']??'')); audit('export '.($b['file_name']??'')); jsonOut(['ok'=>true,'id'=>$id]); }
 if($action==='history') jsonOut(['ok'=>true,'exports'=>Database::pdo()->query("SELECT * FROM exports ORDER BY id DESC LIMIT 50")->fetchAll()]);
 jsonOut(['ok'=>false,'error'=>'Ação inválida'],400);
}catch(Throwable $e){ jsonOut(['ok'=>false,'error'=>$e->getMessage()],500); }
