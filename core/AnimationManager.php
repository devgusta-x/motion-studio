<?php
declare(strict_types=1);
require_once __DIR__.'/Database.php';
class AnimationManager {
  public static function all(): array { $rows=Database::pdo()->query("SELECT * FROM custom_animations ORDER BY id DESC")->fetchAll(); foreach($rows as &$r){ $r['data']=json_decode($r['data_json'],true); unset($r['data_json']); $r['id']=(int)$r['id']; $r['duration']=(float)$r['duration']; $r['fps']=(int)$r['fps']; } return $rows; }
  public static function save(string $name,string $cat,float $dur,int $fps,array $data,?int $id=null): int { $p=Database::pdo(); $j=json_encode($data,JSON_UNESCAPED_UNICODE);
    if($id){ $s=$p->prepare("UPDATE custom_animations SET name=?,category=?,duration=?,fps=?,data_json=? WHERE id=?"); $s->execute([$name,$cat,$dur,$fps,$j,$id]); return $id; }
    $s=$p->prepare("INSERT INTO custom_animations(name,category,duration,fps,data_json) VALUES(?,?,?,?,?)"); $s->execute([$name,$cat,$dur,$fps,$j]); return (int)$p->lastInsertId(); }
}
