<?php
declare(strict_types=1);
require_once __DIR__.'/../config.php';
class Database {
  private static ?PDO $pdo = null;
  public static function pdo(): PDO {
    if (self::$pdo) return self::$pdo;
    $dir = dirname(DB_PATH); if (!is_dir($dir)) mkdir($dir, 0775, true);
    $pdo = new PDO('sqlite:'.DB_PATH, null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    $pdo->exec("CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,character_name TEXT DEFAULT '',data_json TEXT NOT NULL DEFAULT '{}',created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS custom_animations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,category TEXT DEFAULT 'Personalizadas',duration REAL DEFAULT 2,fps INTEGER DEFAULT 30,data_json TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS bone_presets(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,bones_json TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS exports(id INTEGER PRIMARY KEY AUTOINCREMENT,file_name TEXT,format TEXT,project_name TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS uploaded_characters(id INTEGER PRIMARY KEY AUTOINCREMENT,file_name TEXT NOT NULL,stored_name TEXT NOT NULL,size INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    self::$pdo = $pdo; return $pdo;
  }
}
