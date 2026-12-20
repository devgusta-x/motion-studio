<?php
declare(strict_types=1);
require_once __DIR__.'/../config.php';
require_once __DIR__.'/../core/Database.php';
$action=$_GET['action']??'list';
try{
 if($action==='list'){ $out=[]; foreach(['glb','gltf','fbx'] as $e){ foreach(glob(MOTION_ROOT."/storage/characters/*.$e")?:[] as $f){ $out[]=['file_name'=>basename($f),'url'=>'storage/characters/'.basename($f),'size'=>filesize($f)]; } } jsonOut(['ok'=>true,'characters'=>$out]); }
 if($action==='getrig'){ $base=preg_replace('/[^a-zA-Z0-9_-]/','_',pathinfo((string)($_GET['name']??''),PATHINFO_FILENAME)); $f=MOTION_ROOT."/storage/characters/$base.rig.json"; if(is_file($f)){ $j=json_decode(file_get_contents($f),true); jsonOut(['ok'=>true,'joints'=>$j['joints']??null]); } jsonOut(['ok'=>true,'joints'=>null]); }
 if($action==='saverig' && $_SERVER['REQUEST_METHOD']==='POST'){ $b=bodyJson(); $base=preg_replace('/[^a-zA-Z0-9_-]/','_',pathinfo((string)($b['name']??'model'),PATHINFO_FILENAME)); $joints=is_array($b['joints']??null)?$b['joints']:[]; if(count($joints)>60) jsonOut(['ok'=>false,'error'=>'Joints demais'],422); foreach($joints as $v){ if(!is_array($v)||count($v)!==3||!is_numeric($v[0])||!is_numeric($v[1])||!is_numeric($v[2])) jsonOut(['ok'=>false,'error'=>'Joint inválido'],422); } file_put_contents(MOTION_ROOT."/storage/characters/$base.rig.json",json_encode(['joints'=>$joints]),LOCK_EX); audit("rig saved $base.rig.json"); jsonOut(['ok'=>true,'file'=>"$base.rig.json"]); }
 if($action==='upload' && $_SERVER['REQUEST_METHOD']==='POST'){
   if(empty($_FILES['file'])||$_FILES['file']['error']!==UPLOAD_ERR_OK) jsonOut(['ok'=>false,'error'=>'Upload falhou'],422);
   $f=$_FILES['file']; if($f['size']>MAX_UPLOAD_BYTES) jsonOut(['ok'=>false,'error'=>'Arquivo > 50MB'],422);
   $ext=strtolower(pathinfo($f['name'],PATHINFO_EXTENSION)); if(!in_array($ext,ALLOWED_3D,true)) jsonOut(['ok'=>false,'error'=>'Extensão não permitida (glb/gltf/fbx)'],422);
   // magic check: GLB starts glTF ; FBX starts "Kaydara FBI" ; glTF is JSON
   $head=file_get_contents($f['tmp_name'],false,null,0,32);
   if($ext==='glb' && substr($head,0,4)!=='glTF') jsonOut(['ok'=>false,'error'=>'GLB inválido (magic)'],422);
   if($ext==='gltf' && $head[0]!== '{') jsonOut(['ok'=>false,'error'=>'GLTF inválido'],422);
   $stored=time().'_'.preg_replace('/[^a-zA-Z0-9._-]/','_',pathinfo($f['name'],PATHINFO_FILENAME)).'.'.$ext;
   if(!move_uploaded_file($f['tmp_name'],MOTION_ROOT.'/storage/characters/'.$stored)) jsonOut(['ok'=>false,'error'=>'Falha ao mover arquivo'],500);
   $s=Database::pdo()->prepare("INSERT INTO uploaded_characters(file_name,stored_name,size) VALUES(?,?,?)"); $s->execute([$f['name'],$stored,$f['size']]);
   audit("character upload $stored"); jsonOut(['ok'=>true,'url'=>'storage/characters/'.$stored,'stored_name'=>$stored]);
 }
 jsonOut(['ok'=>false,'error'=>'Ação inválida'],400);
}catch(Throwable $e){ jsonOut(['ok'=>false,'error'=>$e->getMessage()],500); }
