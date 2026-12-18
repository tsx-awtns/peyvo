<?php
// SPDX-License-Identifier: Apache-2.0
declare(strict_types=1);

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/languages.php';

function send_security_headers(): void
{
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    header('X-Frame-Options: SAMEORIGIN');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
}

function data_dir(): string
{
    return rtrim(DATA_DIR, '/\\');
}

function ensure_data_dir(): void
{
    $base = data_dir();
    foreach ([$base, $base . '/projects', $base . '/clients'] as $dir) {
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
            fail_page(500, 'Der Ordner „data“ kann nicht angelegt werden. Bitte Schreibrechte prüfen (chmod 775).');
        }
    }
    if (!is_file($base . '/.htaccess')) {
        @file_put_contents($base . '/.htaccess', "Require all denied\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");
    }
    if (!is_file($base . '/index.html')) {
        @file_put_contents($base . '/index.html', '');
    }
}

function data_writable(): bool
{
    return is_writable(data_dir() . '/projects') && is_writable(data_dir() . '/clients');
}

const JSON_GUARD = "<?php http_response_code(404); exit; ?>\n";
function json_read(string $path, $default = [])
{
    if (!is_file($path)) {
        return $default;
    }
    $raw = @file_get_contents($path);
    if ($raw === false || $raw === '') {
        return $default;
    }
    if (strncmp($raw, JSON_GUARD, strlen(JSON_GUARD)) === 0) {
        $raw = substr($raw, strlen(JSON_GUARD));
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : $default;
}

function json_write(string $path, $data): bool
{
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        return false;
    }
    $json = JSON_GUARD . $json;
    $tmp = $path . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (@file_put_contents($tmp, $json, LOCK_EX) === false) {
        return false;
    }
    if (!@rename($tmp, $path)) {
        @unlink($tmp);
        return false;
    }
    return true;
}

function with_lock(string $dir, callable $fn)
{
    $fh = @fopen($dir . '/.lock', 'c');
    if ($fh) {
        flock($fh, LOCK_EX);
    }
    try {
        return $fn();
    } finally {
        if ($fh) {
            flock($fh, LOCK_UN);
            fclose($fh);
        }
    }
}

const CLIENT_COOKIE = 'vok_client';

function is_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    return strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
}

function base_path(): string
{
    $dir = str_replace('\\', '/', dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/')));
    return rtrim($dir, '/') . '/';
}

function set_client_cookie(string $secret): void
{
    setcookie(CLIENT_COOKIE, $secret, [
        'expires'  => time() + 400 * 86400,
        'path'     => base_path(),
        'secure'   => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    $_COOKIE[CLIENT_COOKIE] = $secret;
}

function valid_secret($s): bool
{
    return is_string($s) && preg_match('/^[a-f0-9]{32}$/', $s) === 1;
}

function client_secret(): string
{
    static $secret = null;
    if ($secret !== null) {
        return $secret;
    }
    $c = $_COOKIE[CLIENT_COOKIE] ?? '';
    $secret = valid_secret($c) ? $c : bin2hex(random_bytes(16));
    set_client_cookie($secret);
    return $secret;
}

function client_hash(?string $secret = null): string
{
    return hash('sha256', 'vokabeltrainer|' . ($secret ?? client_secret()));
}

function client_index_path(string $hash): string
{
    return data_dir() . '/clients/' . $hash . '.php';
}

function client_projects(?string $hash = null): array
{
    $ids = json_read(client_index_path($hash ?? client_hash()), []);
    return array_values(array_filter($ids, 'valid_project_id'));
}

function client_projects_save(array $ids, ?string $hash = null): void
{
    json_write(client_index_path($hash ?? client_hash()), array_values(array_unique($ids)));
}

function valid_project_id($id): bool
{
    return is_string($id) && preg_match('/^[a-f0-9]{16}$/', $id) === 1;
}

function project_dir(string $id): string
{
    return data_dir() . '/projects/' . $id;
}

function project_meta(string $id): ?array
{
    if (!valid_project_id($id)) {
        return null;
    }
    $meta = json_read(project_dir($id) . '/meta.php', []);
    return $meta ?: null;
}

function project_owned(string $id): bool
{
    $meta = project_meta($id);
    return $meta !== null
        && isset($meta['owner'])
        && hash_equals((string)$meta['owner'], client_hash());
}

function project_vocab(string $id): array
{
    $v = json_read(project_dir($id) . '/vocab.php', []);
    return [
        'lists' => isset($v['lists']) && is_array($v['lists']) ? $v['lists'] : [],
        'words' => isset($v['words']) && is_array($v['words']) ? $v['words'] : [],
    ];
}

function project_summary(string $id): ?array
{
    $meta = project_meta($id);
    if (!$meta) {
        return null;
    }
    $v = project_vocab($id);
    $p = json_read(project_dir($id) . '/progress.php', []);
    $seen = 0; $hard = 0; $good = 0;
    foreach ($v['words'] as $w) {
        if (!isset($p[$w['id']])) {
            continue;
        }
        $seen++;
        if (!empty($p[$w['id']]['x'])) {
            $hard++;
        } elseif ((int)($p[$w['id']]['r'] ?? 0) >= 3) {
            $good++;
        }
    }
    return [
        'id'      => $id,
        'name'    => (string)$meta['name'],
        'langA'   => valid_lang($meta['langA'] ?? null) ? $meta['langA'] : 'en',
        'langB'   => valid_lang($meta['langB'] ?? null) ? $meta['langB'] : 'de',
        'created' => (int)($meta['created'] ?? 0),
        'updated' => (int)($meta['updated'] ?? 0),
        'words'   => count($v['words']),
        'lists'   => count($v['lists']),
        'seen'    => $seen,
        'good'    => $good,
        'hard'    => $hard,
    ];
}

function project_touch(string $id): void
{
    $meta = project_meta($id);
    if ($meta) {
        $meta['updated'] = time();
        json_write(project_dir($id) . '/meta.php', $meta);
    }
}

function rrmdir(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }
    foreach (scandir($dir) ?: [] as $f) {
        if ($f === '.' || $f === '..') {
            continue;
        }
        $p = $dir . '/' . $f;
        is_dir($p) && !is_link($p) ? rrmdir($p) : @unlink($p);
    }
    @rmdir($dir);
}

function clean_text($s, int $max = MAX_FIELD): string
{
    if (!is_string($s) && !is_numeric($s)) {
        return '';
    }
    $s = (string)$s;
    if (!preg_match('//u', $s)) {
        $s = @iconv('ISO-8859-1', 'UTF-8//IGNORE', $s) ?: '';
    }
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\x{200B}-\x{200D}\x{FEFF}]/u', '', $s) ?? '';
    $s = preg_replace('/\s+/u', ' ', $s) ?? '';
    $s = trim($s);
    if (preg_match('/^.{0,' . $max . '}/us', $s, $m)) {
        $s = $m[0];
    }
    return $s;
}

function vocab_key(string $a, string $b): string
{
    $n = function (string $s): string {
        if (class_exists('Normalizer')) {
            $s = (string)Normalizer::normalize($s, Normalizer::FORM_C);
        }
        $s = function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s);
        $s = preg_replace('/[\s.,;:!?"\'„“”‚‘’()\[\]\/\-–—]+/u', ' ', $s) ?? $s;
        return trim($s);
    };
    return $n($a) . '|' . $n($b);
}

function rand_id(int $bytes = 5): string
{
    return bin2hex(random_bytes($bytes));
}

function e($s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function asset(string $path): string
{
    $file = __DIR__ . '/../assets/' . $path;
    $v = is_file($file) ? (string)filemtime($file) : APP_VERSION;
    return 'assets/' . $path . '?v=' . $v;
}

function fail_page(int $code, string $message): void
{
    http_response_code($code);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
       . '<title>Fehler</title><body style="font-family:system-ui,sans-serif;max-width:520px;margin:15vh auto;padding:0 20px;color:#1d1d1f">'
       . '<h1 style="font-size:22px">' . ($code === 403 ? 'Kein Zugriff' : 'Hoppla') . '</h1><p style="color:#555;line-height:1.5">' . e($message) . '</p>'
       . '<p><a href="./" style="color:#2f5d50">← Zu meinen Projekten</a></p></body>';
    exit;
}
