<?php
declare(strict_types=1);
require_once __DIR__.'/Database.php';
class BoneMaskManager {
  public static function presets(): array { $rows=Database::pdo()->query("SELECT * FROM bone_presets ORDER BY id DESC")->fetchAll(); foreach($rows as &$r){ $r['bones']=json_decode($r['bones_json'],true); unset($r['bones_json']); } return $rows; }
  public static function save(string $name,array $bones): int { $p=Database::pdo(); $s=$p->prepare("INSERT INTO bone_presets(name,bones_json) VALUES(?,?)"); $s->execute([$name,json_encode($bones)]); return (int)$p->lastInsertId(); }
}
