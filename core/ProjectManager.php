<?php
declare(strict_types=1);
require_once __DIR__.'/Database.php';
class ProjectManager {
  public static function all(): array { return Database::pdo()->query("SELECT id,name,character_name,created_at,updated_at FROM projects ORDER BY updated_at DESC")->fetchAll(); }
  public static function one(int $id): ?array { $s=Database::pdo()->prepare("SELECT * FROM projects WHERE id=?"); $s->execute([$id]); $r=$s->fetch(); if(!$r) return null; $r['data']=json_decode($r['data_json']??'{}',true); unset($r['data_json']); return $r; }
  public static function save(?int $id,string $name,string $char,array $data): int { $p=Database::pdo(); $j=json_encode($data,JSON_UNESCAPED_UNICODE);
    if($id){ $s=$p->prepare("UPDATE projects SET name=?,character_name=?,data_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?"); $s->execute([$name,$char,$j,$id]); return $id; }
    $s=$p->prepare("INSERT INTO projects(name,character_name,data_json) VALUES(?,?,?)"); $s->execute([$name,$char,$j]); return (int)$p->lastInsertId(); }
}
