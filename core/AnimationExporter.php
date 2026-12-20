<?php
declare(strict_types=1);
require_once __DIR__.'/Database.php';
class AnimationExporter {
  public static function log(string $file,string $format,string $project): int { $p=Database::pdo(); $s=$p->prepare("INSERT INTO exports(file_name,format,project_name) VALUES(?,?,?)"); $s->execute([$file,$format,$project]); return (int)$p->lastInsertId(); }
}
