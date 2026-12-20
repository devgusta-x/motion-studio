<?php
declare(strict_types=1);
define('MOTION_ROOT', __DIR__);
define('DB_PATH', __DIR__ . '/database/database.sqlite');
define('MAX_UPLOAD_BYTES', 50 * 1024 * 1024);
const ALLOWED_3D = ['glb','gltf','fbx'];
if (str_contains($_SERVER['SCRIPT_FILENAME'] ?? '', DIRECTORY_SEPARATOR.'api'.DIRECTORY_SEPARATOR)) header('Content-Type: application/json; charset=utf-8');
function jsonOut($data, int $code = 200): void { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES); exit; }
function bodyJson(): array { $r = file_get_contents('php://input'); $d = $r ? json_decode($r, true) : null; return is_array($d) ? $d : []; }
function audit(string $msg): void { @file_put_contents(MOTION_ROOT.'/storage/exports/audit.log', date('c')." $msg\n", FILE_APPEND); }
